#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# ///
"""Validate a design-map directory and render it to one self-contained HTML workbook.

A design map is a run folder holding ``map.json``, one JSON file per tab
(``summary.json``, ``backend.json`` ...), ``answers.json`` and ``index.html``.
The format is specified in ``references/map-format.md``. Prints one JSON object
on stdout and exits non-zero when the map has errors.

``--new NAME`` creates the run folder ``<root>/<YYYY-MM-DD>-<slug>/`` (root
``system-design`` under the working directory unless ``--root`` is given), or
returns the existing folder for that slug. ``--output`` writes ``index.html``
in the map directory, or the given path. ``--serve`` runs a local server on
127.0.0.1 that serves the page, saves answers to ``answers.json`` and keeps
``index.html`` current. ``--status`` reports which questions are answered and
which are still open.
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import tempfile
import threading
from collections import Counter
from collections.abc import Callable, Iterable, Iterator
from contextlib import suppress
from dataclasses import dataclass
from datetime import date, datetime, timezone
from functools import cache, cached_property
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
TEMPLATE_DIR = SKILL_DIR / "templates" / "design-map"
EXAMPLES_DIR = SKILL_DIR / "templates" / "examples"
REGISTRY_DATA = SKILL_DIR / "references" / "registry" / "data.json"

TAB_KEYS = ("summary", "backend", "data-model", "stories", "operations", "agents")
MAP_FILE = "map.json"
ANSWERS_FILE = "answers.json"
PAGE_FILE = "index.html"
DEFAULT_ROOT = "system-design"
RUN_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}-")
MAX_SLUG_WORDS = 4
MAX_SLUG_CHARS = 40
MAX_ANSWERS_BYTES = 1_000_000
QUESTION_KINDS = {"question", "fork"}
TIERS = ("decision", "assumption")
DEFAULT_BUDGET = 12
STATE_ORDER = ("live", "waiting", "answered", "settled", "moot", "assumed")
IMPORTANCE = range(1, 6)
MAP_ID = re.compile(r"^[a-z0-9][a-z0-9-]*$")
LOCAL_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*$")
PLACEHOLDER = re.compile(r"__(TITLE|STYLES|SCRIPTS|BOOT)__")
EPOCH = datetime.min.replace(tzinfo=timezone.utc)
REF_FIELDS = frozenset({"targets", "changes", "affects", "anchors", "refs", "see"})
QUESTION_FIELDS = frozenset({"fork", "question", "questions", "shapedBy"})

Issue = tuple[str, str]


class MapError(Exception):
    def __init__(self, messages: list[str]) -> None:
        super().__init__("; ".join(messages))
        self.messages = messages


@dataclass(frozen=True)
class Bundle:
    meta: dict
    tabs: dict[str, dict | None]

    @cached_property
    def question_entries(self) -> list[tuple[str, dict]]:
        return [
            (key, question)
            for key, data in self.tabs.items()
            if data is not None
            for question in data.get("questions", [])
        ]

    @cached_property
    def questions(self) -> dict[str, dict]:
        entries = [q for _, q in reversed(self.question_entries) if isinstance(q, dict)]
        return {q.get("id"): q for q in entries}

    @cached_property
    def ordered(self) -> list[dict]:
        return [
            q
            for _, q in self.question_entries
            if isinstance(q, dict) and self.questions[q.get("id")] is q
        ]

    @cached_property
    def dependants(self) -> dict[str, list[str]]:
        return {
            qid: [
                q["id"]
                for q in self.ordered
                if any(d.get("question") == qid for d in depends_of(q))
            ]
            for qid in self.questions
        }

    @cached_property
    def homes(self) -> dict[str, str]:
        return {
            q.get("id"): key for key, q in reversed(self.question_entries) if isinstance(q, dict)
        }

    @cached_property
    def elements(self) -> dict[str, list[str]]:
        return {key: element_ids(data) for key, data in self.tabs.items() if data is not None}

    @cached_property
    def element_sets(self) -> dict[str, set[str]]:
        return {key: set(ids) for key, ids in self.elements.items()}

    @cached_property
    def targeted(self) -> set[str]:
        return {
            ref
            for question in self.questions.values()
            for ref in question.get("targets", [])
            if isinstance(ref, str)
        }


def error(message: str) -> Issue:
    return ("error", message)


def warning(message: str) -> Issue:
    return ("warning", message)


def is_whole(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def is_text(value: object) -> bool:
    return isinstance(value, str) and bool(value.strip())


def collect_ids(value: object) -> Iterator[str]:
    if isinstance(value, dict):
        if isinstance(value.get("id"), str):
            yield value["id"]
        for child in value.values():
            yield from collect_ids(child)
    elif isinstance(value, list):
        for child in value:
            yield from collect_ids(child)


def element_ids(data: dict) -> list[str]:
    return [i for key, value in data.items() if key != "questions" for i in collect_ids(value)]


def read_object(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise MapError([f"could not read {path.name}: {exc}"]) from exc
    if not isinstance(data, dict):
        raise MapError([f"{path.name}: must be a JSON object"])
    return data


def tab_order(meta: dict) -> list[str]:
    order = meta.get("tabs", list(TAB_KEYS))
    if not isinstance(order, list) or not order:
        raise MapError([f"{MAP_FILE}: tabs must be a non-empty list of tab keys"])
    unknown = [key for key in order if key not in TAB_KEYS]
    repeated = [key for key, n in Counter(order).items() if n > 1]
    problems = [
        *(f"{MAP_FILE}: unknown tab {key}; known tabs are {list(TAB_KEYS)}" for key in unknown),
        *(f"{MAP_FILE}: tab {key} is listed twice" for key in repeated),
    ]
    if problems:
        raise MapError(problems)
    return order


def load_bundle(directory: Path) -> Bundle:
    if not directory.is_dir():
        raise MapError([f"{directory} is not a directory"])
    meta = read_object(directory / MAP_FILE)
    tabs = {
        key: read_object(directory / f"{key}.json")
        if (directory / f"{key}.json").exists()
        else None
        for key in tab_order(meta)
    }
    return Bundle(meta=meta, tabs=tabs)


def load_answers(directory: Path) -> dict | None:
    path = directory / ANSWERS_FILE
    if not path.exists():
        return None
    doc = read_object(path)
    problems = answers_problems(doc)
    if problems:
        raise MapError([f"{ANSWERS_FILE}: {problem}" for problem in problems])
    return doc


def answers_problems(doc: dict) -> list[str]:
    answers = doc.get("answers")
    if not isinstance(doc.get("map"), str) or not isinstance(answers, dict):
        return ["needs a map id and an answers object"]
    return [
        f"answer {qid}: needs choice (string or null), text (string) and updated_at (string)"
        for qid, answer in answers.items()
        if not (
            isinstance(answer, dict)
            and (answer.get("choice") is None or isinstance(answer.get("choice"), str))
            and isinstance(answer.get("text", ""), str)
            and isinstance(answer.get("updated_at", ""), str)
        )
    ]


def ref_issues(ref: object, where: str, bundle: Bundle) -> Iterator[Issue]:
    if not isinstance(ref, str) or ":" not in ref:
        yield error(f"{where}: element ref {ref!r} must look like <tab>:<element id>")
        return
    tab, element = ref.split(":", 1)
    if tab not in bundle.tabs:
        yield error(f"{where}: ref {ref} names a tab that is not in this map")
    elif bundle.tabs[tab] is None:
        yield warning(f"{where}: ref {ref} points at the {tab} tab, which is not mapped yet")
    elif element not in bundle.element_sets[tab]:
        yield error(f"{where}: ref {ref} names no element in {tab}.json")


def as_list(value: object) -> list:
    return value if isinstance(value, list) else [value]


def nested_fields(value: object, owner: str) -> Iterator[tuple[str, str, object]]:
    if isinstance(value, dict):
        here = value["id"] if isinstance(value.get("id"), str) else owner
        for key, child in value.items():
            yield here, key, child
            yield from nested_fields(child, here)
    elif isinstance(value, list):
        for child in value:
            yield from nested_fields(child, owner)


def field_issues(tab: str, data: dict, bundle: Bundle) -> Iterator[Issue]:
    for owner, key, value in (
        field
        for top, child in data.items()
        if top != "questions"
        for field in nested_fields(child, top)
    ):
        where = f"{tab}.json: {owner} {key}"
        if key in REF_FIELDS:
            for ref in as_list(value):
                yield from ref_issues(ref, where, bundle)
        elif key in QUESTION_FIELDS and not isinstance(value, dict):
            yield from (
                error(f"{where} names unknown question {qid!r}")
                for qid in as_list(value)
                if not isinstance(qid, str) or qid not in bundle.questions
            )


def option_issues(question: dict, where: str, bundle: Bundle) -> Iterator[Issue]:
    options = question.get("options", [])
    if not isinstance(options, list):
        yield error(f"{where}: options must be a list")
        return
    for option in options:
        name = f"{where} option {option.get('id') if isinstance(option, dict) else repr(option)}"
        if not isinstance(option, dict):
            yield error(f"{name}: must be an object")
            continue
        if not isinstance(option.get("id"), str) or not LOCAL_ID.match(option["id"]):
            yield error(f"{name}: id is required and may use letters, digits, _ - .")
        if not is_text(option.get("label")) or not is_text(option.get("impact")):
            yield error(f"{name}: label and impact are required")
        if "when" in option and not is_text(option["when"]):
            yield error(f"{name}: when must be a sentence")
        for ref in option.get("changes", []):
            yield from ref_issues(ref, name, bundle)
        yield from settles_issues(question, option, name, bundle)
    ids = Counter(option.get("id") for option in options if isinstance(option, dict))
    yield from (error(f"{where}: option id {oid} is used twice") for oid, n in ids.items() if n > 1)
    if question.get("kind") == "fork" and len(options) < 2:
        yield error(f"{where}: a fork needs at least two options")
    if "default" in question and question["default"] not in ids:
        yield error(f"{where}: default must be the id of one of its options")


def depends_of(question: dict) -> list[dict]:
    return objects(question.get("depends"))


def ancestors(bundle: Bundle, qid: str) -> set[str]:
    def parents(of: str) -> set[str]:
        question = bundle.questions.get(of, {})
        return {
            d.get("question") for d in depends_of(question) if d.get("question") in bundle.questions
        }

    return closure(qid, parents)


def settles_issues(question: dict, option: dict, name: str, bundle: Bundle) -> Iterator[Issue]:
    settles = option.get("settles")
    if settles is None:
        return
    if not isinstance(settles, dict) or not settles:
        yield error(f"{name}: settles must be an object of question id to option id")
        return
    qid = question.get("id")
    above = ancestors(bundle, qid) if isinstance(qid, str) else set()
    for target, to in settles.items():
        if target not in bundle.questions:
            yield error(f"{name}: settles unknown question {target}")
        elif target == qid:
            yield error(f"{name}: a question cannot settle itself")
        elif target in above:
            yield error(f"{name}: settles {target}, which this question depends on")
        elif to not in option_ids(bundle, target):
            yield error(f"{name}: settles {target} to {to!r}, which is not one of its options")


def depends_issues(question: dict, where: str, bundle: Bundle) -> Iterator[Issue]:
    depends = question.get("depends", [])
    if not isinstance(depends, list):
        yield error(f"{where}: depends must be a list")
        return
    for dep in depends:
        target = dep.get("question") if isinstance(dep, dict) else None
        upstream = bundle.questions.get(target) if isinstance(target, str) else None
        if upstream is None:
            yield error(f"{where}: depends on unknown question {target!r}")
            continue
        if target == question.get("id"):
            yield error(f"{where}: a question cannot depend on itself")
        if question.get("tier") == "decision" and upstream.get("tier") != "decision":
            yield error(f"{where}: a decision may depend only on decisions; {target} is not one")
        if "is" in dep:
            chosen = dep["is"]
            if not isinstance(chosen, list) or not chosen:
                yield error(f"{where}: depends on {target}: is must be a non-empty list")
            else:
                yield from unknown_options(bundle, target, chosen, f"{where} depends")


IMPACT_AREAS = (
    *("execution model", "data model", "state", "consistency", "interfaces"),
    *("infrastructure", "compliance", "cost", "operations", "user experience"),
)
HEDGE_FITS = ("yes", "partly", "no")
IMPACT_CAPS = {"why": 240, "order": 200}
SHAPE_CAP = 140
HEDGE_CAPS = {"how": 240, "cost": 160}
MAX_SHAPES = 4


def capped_text(value: object, cap: int, name: str) -> Iterator[Issue]:
    if not is_text(value):
        yield error(f"{name} is required")
    elif len(value.strip()) > cap:
        yield error(f"{name} is {len(value.strip())} characters; the cap is {cap}")


def shape_issues(shapes: object, where: str) -> Iterator[Issue]:
    if not isinstance(shapes, list) or not 1 <= len(shapes) <= MAX_SHAPES:
        yield error(f"{where}: impact.shapes must be a list of 1 to {MAX_SHAPES} entries")
        return
    for at, shape in enumerate(shapes):
        name = f"{where}: impact.shapes[{at}]"
        if not isinstance(shape, dict):
            yield error(f"{name} must be an object")
            continue
        if shape.get("area") not in IMPACT_AREAS:
            yield error(f"{name}.area must be one of {list(IMPACT_AREAS)}")
        yield from capped_text(shape.get("how"), SHAPE_CAP, f"{name}.how")
    areas = Counter(s.get("area") for s in shapes if isinstance(s, dict))
    yield from (
        error(f"{where}: impact.shapes lists area {area!r} twice")
        for area, n in areas.items()
        if n > 1
    )


def hedge_issues(hedge: object, where: str) -> Iterator[Issue]:
    if not isinstance(hedge, dict):
        yield error(f"{where}: impact.hedge must be an object with fit, how and cost")
        return
    fit = hedge.get("fit")
    if fit not in HEDGE_FITS:
        yield error(f"{where}: impact.hedge.fit must be one of {list(HEDGE_FITS)}")
    yield from capped_text(hedge.get("how"), HEDGE_CAPS["how"], f"{where}: impact.hedge.how")
    if fit == "no" and present(hedge.get("cost")):
        yield error(f"{where}: impact.hedge.cost must be empty when fit is no")
    elif fit in ("yes", "partly"):
        yield from capped_text(hedge.get("cost"), HEDGE_CAPS["cost"], f"{where}: impact.hedge.cost")


@cache
def registry_concerns() -> dict[str, dict]:
    data = json.loads(REGISTRY_DATA.read_text(encoding="utf-8")) if REGISTRY_DATA.is_file() else {}
    return {
        cid: {"name": concern["name"], "question": concern["question"]}
        for cid, concern in data.get("concerns", {}).items()
    }


def concern_ids(question: dict) -> list[str]:
    value = question.get("concerns", [])
    return [cid for cid in value if isinstance(cid, str)] if isinstance(value, list) else []


def concern_issues(question: dict, where: str) -> Iterator[Issue]:
    if "concerns" not in question:
        return
    value = question["concerns"]
    if not isinstance(value, list) or not value or not all(isinstance(c, str) for c in value):
        yield error(f"{where}: concerns must be a non-empty list of registry concern ids")
        return
    known = registry_concerns()
    yield from (
        error(
            f"{where}: concerns names {cid}, which is not a concern in references/registry/index.md"
        )
        for cid in value
        if cid not in known
    )
    yield from (
        error(f"{where}: concerns lists {cid} twice") for cid, n in Counter(value).items() if n > 1
    )


def concern_notes(bundle: Bundle) -> list[str]:
    bare = [q["id"] for q in bundle.ordered if is_decision(q) and not concern_ids(q)]
    return (
        [
            f"{len(bare)} of {sum(map(is_decision, bundle.ordered))} decisions name no registry "
            f"concern: {', '.join(bare)}. "
            "Add concerns where one fits; leave it off where none does."
        ]
        if bare
        else []
    )


def concern_names(question: dict) -> list[dict]:
    known = registry_concerns()
    return [
        {"id": cid, "name": known[cid]["name"]} for cid in concern_ids(question) if cid in known
    ]


def impact_issues(question: dict, where: str) -> Iterator[Issue]:
    impact = question.get("impact")
    if impact is None:
        if is_decision(question):
            yield error(f"{where}: a decision needs an impact summary (why, order, shapes, hedge)")
        return
    if not isinstance(impact, dict):
        yield error(f"{where}: impact must be an object")
        return
    for field, cap in IMPACT_CAPS.items():
        yield from capped_text(impact.get(field), cap, f"{where}: impact.{field}")
    yield from shape_issues(impact.get("shapes"), where)
    yield from hedge_issues(impact.get("hedge"), where)


def question_issues(tab: str, question: object, bundle: Bundle) -> Iterator[Issue]:
    if not isinstance(question, dict):
        yield error(f"{tab}.json: every question must be an object")
        return
    qid = question.get("id")
    where = f"{tab}.json: question {qid}"
    categories = {c.get("key") for c in bundle.meta.get("categories", []) if isinstance(c, dict)}
    if not isinstance(qid, str) or not LOCAL_ID.match(qid):
        yield error(f"{where}: id is required and may use letters, digits, _ - .")
    if not is_text(question.get("q")) or not is_text(question.get("decides")):
        yield error(f"{where}: q and decides are required")
    if question.get("category") not in categories:
        yield error(f"{where}: category must be one of the keys in {MAP_FILE}")
    if question.get("kind", "question") not in QUESTION_KINDS:
        yield error(f"{where}: kind must be one of {sorted(QUESTION_KINDS)}")
    importance = question.get("importance", 3)
    if isinstance(importance, bool) or importance not in IMPORTANCE:
        yield error(f"{where}: importance must be a whole number from 1 to 5")
    if "assume" in question and not is_text(question["assume"]):
        yield error(f"{where}: assume must be a sentence")
    tier = question.get("tier")
    if tier not in TIERS:
        yield error(f"{where}: tier is required: decision or assumption")
    if tier == "assumption" and "default" not in question and not is_text(question.get("assume")):
        yield error(f"{where}: an assumption needs a default option or an assume sentence")
    yield from impact_issues(question, where)
    yield from concern_issues(question, where)
    yield from depends_issues(question, where, bundle)
    yield from option_issues(question, where, bundle)
    for ref in question.get("targets", []):
        yield from ref_issues(ref, where, bundle)
    if not question.get("targets"):
        yield warning(f"{where}: lands on no element (targets is empty)")


def map_issues(bundle: Bundle) -> Iterator[Issue]:
    meta = bundle.meta
    if not isinstance(meta.get("id"), str) or not MAP_ID.match(meta["id"]):
        yield error(f"{MAP_FILE}: id is required: lowercase letters, digits and hyphens")
    if not is_text(meta.get("title")):
        yield error(f"{MAP_FILE}: title is required")
    categories = meta.get("categories")
    if not isinstance(categories, list) or not categories:
        yield error(f"{MAP_FILE}: categories must be a non-empty list")
        return
    yield from (
        error(f"{MAP_FILE}: every category needs key and name")
        for category in categories
        if not isinstance(category, dict)
        or not is_text(category.get("key"))
        or not is_text(category.get("name"))
    )
    keys = Counter(c.get("key") for c in categories if isinstance(c, dict))
    yield from (
        error(f"{MAP_FILE}: category {k} is listed twice") for k, n in keys.items() if n > 1
    )
    questions = bundle.questions
    yield from (
        error(f"{MAP_FILE}: first names unknown question {qid}")
        for qid in meta.get("first", [])
        if qid not in questions
    )
    yield from (
        warning(f"{MAP_FILE}: first names {qid}, which is an assumption, not a decision")
        for qid in meta.get("first", [])
        if questions.get(qid, {}).get("tier") == "assumption"
    )
    budget = meta.get("decision_budget", DEFAULT_BUDGET)
    if not is_whole(budget) or budget < 1:
        yield error(f"{MAP_FILE}: decision_budget must be a whole number of at least 1")


def registry_issues(bundle: Bundle) -> Iterator[Issue]:
    for tab, data in bundle.tabs.items():
        if data is not None and not isinstance(data.get("questions", []), list):
            yield error(f"{tab}.json: questions must be a list")
    entries = [(tab, q.get("id")) for tab, q in bundle.question_entries if isinstance(q, dict)]
    yield from (
        error(
            f"question id {qid} is declared more than once "
            f"({', '.join(tab for tab, other in entries if other == qid)})"
        )
        for qid, n in Counter(qid for _, qid in entries).items()
        if n > 1
    )
    for tab, question in bundle.question_entries:
        yield from question_issues(tab, question, bundle)
    for tab, ids in bundle.elements.items():
        yield from (
            error(f"{tab}.json: element id {eid} is used twice")
            for eid, n in Counter(ids).items()
            if n > 1
        )
    for tab, data in bundle.tabs.items():
        if data is not None:
            yield from field_issues(tab, data, bundle)
    yield from flow_issues(bundle)


def decision_budget(bundle: Bundle) -> int:
    budget = bundle.meta.get("decision_budget", DEFAULT_BUDGET)
    return budget if is_whole(budget) else DEFAULT_BUDGET


def flow_issues(bundle: Bundle) -> Iterator[Issue]:
    decisions = [q for q in bundle.ordered if q.get("tier") == "decision"]
    budget = decision_budget(bundle)
    if len(decisions) > budget:
        yield error(
            f"{len(decisions)} decisions exceed the decision budget of {budget}: "
            "make the rest assumptions, or raise decision_budget in map.json"
        )
    cyclic = sorted(qid for qid in bundle.questions if qid in ancestors(bundle, qid))
    if cyclic:
        yield error(f"depends forms a cycle through {', '.join(cyclic)}")


def cells(node: dict) -> set[int]:
    return set(range(node["col"], node["col"] + node.get("span", 1))) if node.get("col") else set()


SUMMARY_KINDS = {"fork", "constraint", "open", "plain"}
SUMMARY_TAGS = {"plg"}
ROUTES = {"elbow", "down", "drop", "h", "margin", "riser"}
ADJACENT_ROW_ROUTES = {"elbow", "drop"}
DEFAULT_COLUMNS = 6


def summary_node_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    nodes = data["nodes"]
    columns = data.get("columns", DEFAULT_COLUMNS)
    row_count = len(data["rows"])
    counts = Counter(node.get("id") for node in nodes)
    yield from (error(f"duplicate node id: {node_id}") for node_id, n in counts.items() if n > 1)
    for node in nodes:
        name = node.get("id", "<missing id>")
        if not node.get("id") or not node.get("label") or not node.get("what"):
            yield error(f"{name}: id, label and what are required")
        if not 1 <= node.get("row", 0) <= row_count:
            yield error(f"{name}: row must be between 1 and {row_count}")
        if node.get("col") and max(cells(node)) > columns:
            yield error(f"{name}: col and span run past column {columns}")
        yield from (
            error(f"{name}: unknown tag {tag}")
            for tag in node.get("tags", [])
            if tag not in SUMMARY_TAGS
        )
        yield from kind_issues(node, name, "box", bundle)
    for row in range(1, row_count + 1):
        in_row = [node for node in nodes if node.get("row") == row]
        placed = [node for node in in_row if node.get("col")]
        if placed and len(placed) != len(in_row):
            yield error(f"row {row}: either every box has a col or none does")
        taken = Counter(cell for node in placed for cell in cells(node))
        yield from (
            error(f"row {row}: more than one box in column {cell}")
            for cell, n in taken.items()
            if n > 1
        )


def blocked_between(nodes: list[dict], a: dict, b: dict) -> bool:
    left, right = sorted((a, b), key=lambda node: node["col"])
    between = set(range(max(cells(left)) + 1, min(cells(right))))
    return any(
        node["row"] == a["row"] and node["id"] not in (a["id"], b["id"]) and cells(node) & between
        for node in nodes
        if node.get("col")
    )


def route_problem(edge: dict, a: dict, b: dict, nodes: list[dict], by_id: dict) -> str | None:
    route = edge.get("route")
    if route in ADJACENT_ROW_ROUTES and b["row"] != a["row"] + 1:
        return f"{route} only reaches the row directly below; use riser or margin"
    if route == "down" and not (b["row"] > a["row"] and cells(a) and cells(a) <= cells(b)):
        return "down needs the source to sit above the target, inside its columns"
    if route == "down" and any(
        a["row"] < node.get("row", 0) < b["row"] and cells(node) & cells(a) for node in nodes
    ):
        return "down would run through another box"
    if route == "drop" and not (cells(b) and cells(b) <= cells(a)):
        return "drop needs the target to sit under the source's columns"
    if route == "h" and (a["row"] != b["row"] or not a.get("col") or not b.get("col")):
        return "h connects two placed boxes in the same row"
    if route == "h" and blocked_between(nodes, a, b):
        return "h would run through another box"
    if route == "margin" and (a.get("col") != 1 or b["row"] <= a["row"]):
        return "margin starts in column 1 and ends in a lower row"
    if route == "riser" and (edge.get("via") not in by_id or b["row"] <= a["row"]):
        return "riser needs a via node id and a target in a lower row"
    return None


def summary_edge_issues(data: dict) -> Iterator[Issue]:
    nodes = data["nodes"]
    by_id = {node.get("id"): node for node in nodes}
    for edge in data.get("edges", []):
        name = f"edge {edge.get('from')} -> {edge.get('to')}"
        a, b = by_id.get(edge.get("from")), by_id.get(edge.get("to"))
        if a is None or b is None:
            yield error(f"{name}: both ends must be node ids")
        elif edge.get("route") not in ROUTES:
            yield error(f"{name}: route must be one of {sorted(ROUTES)}")
        elif problem := route_problem(edge, a, b, nodes, by_id):
            yield error(f"{name}: {problem}")


def summary_group_issues(data: dict) -> Iterator[Issue]:
    columns = data.get("columns", DEFAULT_COLUMNS)
    yield from (
        error(f"group {group.get('label')}: col and row range are out of bounds")
        for group in data.get("groups", [])
        if not (
            1 <= group.get("col", 0) <= columns
            and 1 <= group.get("fromRow", 0) <= group.get("toRow", 0) <= len(data["rows"])
        )
    )


def summary_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    yield from summary_node_issues(data, bundle)
    yield from summary_edge_issues(data)
    yield from summary_group_issues(data)
    linked = {end for edge in data.get("edges", []) for end in (edge.get("from"), edge.get("to"))}
    targeted = bundle.targeted
    yield from (
        warning(f"box {node.get('id')} has no edges")
        for node in data["nodes"]
        if node.get("id") not in linked
    )
    yield from (
        warning(f"box {node.get('id')} is marked open but no question targets it")
        for node in data["nodes"]
        if node.get("kind") == "open" and f"summary:{node.get('id')}" not in targeted
    )


def present(value: object) -> bool:
    return is_text(value) if isinstance(value, str) else value not in (None, [], {})


def required(item: dict, fields: Iterable[str], name: str) -> Iterator[Issue]:
    gaps = [field for field in fields if not present(item.get(field))]
    if gaps:
        yield error(f"{name}: {', '.join(gaps)} required")


def one_of(
    item: dict, field: str, allowed: set[str], name: str, default: str | None = None
) -> Iterator[Issue]:
    if item.get(field, default) not in allowed:
        yield error(f"{name}: {field} must be one of {sorted(allowed)}")


def objects(value: object) -> list[dict]:
    return [item for item in value if isinstance(item, dict)] if isinstance(value, list) else []


def ids_of(items: Iterable[dict]) -> set[str]:
    return {item.get("id") for item in items}


def option_ids(bundle: Bundle, qid: object) -> set[str]:
    question = bundle.questions.get(qid) if isinstance(qid, str) else None
    return {o.get("id") for o in objects((question or {}).get("options"))}


def is_fork(bundle: Bundle, qid: object) -> bool:
    return isinstance(qid, str) and bundle.questions.get(qid, {}).get("kind") == "fork"


def unknown_options(
    bundle: Bundle, qid: object, chosen: Iterable[str], name: str
) -> Iterator[Issue]:
    known = option_ids(bundle, qid)
    if isinstance(qid, str) and qid in bundle.questions:
        yield from (
            error(f"{name}: {qid} has no option {oid}") for oid in chosen if oid not in known
        )


BACKEND_TYPES = set("service store cache queue stream job scheduler external infra".split())
LINK_MODES = {"sync", "async", "data"}
SCALE_KINDS = {"load", "storage", "latency", "availability", "hotspot"}


def kind_issues(item: dict, name: str, noun: str, bundle: Bundle) -> Iterator[Issue]:
    kind = item.get("kind")
    yield from one_of(item, "kind", SUMMARY_KINDS, name)
    if kind == "fork" and not is_fork(bundle, item.get("fork")):
        yield error(f"{name}: a fork {noun} needs fork set to the id of a fork question")
    if kind != "fork" and "fork" in item:
        yield error(f"{name}: only a fork {noun} carries fork")
    if kind == "constraint" and not is_text(item.get("note")):
        yield error(f"{name}: a constraint {noun} needs a note saying what imposes it")


def backend_component_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    zones = ids_of(objects(data["zones"]))
    yield from (
        issue
        for zone in objects(data["zones"])
        for issue in required(zone, ("id", "label"), f"zone {zone.get('id')}")
    )
    for c in objects(data["components"]):
        name = f"component {c.get('id')}"
        yield from required(c, ("id", "label", "what"), name)
        if c.get("zone") not in zones:
            yield error(f"{name}: zone must be the id of a zone")
        yield from one_of(c, "type", BACKEND_TYPES, name)
        yield from kind_issues(c, name, "component", bundle)
        if "summary" in c:
            yield from ref_issues(c["summary"], f"{name} summary", bundle)
        if (
            c.get("kind") == "open"
            and not {f"backend:{c.get('id')}", c.get("summary")} & bundle.targeted
        ):
            yield warning(f"{name} is marked open but no question targets it or its summary box")


def backend_link_issues(data: dict) -> Iterator[Issue]:
    components = objects(data["components"])
    ids = ids_of(components)
    links = objects(data.get("links"))
    for link in links:
        name = f"link {link.get('from')} -> {link.get('to')}"
        if link.get("from") not in ids or link.get("to") not in ids:
            yield error(f"{name}: both ends must be component ids")
        yield from one_of(link, "mode", LINK_MODES, name, "sync")
    linked = {end for link in links for end in (link.get("from"), link.get("to"))}
    yield from (
        warning(f"component {c.get('id')} has no links")
        for c in components
        if c.get("id") not in linked and c.get("type") != "infra"
    )


def backend_stack_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    for s in objects(data.get("stack")):
        name = f"stack {s.get('id')}"
        yield from required(s, ("id", "area", "label"), name)
        if ("fork" in s) == ("fixed" in s):
            yield error(f"{name}: give exactly one of fork or fixed")
        if "fork" in s and len(option_ids(bundle, s["fork"])) < 2:
            yield error(f"{name}: fork must name a question with at least two options")
        if not s.get("affects"):
            yield warning(f"{name}: affects is empty")


def backend_scale_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    for s in objects(data.get("scale")):
        name = f"scale {s.get('id')}"
        values = s.get("values", {})
        default = bundle.questions.get(s.get("question"), {}).get("default")
        yield from required(s, ("id", "label", "value", "question"), name)
        yield from one_of(s, "kind", SCALE_KINDS, name)
        yield from unknown_options(bundle, s.get("question"), values, f"{name} values")
        if default in values and values[default] != s.get("value"):
            yield warning(f"{name}: value differs from values[{default}], the assumed option")
        if not s.get("affects"):
            yield warning(f"{name}: affects is empty")


def backend_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    yield from backend_component_issues(data, bundle)
    yield from backend_link_issues(data)
    yield from backend_stack_issues(data, bundle)
    yield from backend_scale_issues(data, bundle)


DM_VIEWS = {"names", "keys", "all"}
DM_SIDES = {"left", "right"}


def dm_condition_issues(item: dict, name: str, bundle: Bundle) -> Iterator[Issue]:
    for condition in objects(as_list(item.get("requires", []))):
        yield from unknown_options(
            bundle, condition.get("question"), condition.get("options", []), f"{name} requires"
        )
    variants = item.get("variants")
    if isinstance(variants, dict):
        yield from unknown_options(
            bundle, variants.get("question"), variants.get("by", {}), f"{name} variants"
        )
    yield from (
        error(f"{name}: an alternative needs label and impact")
        for alt in objects(item.get("alternatives"))
        if not is_text(alt.get("label")) or not is_text(alt.get("impact"))
    )


def dm_column_issues(
    table: dict, types: set[str], column_ids: set[str], bundle: Bundle
) -> Iterator[Issue]:
    columns = objects(table.get("columns"))
    yield from (
        error(f"table {table.get('id')}: column {n} is listed twice")
        for n, count in Counter(c.get("name") for c in columns).items()
        if count > 1
    )
    for c in columns:
        name = f"column {c.get('id')}"
        kind = c.get("type")
        yield from required(c, ("id", "name", "type"), name)
        if c.get("id") != f"{table.get('id')}.{c.get('name')}":
            yield error(f"{name}: id must be <table id>.<column name>")
        if isinstance(kind, str) and kind.startswith("@") and kind[1:] not in types:
            yield error(f"{name}: shared type {kind} is not in types")
        if "ref" in c and c["ref"] not in column_ids:
            yield error(f"{name}: ref {c['ref']} names no column")
        if "side" in c:
            yield from one_of(c, "side", DM_SIDES, name)
        if "via" in c and not is_whole(c["via"]):
            yield error(f"{name}: via must be a row-gutter number")
        if c.get("pk") and c.get("null"):
            yield error(f"{name}: a primary-key column cannot be nullable")
        yield from dm_condition_issues(c, name, bundle)


def dm_table_issues(data: dict, bundle: Bundle, width: int) -> Iterator[Issue]:
    groups = ids_of(objects(data.get("groups")))
    types = {t.get("name") for t in objects(data.get("types"))}
    column_ids = {c.get("id") for t in objects(data["tables"]) for c in objects(t.get("columns"))}
    for t in objects(data["tables"]):
        name = f"table {t.get('id')}"
        col, row = t.get("col"), t.get("row")
        yield from required(t, ("id", "group", "what", "columns"), name)
        if t.get("group") not in groups:
            yield error(f"{name}: group {t.get('group')} is not in groups")
        placed = is_whole(col) and is_whole(row)
        if not placed or not 1 <= col <= width or row < 1:
            yield error(f"{name}: col must be 1 to {width} and row at least 1")
        if "fork" in t and not is_fork(bundle, t["fork"]):
            yield error(f"{name}: fork must be the id of a fork question")
        if not any(c.get("pk") for c in objects(t.get("columns"))):
            yield error(f"{name}: needs at least one pk column")
        yield from dm_condition_issues(t, name, bundle)
        yield from dm_column_issues(t, types, column_ids, bundle)


def dm_layout_issues(data: dict) -> Iterator[Issue]:
    tables = [
        t for t in objects(data["tables"]) if is_whole(t.get("col")) and is_whole(t.get("row"))
    ]
    cells = Counter((t["col"], t["row"]) for t in tables)
    yield from (
        error(f"two tables share cell col {c} row {r}") for (c, r), n in cells.items() if n > 1
    )
    filled = {r for _, r in cells}
    yield from (
        warning(f"row {r} has no tables")
        for r in range(1, max(filled, default=0) + 1)
        if r not in filled
    )
    members = {
        gid: [t for t in tables if t.get("group") == gid]
        for gid in ids_of(objects(data.get("groups")))
    }
    boxes = {
        gid: (
            min(t["col"] for t in ts),
            max(t["col"] for t in ts),
            min(t["row"] for t in ts),
            max(t["row"] for t in ts),
        )
        for gid, ts in members.items()
        if ts
    }
    yield from (
        error(f"group {gid}'s area contains table {t.get('id')} from group {t.get('group')}")
        for gid, (c0, c1, r0, r1) in boxes.items()
        for t in tables
        if t.get("group") != gid and c0 <= t["col"] <= c1 and r0 <= t["row"] <= r1
    )
    yield from (warning(f"group {gid} has no tables") for gid, ts in members.items() if not ts)


def data_model_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    cols = [t.get("col") for t in objects(data["tables"]) if isinstance(t.get("col"), int)]
    width = data.get("columns", max(cols, default=1))
    yield from one_of(data, "view", DM_VIEWS, "data-model", "keys")
    yield from dm_table_issues(data, bundle, width)
    yield from dm_layout_issues(data)
    for t in objects(data.get("types")):
        name = f"type {t.get('name')}"
        yield from required(t, ("id", "name", "base"), name)
        if "question" in t:
            yield from unknown_options(bundle, t["question"], t.get("by", {}), name)
    yield from (
        issue
        for c in objects(data.get("conventions"))
        for issue in required(c, ("id", "label", "rule"), f"convention {c.get('id')}")
    )


PERSONA_KINDS = {"customer", "business", "guest", "operator"}
VERIFICATION_KINDS = {"kyc", "kyb", "staff", "none"}
PRIORITIES = {"must", "should", "later"}
SUPPORT_LEVELS = {"yes", "partial", "no"}
WIREFRAME_TYPES = {
    *("appbar", "tabbar", "topnav", "sidebar", "heading", "text", "list", "avatar", "input"),
    *("select", "code", "button", "buttons", "card", "amount", "keypad", "toggle", "checkbox"),
    *("banner", "sheet", "modal", "permission", "empty", "segmented", "chips", "media", "qr"),
    *("divider", "spacer", "row", "columns", "stats", "table", "steps", "link", "timeline"),
}


def wireframe_nodes(node: object) -> Iterator[dict]:
    if isinstance(node, dict):
        yield node
        for child in objects(node.get("children")):
            yield from wireframe_nodes(child)
        for col in objects(node.get("cols")):
            for child in objects(col.get("children")):
                yield from wireframe_nodes(child)


def stories_persona_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    fields = ("id", "label", "kind", "sub", "device", "goals", "good", "never")
    for p in objects(data["personas"]):
        name = f"persona {p.get('id')}"
        yield from required(p, fields, name)
        yield from one_of(p, "kind", PERSONA_KINDS, name)
        if "summary" in p:
            yield from ref_issues(p["summary"], f"{name} summary", bundle)
        check = p.get("verification")
        if isinstance(check, dict):
            yield from required(check, ("kind", "summary", "when", "checks", "gated"), name)
            yield from one_of(check, "kind", VERIFICATION_KINDS, f"{name} verification")


def stories_story_issues(data: dict) -> Iterator[Issue]:
    personas = ids_of(objects(data["personas"]))
    views = ids_of(objects(data.get("views")))
    needs = ids_of(objects((data.get("platform") or {}).get("needs")))
    fields = ("id", "title", "persona", "want", "soThat", "priority", "views")
    for area in objects(data["areas"]):
        yield from required(area, ("id", "label", "what", "stories"), f"area {area.get('id')}")
        for s in objects(area.get("stories")):
            name = f"story {s.get('id')}"
            yield from required(s, fields, name)
            if s.get("persona") not in personas:
                yield error(f"{name}: persona {s.get('persona')} is not a persona id")
            yield from one_of(s, "priority", PRIORITIES, name)
            yield from (
                error(f"{name}: names unknown view {v}")
                for v in s.get("views", [])
                if v not in views
            )
            yield from (
                error(f"{name}: names unknown need {n}")
                for n in s.get("needs", [])
                if n not in needs
            )


def stories_platform_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    platform = data.get("platform")
    if not isinstance(platform, dict):
        return
    fork = platform.get("fork")
    options = option_ids(bundle, fork)
    yield from required(platform, ("id", "fork", "summary", "desktop", "needs"), "platform")
    if not is_fork(bundle, fork) or bundle.homes.get(fork) != "stories":
        yield error("platform: fork must be the id of a fork question in stories.json")
    yield from (
        error(f"platform: columns key {key} is not an option of {fork}")
        for key in platform.get("columns", {})
        if key not in options
    )
    for need in objects(platform.get("needs")):
        name = f"need {need.get('id')}"
        support = need.get("support") if isinstance(need.get("support"), dict) else {}
        yield from required(need, ("id", "label", "what", "support"), name)
        yield from (
            error(f"{name}: no support entry for {o}") for o in sorted(options - set(support))
        )
        yield from (
            error(f"{name}: support for {key} must have level yes, partial or no")
            for key, entry in support.items()
            if not isinstance(entry, dict) or entry.get("level") not in SUPPORT_LEVELS
        )
        yield from (
            error(f"{name}: support key {key} is not an option of {fork}")
            for key in support
            if key not in options
        )


def stories_view_issues(data: dict) -> Iterator[Issue]:
    views = objects(data.get("views"))
    flows = ids_of(objects(data.get("flows")))
    needs = ids_of(objects((data.get("platform") or {}).get("needs")))
    used = {
        v
        for area in objects(data["areas"])
        for s in objects(area.get("stories"))
        for v in s.get("views", [])
    }
    if views and not flows:
        yield error("flows are required when there are views")
    for v in views:
        name = f"view {v.get('id')}"
        yield from required(v, ("id", "flow", "label", "what"), name)
        if v.get("flow") not in flows:
            yield error(f"{name}: flow {v.get('flow')} is not a flow id")
        if not isinstance(v.get("mobile"), list) or not isinstance(v.get("desktop"), list):
            yield error(f"{name}: needs both a mobile and a desktop layout")
        yield from (
            error(f"{name}: names unknown need {n}") for n in v.get("needs", []) if n not in needs
        )
        nodes = [
            n
            for layout in ("mobile", "desktop")
            for top in objects(v.get(layout))
            for n in wireframe_nodes(top)
        ]
        yield from (
            error(f"{name}: unknown wireframe component {t}")
            for t in sorted({str(n.get("t")) for n in nodes} - WIREFRAME_TYPES)
        )
        if any("id" in n for n in nodes):
            yield error(f"{name}: wireframe components must not carry an id")
        if v.get("id") not in used:
            yield warning(f"{name} serves no story")


def stories_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    yield from stories_persona_issues(data, bundle)
    yield from stories_story_issues(data)
    yield from stories_platform_issues(data, bundle)
    yield from stories_view_issues(data)


SEVERITIES = {"critical", "high", "medium", "low"}
OPS_CATALOGUES = {
    "events": (
        (
            *("id", "name", "producer", "consumers", "key"),
            *("payload", "ordering", "delivery", "retention"),
        ),
        {},
    ),
    "regimes": (("id", "name", "area", "applies", "forces"), {}),
    "obligations": (("id", "regime", "label", "forces", "control", "refs"), {}),
    "telemetry": (
        ("id", "kind", "label", "what"),
        {"kind": {"logs", "metrics", "traces", "synthetics"}},
    ),
    "slos": (("id", "name", "sli", "objective", "window"), {}),
    "dashboards": (("id", "name", "audience", "panels"), {}),
    "alerts": (
        ("id", "name", "condition", "severity", "route", "pages", "playbook"),
        {"severity": SEVERITIES, "route": {"page", "ticket"}},
    ),
    "risks": (
        ("id", "failure", "cause", "blast", "likelihood", "severity", "detection", "mitigation"),
        {"severity": SEVERITIES, "likelihood": {"likely", "possible", "unlikely", "rare"}},
    ),
    "playbooks": (("id", "name", "trigger", "owner", "steps", "escalation", "rollback"), {}),
    "criticalPaths": (("id", "name", "tier", "why", "safeguards"), {"tier": {"critical", "high"}}),
    "ci": (
        ("id", "name", "kind", "rule", "blocking"),
        {
            "kind": {
                *("check", "review", "tests", "migration"),
                *("secrets", "dependencies", "supply-chain"),
            }
        },
    ),
}
SAFEGUARD_KINDS = {
    *("owners", "review", "invariant", "property-test", "reconciliation"),
    *("flag", "kill-switch", "test", "monitor"),
}
GATE_KINDS = {"auto", "approval", "metric"}


def ops_catalogue_issues(data: dict) -> Iterator[Issue]:
    for key, (fields, enums) in OPS_CATALOGUES.items():
        for item in objects(data.get(key)):
            name = f"{key} {item.get('id')}"
            yield from required(item, fields, name)
            for field, allowed in enums.items():
                yield from one_of(item, field, allowed, name)
    for path in objects(data.get("criticalPaths")):
        yield from (
            error(f"criticalPaths {path.get('id')}: safeguard kind {g.get('kind')} is unknown")
            for g in objects(path.get("safeguards"))
            if g.get("kind") not in SAFEGUARD_KINDS
        )
    audit = data.get("audit")
    if isinstance(audit, dict):
        fields = ("id", "what", "fields", "immutability", "retention", "access", "actions")
        yield from required(audit, fields, "audit")
        for action in objects(audit.get("actions")):
            name = f"audit action {action.get('id')}"
            yield from required(action, ("id", "action", "actor", "severity"), name)
            yield from one_of(action, "severity", SEVERITIES, name)
    webhooks = data.get("webhooks") if isinstance(data.get("webhooks"), dict) else {}
    yield from (
        issue
        for p in objects(webhooks.get("policy"))
        for issue in required(p, ("id", "label", "rule"), f"webhook policy {p.get('id')}")
    )


def ops_link_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    playbooks = ids_of(objects(data.get("playbooks")))
    slos = ids_of(objects(data.get("slos")))
    events = ids_of(objects(data.get("events")))
    regimes = ids_of(objects(data.get("regimes")))
    pipeline = data.get("pipeline") if isinstance(data.get("pipeline"), dict) else {}
    stages = objects(pipeline.get("stages"))
    webhooks = data.get("webhooks") if isinstance(data.get("webhooks"), dict) else {}
    for alert in objects(data.get("alerts")):
        name = f"alert {alert.get('id')}"
        if "playbook" in alert and alert["playbook"] not in playbooks:
            yield error(f"{name}: playbook {alert['playbook']} is not a playbook id")
        if "slo" in alert and alert["slo"] not in slos:
            yield error(f"{name}: slo {alert['slo']} is not an objective id")
    yield from (
        error(f"risk {r.get('id')}: playbook {r['playbook']} is not a playbook id")
        for r in objects(data.get("risks"))
        if "playbook" in r and r["playbook"] not in playbooks
    )
    yield from (
        error(f"webhook {w.get('id')}: event {w.get('event')} is not an event id")
        for w in objects(webhooks.get("exposed"))
        if w.get("event") not in events
    )
    for stage in stages:
        name = f"stage {stage.get('id')}"
        yield from required(stage, ("id", "name", "what"), name)
        gate = stage.get("gate")
        if isinstance(gate, dict):
            yield from required(gate, ("id", "label", "kind"), f"{name} gate")
            yield from one_of(gate, "kind", GATE_KINDS, f"{name} gate")
    yield from (
        error(f"pipeline migration: stage {m.get('stage')} is not a stage id")
        for m in objects(pipeline.get("migrations"))
        if m.get("stage") not in ids_of(stages)
    )
    for ob in objects(data.get("obligations")):
        name = f"obligation {ob.get('id')}"
        linked = ob.get("questions") or f"operations:{ob.get('id')}" in bundle.targeted
        if ob.get("regime") not in regimes:
            yield error(f"{name}: regime {ob.get('regime')} is not a regime id")
        if not is_text(ob.get("constraint")) and not linked:
            yield error(f"{name}: needs a constraint or at least one linked question")
    yield from (
        error(f"regime {r.get('id')}: needs a constraint or questions")
        for r in objects(data.get("regimes"))
        if not is_text(r.get("constraint")) and not r.get("questions")
    )


def operations_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    yield from ops_catalogue_issues(data)
    yield from ops_link_issues(data, bundle)


AUTONOMY = {"suggest", "confirm", "bounded"}
GRANT_MODES = {"auto", "confirm", "approve", "draft"}
MODEL_TIERS = {"small", "large", "routed"}
GUARDRAIL_KINDS = {
    *("injection", "exfiltration", "money", "confirmation"),
    *("audit", "abuse", "access", "fallback"),
}
EVAL_GRADERS = {"code", "model", "human"}
EVAL_RUNS = {"pre-merge", "pre-release", "sampled"}


def agent_fork_issues(agent: dict, name: str, bundle: Bundle) -> Iterator[Issue]:
    fork = agent.get("fork") if isinstance(agent.get("fork"), dict) else {}
    qid = fork.get("question")
    levels = fork.get("autonomy") if isinstance(fork.get("autonomy"), dict) else {}
    options = option_ids(bundle, qid)
    if not is_fork(bundle, qid) or bundle.homes.get(qid) != "agents":
        yield error(f"{name}: fork.question must be a fork question in agents.json")
        return
    yield from (
        error(f"{name}: fork.autonomy has no level for {o}") for o in sorted(options - set(levels))
    )
    yield from (
        error(f"{name}: fork.autonomy key {o} is not an option of {qid}")
        for o in levels
        if o not in options
    )
    yield from (
        error(f"{name}: fork.autonomy {o} must be none, suggest, confirm or bounded")
        for o, level in levels.items()
        if level not in AUTONOMY | {"none"}
    )
    default = bundle.questions[qid].get("default")
    if default in levels and levels[default] != agent.get("autonomy"):
        yield error(f"{name}: autonomy must equal fork.autonomy[{default}], the assumed option")


def agent_issues_of(data: dict, bundle: Bundle) -> Iterator[Issue]:
    tools = ids_of(objects(data.get("tools")))
    fields = ("id", "label", "serves", "purpose", "surface", "autonomy", "risk", "risk_note")
    more = ("model", "never", "handoff", "data", "tools", "fork")
    for agent in objects(data["agents"]):
        name = f"agent {agent.get('id')}"
        yield from required(agent, (*fields, *more), name)
        yield from one_of(agent, "autonomy", AUTONOMY, name)
        yield from one_of(agent, "risk", {"low", "medium", "high"}, name)
        model = agent.get("model") if isinstance(agent.get("model"), dict) else {}
        yield from one_of(model, "tier", MODEL_TIERS, f"{name} model")
        for grant in objects(agent.get("tools")):
            if grant.get("tool") not in tools:
                yield error(f"{name}: grant names unknown tool {grant.get('tool')}")
            yield from one_of(grant, "mode", GRANT_MODES, f"{name} grant {grant.get('tool')}")
        yield from agent_fork_issues(agent, name, bundle)


def agent_part_issues(data: dict) -> Iterator[Issue]:
    agents = {a.get("id"): a for a in objects(data["agents"])}
    granted = {aid: {g.get("tool") for g in objects(a.get("tools"))} for aid, a in agents.items()}
    skills = {s.get("id"): s for s in objects(data.get("skills"))}
    guardrails = ids_of(objects(data.get("guardrails")))
    for t in objects(data.get("tools")):
        name = f"tool {t.get('id')}"
        yield from required(t, ("id", "label", "does", "access", "effects"), name)
        yield from one_of(t, "access", {"read", "write"}, name)
    for s in skills.values():
        name = f"skill {s.get('id')}"
        yield from required(
            s, ("id", "label", "kind", "agent", "trigger", "steps", "tools", "stop"), name
        )
        yield from one_of(s, "kind", {"skill", "runbook"}, name)
        if s.get("agent") not in agents:
            yield error(f"{name}: agent {s.get('agent')} is not an agent id")
        yield from (
            error(f"{name}: tool {tool} is not granted to {s.get('agent')}")
            for tool in s.get("tools", [])
            if tool not in granted.get(s.get("agent"), set())
        )
    for g in objects(data.get("guardrails")):
        name = f"guardrail {g.get('id')}"
        yield from required(g, ("id", "label", "kind", "threat", "control", "agents"), name)
        yield from one_of(g, "kind", GUARDRAIL_KINDS, name)
        yield from (
            error(f"{name}: agent {a} is not an agent id")
            for a in g.get("agents", [])
            if a not in agents
        )
    for e in objects(data.get("evals")):
        name = f"eval {e.get('id')}"
        dataset = e.get("dataset") if isinstance(e.get("dataset"), dict) else {}
        yield from required(
            e, ("id", "label", "kind", "measures", "graders", "threshold", "runs", "gates"), name
        )
        yield from required(dataset, ("source", "size"), f"{name} dataset")
        yield from one_of(e, "kind", {"quality", "safety"}, name)
        yield from (
            error(f"{name}: grader {x} is unknown")
            for x in e.get("graders", [])
            if x not in EVAL_GRADERS
        )
        yield from (
            error(f"{name}: run {x} is unknown") for x in e.get("runs", []) if x not in EVAL_RUNS
        )
        yield from (
            error(f"{name}: gates {x}, which is not an agent or skill id")
            for x in e.get("gates", [])
            if x not in agents and x not in skills
        )
        yield from (
            error(f"{name}: tests {x}, which is not a guardrail id")
            for x in e.get("tests", [])
            if x not in guardrails
        )
    for b in objects(data.get("budgets")):
        name = f"budget {b.get('id')}"
        yield from required(b, ("id", "agent", "interaction", "cost", "latency"), name)
        if b.get("agent") not in agents:
            yield error(f"{name}: agent {b.get('agent')} is not an agent id")
    for lever in objects(data.get("levers")):
        name = f"lever {lever.get('id')}"
        yield from required(lever, ("id", "label", "how", "saves", "agents"), name)
        yield from (
            error(f"{name}: agent {a} is not an agent id")
            for a in lever.get("agents", [])
            if a not in agents
        )


def agent_coverage_issues(data: dict) -> Iterator[Issue]:
    skills = {s.get("id"): s.get("agent") for s in objects(data.get("skills"))}
    evals = objects(data.get("evals"))
    gated = {
        (skills.get(target, target), e.get("kind")) for e in evals for target in e.get("gates", [])
    }
    for agent in objects(data["agents"]):
        yield from (
            warning(f"agent {agent.get('id')} has no {kind} eval")
            for kind in ("safety", "quality")
            if (agent.get("id"), kind) not in gated
        )
    tested = {t for e in evals for t in e.get("tests", [])}
    yield from (
        warning(f"guardrail {g.get('id')} is not tested by any eval")
        for g in objects(data.get("guardrails"))
        if g.get("id") not in tested
    )


def agents_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    stance = data.get("stance") if isinstance(data.get("stance"), dict) else {}
    if not data["agents"] and not is_text(stance.get("summary")):
        yield error("a map with no agents needs a stance summary saying why")
    yield from agent_issues_of(data, bundle)
    yield from agent_part_issues(data)
    yield from agent_coverage_issues(data)


REQUIRED_LISTS = {
    "summary": ("rows", "nodes"),
    "backend": ("zones", "components"),
    "data-model": ("groups", "tables"),
    "stories": ("personas", "areas"),
    "agents": ("agents",),
}
TAB_VALIDATORS: dict[str, Callable[[dict, Bundle], Iterable[Issue]]] = {
    "summary": summary_issues,
    "backend": backend_issues,
    "data-model": data_model_issues,
    "stories": stories_issues,
    "operations": operations_issues,
    "agents": agents_issues,
}


def answer_issues(answers: dict | None, bundle: Bundle) -> Iterator[Issue]:
    for qid, answer in (answers or {}).get("answers", {}).items():
        if qid not in bundle.questions:
            yield warning(f"{ANSWERS_FILE}: answer {qid} matches no question")
        elif answer.get("choice") is not None and answer["choice"] not in option_ids(bundle, qid):
            yield warning(f"{ANSWERS_FILE}: answer {qid} chose {answer['choice']}, not an option")


def tab_issues(key: str, data: dict, bundle: Bundle) -> Iterable[Issue]:
    missing = [
        field for field in REQUIRED_LISTS.get(key, ()) if not isinstance(data.get(field), list)
    ]
    return [error(f"missing list: {field}") for field in missing] or TAB_VALIDATORS[key](
        data, bundle
    )


def issues(bundle: Bundle, answers: dict | None = None) -> list[Issue]:
    tab_found = [
        (level, f"{key}.json: {message}")
        for key, data in bundle.tabs.items()
        if data is not None
        for level, message in tab_issues(key, data, bundle)
    ]
    return [
        *map_issues(bundle),
        *registry_issues(bundle),
        *tab_found,
        *answer_issues(answers, bundle),
    ]


def validate(bundle: Bundle, answers: dict | None = None) -> tuple[list[str], list[str]]:
    found = issues(bundle, answers)
    return (
        [message for level, message in found if level == "error"],
        [message for level, message in found if level == "warning"],
    )


def parse_time(value: object) -> datetime:
    try:
        moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return EPOCH
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def is_answered(answer: dict) -> bool:
    return bool(answer.get("choice")) or is_text(answer.get("text", ""))


def answered_ids(bundle: Bundle, answers: dict | None) -> set[str]:
    given = (answers or {}).get("answers", {})
    return {qid for qid, answer in given.items() if qid in bundle.questions and is_answered(answer)}


def is_decision(question: dict) -> bool:
    return question.get("tier") == "decision"


def settlements(bundle: Bundle) -> dict[str, list[tuple[str, str, str]]]:
    found = [
        (q["id"], option.get("id"), target, to)
        for q in bundle.ordered
        for option in objects(q.get("options"))
        for target, to in (option.get("settles") or {}).items()
    ]
    return {
        qid: [(source, oid, to) for source, oid, target, to in found if target == qid]
        for qid in bundle.questions
    }


def question_states(bundle: Bundle, answers: dict | None) -> dict[str, dict]:
    given = (answers or {}).get("answers", {})
    settlers = settlements(bundle)
    states: dict[str, dict] = {}
    visiting: set[str] = set()

    def state_of(qid: str) -> dict:
        if qid in states:
            return states[qid]
        if qid in visiting or qid not in bundle.questions:
            return {"key": "waiting", "on": []}
        visiting.add(qid)
        result = decide(bundle.questions[qid])
        visiting.discard(qid)
        states[qid] = result
        return result

    def choice_of(qid: str) -> str | None:
        state = state_of(qid)
        if state["key"] == "answered":
            return given[qid].get("choice") or None
        return state["choice"] if state["key"] == "settled" else None

    def rules_out(dep: dict) -> bool:
        if "is" not in dep:
            return False
        choice = choice_of(dep["question"])
        moot = state_of(dep["question"])["key"] == "moot"
        return moot or (choice is not None and choice not in dep["is"])

    def holds(dep: dict) -> bool:
        return state_of(dep["question"])["key"] != "moot" and choice_of(dep["question"]) is None

    def decide(question: dict) -> dict:
        qid = question["id"]
        if is_answered(given.get(qid) or {}):
            return {"key": "answered"}
        ruled = next((dep for dep in depends_of(question) if rules_out(dep)), None)
        if ruled is not None:
            return {"key": "moot", "by": ruled["question"]}
        settler = next((s for s in settlers[qid] if choice_of(s[0]) == s[1]), None)
        if settler is not None:
            return {"key": "settled", "by": settler[0], "choice": settler[2]}
        on = [dep["question"] for dep in depends_of(question) if holds(dep)]
        if on:
            return {"key": "waiting", "on": on}
        return {"key": "live" if is_decision(question) else "assumed"}

    for question in bundle.ordered:
        state_of(question["id"])
    return states


def closure(start: str, step: Callable[[str], Iterable[str]]) -> set[str]:
    def grow(seen: set[str], frontier: set[str]) -> set[str]:
        found = {n for f in frontier for n in step(f)} - seen
        return grow(seen | found, found) if found else seen

    return grow(set(), {start})


def pending(ids: Iterable[str], states: dict[str, dict]) -> int:
    return sum(states[qid]["key"] != "answered" for qid in ids)


def reach_counts(bundle: Bundle, states: dict[str, dict]) -> dict[str, int]:
    def neighbours(qid: str) -> list[str]:
        targets = [
            target
            for option in objects(bundle.questions[qid].get("options"))
            for target in (option.get("settles") or {})
        ]
        return [*bundle.dependants[qid], *targets]

    return {qid: pending(closure(qid, neighbours) - {qid}, states) for qid in bundle.questions}


def impact_counts(
    bundle: Bundle, answers: dict | None, states: dict[str, dict], qid: str
) -> dict[str, int]:
    given = (answers or {}).get("answers", {})
    previews = [
        question_states(bundle, {"answers": given | {qid: {"choice": option.get("id")}}})
        for option in objects(bundle.questions[qid].get("options"))
    ]

    def moved(key: str) -> int:
        return len(
            {
                other
                for after in previews
                for other, state in after.items()
                if other != qid and state["key"] == key and states[other]["key"] != key
            }
        )

    return {
        "unlocks": pending(closure(qid, bundle.dependants.__getitem__) - {qid}, states),
        "settles": moved("settled"),
        "rulesOut": moved("moot"),
    }


def next_decisions(bundle: Bundle, states: dict[str, dict]) -> list[dict]:
    first = {qid: at for at, qid in enumerate(bundle.meta.get("first", []))}
    reach = reach_counts(bundle, states)
    live = [q for q in bundle.ordered if is_decision(q) and states[q["id"]]["key"] == "live"]
    return sorted(
        live,
        key=lambda q: (
            first.get(q["id"], float("inf")),
            -reach[q["id"]],
            -q.get("importance", 3),
            q["id"],
        ),
    )


def answered_entry(bundle: Bundle, qid: str, answer: dict) -> dict:
    choice = answer.get("choice") or None
    return {
        "id": qid,
        "tab": bundle.homes[qid],
        "q": bundle.questions[qid].get("q"),
        "choice": choice,
        "label": option_label(bundle, qid, choice),
        "text": answer.get("text", ""),
        "updated_at": answer.get("updated_at", ""),
    }


def brief(bundle: Bundle, question: dict) -> dict:
    return {
        "id": question["id"],
        "tab": bundle.homes[question["id"]],
        "tier": question.get("tier"),
        "q": question.get("q"),
    }


def question_item(bundle: Bundle, question: dict) -> dict:
    return brief(bundle, question) | {
        "kind": question.get("kind", "question"),
        "importance": question.get("importance", 3),
        "assume": question.get("assume"),
    }


def option_label(bundle: Bundle, qid: str, oid: str | None) -> str | None:
    options = objects(bundle.questions[qid].get("options"))
    return next((o.get("label") for o in options if o.get("id") == oid), None)


def decision_counts(bundle: Bundle, states: dict[str, dict]) -> dict:
    decisions = [q["id"] for q in bundle.ordered if is_decision(q)]
    return {
        "answered": sum(states[qid]["key"] == "answered" for qid in decisions),
        "resolved": sum(states[qid]["key"] in ("answered", "settled", "moot") for qid in decisions),
        "total": len(decisions),
    }


def status(bundle: Bundle, answers: dict | None, since: datetime | None = None) -> dict:
    given = (answers or {}).get("answers", {})
    done = answered_ids(bundle, answers)
    states = question_states(bundle, answers)
    changed = [
        qid for qid in done if since is None or parse_time(given[qid].get("updated_at")) > since
    ]
    in_state = {
        key: [q for q in bundle.ordered if states[q["id"]]["key"] == key] for key in STATE_ORDER
    }
    ready = next_decisions(bundle, states)
    waiting = [q for q in in_state["waiting"] if is_decision(q)]
    return {
        "ok": True,
        "map": bundle.meta["id"],
        "total": len(bundle.questions),
        "decisions": decision_counts(bundle, states),
        "answered": sorted(
            (answered_entry(bundle, qid, given[qid]) for qid in changed),
            key=lambda entry: parse_time(entry["updated_at"]),
            reverse=True,
        ),
        "unanswered": [question_item(bundle, q) for q in [*ready, *waiting]],
        "next": [
            question_item(bundle, q)
            | impact_counts(bundle, answers, states, q["id"])
            | {"impact": q.get("impact"), "concerns": concern_names(q)}
            for q in ready
        ],
        "waiting": [question_item(bundle, q) | {"on": states[q["id"]]["on"]} for q in waiting],
        "settled": [
            brief(bundle, q)
            | {
                "by": states[q["id"]]["by"],
                "choice": states[q["id"]]["choice"],
                "label": option_label(bundle, q["id"], states[q["id"]]["choice"]),
            }
            for q in in_state["settled"]
        ],
        "moot": [brief(bundle, q) | {"by": states[q["id"]]["by"]} for q in in_state["moot"]],
        "assumed": sum(
            not is_decision(q) and states[q["id"]]["key"] in ("assumed", "waiting")
            for q in bundle.ordered
        ),
        "overridden": [
            answered_entry(bundle, q["id"], given[q["id"]])
            for q in in_state["answered"]
            if not is_decision(q)
        ],
        "by_tab": {
            key: {
                "answered": sum(bundle.homes[qid] == key for qid in done),
                "total": sum(home == key for home in bundle.homes.values()),
            }
            for key in bundle.tabs
        },
    }


def template_text(relative: str) -> str:
    return (TEMPLATE_DIR / relative).read_text(encoding="utf-8")


def existing_parts(order: Iterable[str], suffix: str) -> list[str]:
    paths = [f"core.{suffix}", *(f"tabs/{key}.{suffix}" for key in order)]
    return [template_text(path) for path in paths if (TEMPLATE_DIR / path).exists()]


def embed_json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False).replace("<", "\\u003c")


def render(bundle: Bundle, answers: dict | None, persist: str = "file") -> str:
    boot = {
        "map": bundle.meta,
        "tabs": [{"key": key, "data": data} for key, data in bundle.tabs.items()],
        "answers": answers,
        "persist": persist,
        "concerns": {
            cid: registry_concerns()[cid]
            for cid in sorted({cid for q in bundle.ordered for cid in concern_ids(q)})
            if cid in registry_concerns()
        },
    }
    parts = {
        "TITLE": html.escape(bundle.meta["title"]),
        "STYLES": "\n".join(existing_parts(bundle.tabs, "css")),
        "SCRIPTS": "\n".join(
            f"<script>\n{script}\n</script>" for script in existing_parts(bundle.tabs, "js")
        ),
        "BOOT": embed_json(boot),
    }
    return PLACEHOLDER.sub(lambda match: parts[match.group(1)], template_text("shell.html"))


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def clean_answers(raw: object, map_id: str) -> dict:
    if not isinstance(raw, dict):
        raise ValueError("body must be a JSON object")
    problems = answers_problems(raw)
    if problems:
        raise ValueError(problems[0])
    if raw["map"] != map_id:
        raise LookupError(f"answers are for map {raw['map']!r}, this is {map_id!r}")
    return {
        "map": map_id,
        "updated_at": now_iso(),
        "answers": {
            str(qid): {
                "choice": answer.get("choice"),
                "text": answer.get("text", ""),
                "updated_at": answer.get("updated_at", ""),
            }
            for qid, answer in raw["answers"].items()
        },
    }


def write_atomic(target: Path, text: str) -> Path:
    fd, temp = tempfile.mkstemp(prefix=f".{target.stem}-", suffix=".tmp", dir=target.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(text)
        os.replace(temp, target)
    except BaseException:
        Path(temp).unlink(missing_ok=True)
        raise
    return target


def write_answers(directory: Path, doc: dict) -> Path:
    return write_atomic(
        directory / ANSWERS_FILE, json.dumps(doc, ensure_ascii=False, indent=2) + "\n"
    )


def write_page(directory: Path, bundle: Bundle, answers: dict | None) -> Path:
    return write_atomic(directory / PAGE_FILE, render(bundle, answers))


def snapshot(directory: Path, bundle: Bundle, answers: dict | None) -> None:
    with suppress(OSError):
        write_page(directory, bundle, answers)


def refresh_snapshot(directory: Path) -> None:
    with suppress(MapError):
        bundle = load_bundle(directory)
        answers = load_answers(directory)
        if not validate(bundle, answers)[0]:
            snapshot(directory, bundle, answers)


def refusal(message: str) -> dict:
    return {"ok": False, "error": message}


def put_answers(
    directory: Path, map_id: str, content_type: str, length: int, read: Callable[[int], bytes]
) -> tuple[int, dict]:
    if content_type.split(";")[0].strip().lower() != "application/json":
        return HTTPStatus.UNSUPPORTED_MEDIA_TYPE, refusal("send application/json")
    if length <= 0:
        return HTTPStatus.LENGTH_REQUIRED, refusal("Content-Length is required")
    if length > MAX_ANSWERS_BYTES:
        return HTTPStatus.REQUEST_ENTITY_TOO_LARGE, refusal(
            f"answers are capped at {MAX_ANSWERS_BYTES} bytes"
        )
    try:
        doc = clean_answers(json.loads(read(length).decode("utf-8")), map_id)
    except LookupError as exc:
        return HTTPStatus.CONFLICT, refusal(str(exc))
    except (ValueError, UnicodeDecodeError) as exc:
        return HTTPStatus.BAD_REQUEST, refusal(str(exc))
    write_answers(directory, doc)
    refresh_snapshot(directory)
    return HTTPStatus.OK, {
        "ok": True,
        "updated_at": doc["updated_at"],
        "count": len(doc["answers"]),
    }


def host_allowed(host: str | None, origin: str | None, port: int) -> bool:
    hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
    origin_ok = origin is None or origin in {f"http://{h}" for h in hosts}
    return host in hosts and origin_ok


def error_page(errors: list[str]) -> str:
    items = "".join(f"<li>{html.escape(message)}</li>" for message in errors)
    return (
        "<!doctype html><meta charset='utf-8'><title>Design map has errors</title>"
        "<body style='font:15px/1.5 system-ui;margin:40px;max-width:820px'>"
        f"<h1>The design map has errors</h1><p>Fix these and reload.</p><ul>{items}</ul>"
    )


def page_response(directory: Path) -> tuple[int, str]:
    try:
        bundle = load_bundle(directory)
        answers = load_answers(directory)
    except MapError as exc:
        return HTTPStatus.INTERNAL_SERVER_ERROR, error_page(exc.messages)
    errors, _ = validate(bundle, answers)
    if errors:
        return HTTPStatus.INTERNAL_SERVER_ERROR, error_page(errors)
    snapshot(directory, bundle, answers)
    return HTTPStatus.OK, render(bundle, answers, persist="server")


def make_handler(directory: Path, map_id: str) -> type[BaseHTTPRequestHandler]:
    lock = threading.Lock()

    class AnswersHandler(BaseHTTPRequestHandler):
        server_version = "DesignMap/1"

        def log_message(self, format: str, *args: object) -> None:
            return

        def send(self, status: int, body: bytes, content_type: str) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)

        def send_json(self, status: int, payload: dict) -> None:
            self.send(status, json.dumps(payload).encode("utf-8"), "application/json")

        def allowed(self) -> bool:
            port = self.server.server_address[1]
            if host_allowed(self.headers.get("Host"), self.headers.get("Origin"), port):
                return True
            self.send_json(HTTPStatus.FORBIDDEN, refusal("local requests only"))
            return False

        def do_GET(self) -> None:
            if not self.allowed():
                return
            path = self.path.split("?", 1)[0]
            if path == "/":
                with lock:
                    status, page = page_response(directory)
                self.send(status, page.encode("utf-8"), "text/html; charset=utf-8")
            elif path == "/answers":
                current = directory / ANSWERS_FILE
                body = current.read_bytes() if current.exists() else b"null"
                self.send(HTTPStatus.OK, body, "application/json")
            else:
                self.send_json(HTTPStatus.NOT_FOUND, refusal("not found"))

        def do_PUT(self) -> None:
            if not self.allowed():
                return
            if self.path.split("?", 1)[0] != "/answers":
                self.send_json(HTTPStatus.NOT_FOUND, refusal("not found"))
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                length = 0
            with lock:
                status, payload = put_answers(
                    directory, map_id, self.headers.get("Content-Type", ""), length, self.rfile.read
                )
            self.send_json(status, payload)

    return AnswersHandler


def emit(payload: dict) -> None:
    print(json.dumps(payload), flush=True)


def report(bundle: Bundle, answers: dict | None, warnings: list[str]) -> dict:
    return {
        "ok": True,
        "map": bundle.meta["id"],
        "tabs": {
            key: "mapped" if data is not None else "empty" for key, data in bundle.tabs.items()
        },
        "questions": len(bundle.questions),
        "answered": len(answered_ids(bundle, answers)),
        "decisions": decision_counts(bundle, question_states(bundle, answers)),
        "decision_budget": decision_budget(bundle),
        "warnings": warnings,
        "notes": concern_notes(bundle),
    }


def serve(
    directory: Path, bundle: Bundle, answers: dict | None, port: int, warnings: list[str]
) -> int:
    handler = make_handler(directory, bundle.meta["id"])
    try:
        page = write_page(directory, bundle, answers)
    except OSError as exc:
        emit({"ok": False, "errors": [f"could not write {directory / PAGE_FILE}: {exc}"]})
        return 1
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    except OSError as exc:
        emit({"ok": False, "errors": [f"could not listen on 127.0.0.1:{port}: {exc}"]})
        return 1
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    emit(
        {
            "ok": True,
            "url": url,
            "page": str(page.resolve()),
            "answers": str((directory / ANSWERS_FILE).resolve()),
            "warnings": warnings,
        }
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


def parse_since(value: str | None) -> datetime | None:
    if value is None:
        return None
    moment = parse_time(value)
    if moment == EPOCH:
        raise ValueError(f"--since {value!r} is not an ISO timestamp")
    return moment


def slugify(name: str) -> str:
    words = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-").split("-")
    return "-".join(words[:MAX_SLUG_WORDS])[:MAX_SLUG_CHARS].strip("-")


def existing_run(root: Path, slug: str) -> Path | None:
    if not root.is_dir():
        return None
    return max(
        (
            path
            for path in root.iterdir()
            if path.is_dir() and RUN_DATE.match(path.name) and path.name[11:] == slug
        ),
        default=None,
    )


def new_run(root: Path, name: str, today: date) -> dict:
    slug = slugify(name)
    if not slug:
        return {"ok": False, "errors": [f"--new {name!r} leaves no letters or digits for a name"]}
    found = existing_run(root, slug)
    target = found or root / f"{today.isoformat()}-{slug}"
    try:
        target.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        return {"ok": False, "errors": [f"could not create {target}: {exc}"]}
    return {"ok": True, "dir": str(target.resolve()), "slug": slug, "created": found is None}


def usage_errors(args: argparse.Namespace) -> list[str]:
    modes = [
        *(["new"] if args.new is not None else []),
        *(flag for flag in ("check", "serve", "status") if getattr(args, flag)),
    ]
    return [
        *([f"--{' and --'.join(modes)} cannot be combined"] if len(modes) > 1 else []),
        *(["--since only applies to --status"] if args.since and not args.status else []),
        *(["--root only applies to --new"] if args.root and args.new is None else []),
        *(
            ["--data is required unless --new is given"]
            if not args.data and args.new is None
            else []
        ),
        *(
            ["--new takes no --data or --output"]
            if args.new is not None and (args.data or args.output is not None)
            else []
        ),
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", help="Path to the design-map directory.")
    parser.add_argument(
        "--new", metavar="NAME", help="Create the run folder for NAME and print its path."
    )
    parser.add_argument("--root", help=f"With --new: parent folder (default {DEFAULT_ROOT}).")
    parser.add_argument(
        "--output",
        nargs="?",
        const="",
        help=f"Path of the HTML file to write; with no value, {PAGE_FILE} in the map directory.",
    )
    parser.add_argument("--check", action="store_true", help="Validate only; write nothing.")
    parser.add_argument("--serve", action="store_true", help="Serve the page on 127.0.0.1.")
    parser.add_argument("--port", type=int, default=0, help="Port for --serve; 0 picks one.")
    parser.add_argument(
        "--status", action="store_true", help="Print what is answered and what is open."
    )
    parser.add_argument("--since", help="With --status: only answers changed after this time.")
    args = parser.parse_args()

    problems = usage_errors(args)
    try:
        since = parse_since(args.since)
    except ValueError as exc:
        problems.append(str(exc))
    if problems:
        emit({"ok": False, "errors": problems})
        return 1
    if args.new is not None:
        result = new_run(Path(args.root or DEFAULT_ROOT), args.new, date.today())
        emit(result)
        return 0 if result["ok"] else 1
    directory = Path(args.data)
    try:
        bundle = load_bundle(directory)
        answers = load_answers(directory)
    except MapError as exc:
        emit({"ok": False, "errors": exc.messages})
        return 1

    errors, warnings = validate(bundle, answers)
    if errors:
        emit({"ok": False, "errors": errors, "warnings": warnings})
        return 1
    if args.status:
        emit(status(bundle, answers, since))
        return 0
    if args.check:
        emit(report(bundle, answers, warnings) | {"checked": True})
        return 0
    if args.serve:
        return serve(directory, bundle, answers, args.port, warnings)
    if args.output is None:
        emit(
            {
                "ok": False,
                "errors": ["--output is required unless --check, --serve or --status is given"],
            }
        )
        return 1

    output = Path(args.output) if args.output else directory / PAGE_FILE
    try:
        output.parent.mkdir(parents=True, exist_ok=True)
        write_atomic(output, render(bundle, answers))
    except OSError as exc:
        emit({"ok": False, "errors": [f"could not write {output}: {exc}"]})
        return 1
    emit(report(bundle, answers, warnings) | {"output": str(output.resolve())})
    return 0


if __name__ == "__main__":
    sys.exit(main())
