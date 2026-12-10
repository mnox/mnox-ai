"""Tests for plugins/system-design/skills/system-design/scripts/render_map.py."""

from __future__ import annotations

import http.client
import io
import json
import re
import sys
import threading
import unittest
from contextlib import redirect_stdout
from datetime import date
from http.server import ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

from tests._loader import load_script

rm = load_script("render_map")

VENMO = rm.EXAMPLES_DIR / "venmo"
IMPACT = {
    "why": "Decides whether the work runs inline or as a pipeline.",
    "order": "Later questions assume one or the other.",
    "shapes": [{"area": "execution model", "how": "Inline call or queued stages."}],
    "hedge": {"fit": "partly", "how": "Put a queue seam behind the call.", "cost": "One more hop."},
}


def small_meta() -> dict:
    return {
        "id": "tiny",
        "title": "Tiny",
        "prompt": "build a tiny thing",
        "tabs": ["summary", "backend"],
        "categories": [{"key": "S", "name": "Scope", "blurb": "b"}],
        "first": ["S1"],
    }


def small_summary() -> dict:
    return {
        "columns": 3,
        "rows": ["People", "Services", "Stores"],
        "nodes": [
            {"id": "user", "row": 1, "label": "User", "kind": "open", "what": "w"},
            {
                "id": "a",
                "row": 2,
                "col": 1,
                "label": "A",
                "kind": "fork",
                "what": "w",
                "fork": "S2",
            },
            {"id": "b", "row": 2, "col": 2, "label": "B", "kind": "plain", "what": "w"},
            {"id": "c", "row": 2, "col": 3, "label": "C", "kind": "plain", "what": "w"},
            {"id": "db", "row": 3, "col": 1, "label": "DB", "kind": "plain", "what": "w"},
        ],
        "edges": [
            {"from": "user", "to": "a", "route": "elbow"},
            {"from": "a", "to": "b", "route": "h"},
            {"from": "b", "to": "c", "route": "h"},
            {"from": "a", "to": "db", "route": "down"},
        ],
        "questions": [
            {
                "id": "S1",
                "category": "S",
                "tier": "decision",
                "impact": IMPACT,
                "q": "In scope?",
                "decides": "Whether B exists.",
                "importance": 5,
                "default": "yes",
                "options": [
                    {"id": "yes", "label": "Yes", "impact": "B stays.", "changes": ["summary:b"]},
                    {"id": "no", "label": "No", "impact": "B goes."},
                ],
                "targets": ["summary:user"],
            },
            {
                "id": "S2",
                "category": "S",
                "tier": "decision",
                "impact": IMPACT,
                "kind": "fork",
                "q": "Which way?",
                "decides": "The shape of A.",
                "options": [
                    {"id": "left", "label": "Left", "when": "x", "impact": "i"},
                    {"id": "right", "label": "Right", "when": "y", "impact": "i"},
                ],
                "targets": ["summary:a"],
            },
        ],
    }


def write_map(root: Path, meta: dict, **tabs: dict) -> Path:
    root.mkdir(parents=True, exist_ok=True)
    (root / "map.json").write_text(json.dumps(meta), encoding="utf-8")
    for key, data in tabs.items():
        (root / f"{key.replace('_', '-')}.json").write_text(json.dumps(data), encoding="utf-8")
    return root


def bundle_of(meta: dict | None = None, **tabs: dict | None) -> object:
    meta = meta or small_meta()
    order = meta.get("tabs", list(rm.TAB_KEYS))
    given = {key.replace("_", "-"): data for key, data in tabs.items()}
    return rm.Bundle(
        meta=meta,
        tabs={key: given.get(key) for key in order},
    )


def small_bundle(**extra: dict | None) -> object:
    return bundle_of(small_meta(), summary=small_summary(), **extra)


def run_main(*argv: str) -> tuple[int, dict]:
    buf = io.StringIO()
    old = sys.argv
    sys.argv = ["render_map.py", *argv]
    try:
        with redirect_stdout(buf):
            code = rm.main()
    finally:
        sys.argv = old
    return code, json.loads(buf.getvalue().strip())


def boot_payload(page: str) -> dict:
    match = re.search(r'<script id="dm-boot" type="application/json">(.*?)</script>', page, re.S)
    assert match is not None
    return json.loads(match.group(1))


class LoadTest(unittest.TestCase):
    def test_shipped_example_has_no_errors_or_warnings(self) -> None:
        self.assertEqual(rm.validate(rm.load_bundle(VENMO)), ([], []))

    def test_shipped_example_is_within_its_decision_budget(self) -> None:
        bundle = rm.load_bundle(VENMO)
        decisions = [q for q in bundle.questions.values() if q["tier"] == "decision"]
        self.assertLessEqual(len(decisions), rm.decision_budget(bundle))
        self.assertGreaterEqual(len(decisions), 8)
        self.assertTrue(all(q["tier"] in rm.TIERS for q in bundle.questions.values()))
        self.assertTrue(set(bundle.meta["first"]) <= {q["id"] for q in decisions})

    def test_shipped_example_flow_collapses_the_space(self) -> None:
        bundle = rm.load_bundle(VENMO)
        doc = {"map": "venmo", "updated_at": "t", "answers": {}}
        first = [q["id"] for q in rm.next_decisions(bundle, rm.question_states(bundle, doc))]
        self.assertEqual(first[0], bundle.meta["first"][0])
        doc["answers"]["S2"] = {"choice": "passthrough", "text": "", "updated_at": "t"}
        states = rm.question_states(bundle, doc)
        self.assertGreaterEqual(sum(s["key"] in ("moot", "settled") for s in states.values()), 4)

    def test_shipped_example_is_fully_specified(self) -> None:
        bundle = rm.load_bundle(VENMO)
        questions = list(bundle.questions.values())
        self.assertTrue(all(2 <= len(q["options"]) <= 4 for q in questions))
        self.assertTrue(all("default" in q and "importance" in q for q in questions))
        self.assertTrue(all(o.get("impact") for q in questions for o in q["options"]))

    def test_missing_tab_file_loads_as_empty(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            bundle = rm.load_bundle(root)
            self.assertIsNone(bundle.tabs["backend"])
            self.assertEqual(list(bundle.tabs), ["summary", "backend"])

    def test_default_tab_order_is_all_tabs(self) -> None:
        meta = small_meta()
        del meta["tabs"]
        with TemporaryDirectory() as d:
            bundle = rm.load_bundle(write_map(Path(d), meta, summary=small_summary()))
            self.assertEqual(tuple(bundle.tabs), rm.TAB_KEYS)

    def test_unknown_tab_key_is_fatal(self) -> None:
        meta = small_meta() | {"tabs": ["summary", "billing"]}
        with TemporaryDirectory() as d:
            with self.assertRaises(rm.MapError) as caught:
                rm.load_bundle(write_map(Path(d), meta, summary=small_summary()))
            self.assertTrue(any("unknown tab billing" in m for m in caught.exception.messages))

    def test_invalid_tab_json_is_fatal(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            (root / "backend.json").write_text("{nope", encoding="utf-8")
            with self.assertRaises(rm.MapError):
                rm.load_bundle(root)

    def test_questions_merge_across_tabs(self) -> None:
        backend = {
            "zones": [{"id": "z", "label": "Z"}],
            "components": [
                {"id": "api", "zone": "z", "type": "infra", "kind": "plain", "label": "API"}
                | {"what": "w"}
            ],
            "questions": [
                {
                    "id": "B1",
                    "category": "S",
                    "tier": "decision",
                    "impact": IMPACT,
                    "q": "How big?",
                    "decides": "Partitioning.",
                    "targets": ["backend:api", "summary:db"],
                }
            ],
        }
        bundle = small_bundle(backend=backend)
        self.assertEqual(set(bundle.questions), {"S1", "S2", "B1"})
        self.assertEqual(rm.validate(bundle)[0], [])
        self.assertIn("summary:db", bundle.targeted)

    def test_element_ids_skip_questions(self) -> None:
        data = {
            "tables": [{"id": "users", "columns": [{"id": "email"}]}],
            "questions": [{"id": "Q"}],
        }
        self.assertEqual(rm.element_ids(data), ["users", "email"])


class SharedValidationTest(unittest.TestCase):
    def errors_for(self, bundle: object) -> list[str]:
        return rm.validate(bundle)[0]

    def test_small_map_is_clean(self) -> None:
        self.assertEqual(rm.validate(small_bundle()), ([], []))

    def test_map_needs_id_and_title(self) -> None:
        meta = small_meta() | {"id": "Not An Id", "title": ""}
        errors = self.errors_for(bundle_of(meta, summary=small_summary()))
        self.assertIn("map.json: id is required: lowercase letters, digits and hyphens", errors)
        self.assertIn("map.json: title is required", errors)

    def test_first_must_name_known_questions(self) -> None:
        meta = small_meta() | {"first": ["S9"]}
        errors = self.errors_for(bundle_of(meta, summary=small_summary()))
        self.assertIn("map.json: first names unknown question S9", errors)

    def test_question_ids_unique_across_tabs(self) -> None:
        backend = {"questions": [small_summary()["questions"][0]]}
        errors = self.errors_for(small_bundle(backend=backend))
        self.assertIn("question id S1 is declared more than once (summary, backend)", errors)

    def test_question_needs_known_category(self) -> None:
        summary = small_summary()
        summary["questions"][0]["category"] = "Z"
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertIn(
            "summary.json: question S1: category must be one of the keys in map.json", errors
        )

    def test_option_ids_unique_within_question(self) -> None:
        summary = small_summary()
        summary["questions"][0]["options"][1]["id"] = "yes"
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertIn("summary.json: question S1: option id yes is used twice", errors)

    def test_option_needs_label_and_impact(self) -> None:
        summary = small_summary()
        del summary["questions"][0]["options"][1]["impact"]
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertIn("summary.json: question S1 option no: label and impact are required", errors)

    def test_fork_question_needs_two_options(self) -> None:
        summary = small_summary()
        summary["questions"][1]["options"].pop()
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertIn("summary.json: question S2: a fork needs at least two options", errors)

    def test_default_must_be_an_option(self) -> None:
        summary = small_summary()
        summary["questions"][0]["default"] = "maybe"
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertIn(
            "summary.json: question S1: default must be the id of one of its options", errors
        )

    def test_importance_range(self) -> None:
        summary = small_summary()
        summary["questions"][0]["importance"] = 9
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertIn(
            "summary.json: question S1: importance must be a whole number from 1 to 5", errors
        )

    def test_free_text_question_is_valid(self) -> None:
        summary = small_summary()
        summary["questions"].append(
            {
                "id": "S3",
                "category": "S",
                "tier": "decision",
                "impact": IMPACT,
                "q": "Anything else?",
                "decides": "d",
                "assume": "Nothing else.",
                "targets": ["summary:c"],
            }
        )
        self.assertEqual(self.errors_for(bundle_of(small_meta(), summary=summary)), [])

    def test_ref_to_unknown_element_is_an_error(self) -> None:
        summary = small_summary()
        summary["questions"][0]["targets"] = ["summary:nowhere"]
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertIn(
            "summary.json: question S1: ref summary:nowhere names no element in summary.json",
            errors,
        )

    def test_ref_to_tab_outside_map_is_an_error(self) -> None:
        summary = small_summary()
        summary["questions"][0]["options"][0]["changes"] = ["agents:triage"]
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertTrue(
            any("ref agents:triage names a tab that is not in this map" in e for e in errors)
        )

    def test_ref_to_unmapped_tab_is_a_warning(self) -> None:
        summary = small_summary()
        summary["questions"][0]["options"][0]["changes"] = ["backend:api"]
        errors, warnings = rm.validate(bundle_of(small_meta(), summary=summary))
        self.assertEqual(errors, [])
        self.assertTrue(any("backend tab, which is not mapped yet" in w for w in warnings))

    def test_malformed_ref(self) -> None:
        summary = small_summary()
        summary["questions"][0]["targets"] = ["user"]
        errors = self.errors_for(bundle_of(small_meta(), summary=summary))
        self.assertTrue(any("must look like <tab>:<element id>" in e for e in errors))

    def test_duplicate_element_ids_in_a_tab(self) -> None:
        backend = {"stores": [{"id": "db"}, {"id": "db"}]}
        errors = self.errors_for(small_bundle(backend=backend))
        self.assertIn("backend.json: element id db is used twice", errors)

    def test_question_without_targets_warns(self) -> None:
        summary = small_summary()
        summary["questions"][0]["targets"] = []
        _, warnings = rm.validate(bundle_of(small_meta(), summary=summary))
        self.assertIn("summary.json: question S1: lands on no element (targets is empty)", warnings)

    def test_every_tab_has_a_validator(self) -> None:
        self.assertEqual(set(rm.TAB_VALIDATORS), set(rm.TAB_KEYS))

    def test_ref_fields_outside_questions_are_checked(self) -> None:
        backend = {
            "zones": [{"id": "z", "label": "Z"}],
            "components": [
                {"id": "api", "zone": "z", "type": "infra", "kind": "plain", "label": "A"}
                | {"what": "w", "anchors": ["summary:nowhere"], "refs": ["user"]}
            ],
        }
        errors = self.errors_for(small_bundle(backend=backend))
        self.assertIn(
            "backend.json: api anchors: ref summary:nowhere names no element in summary.json",
            errors,
        )
        self.assertTrue(any("api refs: element ref 'user' must look like" in e for e in errors))

    def test_question_fields_outside_questions_are_checked(self) -> None:
        backend = {
            "zones": [{"id": "z", "label": "Z", "questions": ["S1", "Q9"]}],
            "components": [],
        }
        errors = self.errors_for(small_bundle(backend=backend))
        self.assertEqual(errors, ["backend.json: z questions names unknown question 'Q9'"])


class SummaryValidationTest(unittest.TestCase):
    def summary_errors(self, summary: dict) -> list[str]:
        return rm.validate(bundle_of(small_meta(), summary=summary))[0]

    def test_duplicate_node_id(self) -> None:
        summary = small_summary()
        summary["nodes"].append(summary["nodes"][2] | {"col": 3, "row": 3})
        self.assertIn("summary.json: duplicate node id: b", self.summary_errors(summary))

    def test_two_boxes_in_one_cell(self) -> None:
        summary = small_summary()
        summary["nodes"][2]["col"] = 1
        self.assertIn(
            "summary.json: row 2: more than one box in column 1", self.summary_errors(summary)
        )

    def test_fork_box_needs_a_fork_question(self) -> None:
        summary = small_summary()
        summary["nodes"][1]["fork"] = "S1"
        self.assertIn(
            "summary.json: a: a fork box needs fork set to the id of a fork question",
            self.summary_errors(summary),
        )

    def test_only_fork_boxes_carry_fork(self) -> None:
        summary = small_summary()
        summary["nodes"][2]["fork"] = "S2"
        self.assertIn("summary.json: b: only a fork box carries fork", self.summary_errors(summary))

    def test_constraint_needs_a_note(self) -> None:
        summary = small_summary()
        summary["nodes"][2]["kind"] = "constraint"
        self.assertIn(
            "summary.json: b: a constraint box needs a note saying what imposes it",
            self.summary_errors(summary),
        )

    def test_horizontal_edge_through_a_box_is_rejected(self) -> None:
        summary = small_summary()
        summary["edges"].append({"from": "a", "to": "c", "route": "h"})
        self.assertIn(
            "summary.json: edge a -> c: h would run through another box",
            self.summary_errors(summary),
        )

    def test_elbow_cannot_skip_a_row(self) -> None:
        summary = small_summary()
        summary["edges"].append({"from": "user", "to": "db", "route": "elbow"})
        self.assertTrue(
            any(
                e.startswith("summary.json: edge user -> db: elbow only reaches")
                for e in self.summary_errors(summary)
            )
        )

    def test_down_through_a_box_is_rejected(self) -> None:
        summary = small_summary()
        summary["rows"].append("Outside")
        summary["nodes"].append(
            {"id": "ext", "row": 4, "col": 1, "label": "Ext", "kind": "plain", "what": "w"}
        )
        summary["edges"].append({"from": "a", "to": "ext", "route": "down"})
        self.assertIn(
            "summary.json: edge a -> ext: down would run through another box",
            self.summary_errors(summary),
        )

    def test_riser_needs_via(self) -> None:
        summary = small_summary()
        summary["edges"].append({"from": "b", "to": "db", "route": "riser"})
        self.assertTrue(
            any(
                e.startswith("summary.json: edge b -> db: riser needs a via")
                for e in self.summary_errors(summary)
            )
        )

    def test_warnings_for_orphans(self) -> None:
        summary = small_summary()
        summary["nodes"].append(
            {"id": "lonely", "row": 3, "col": 3, "label": "L", "kind": "open", "what": "w"}
        )
        errors, warnings = rm.validate(bundle_of(small_meta(), summary=summary))
        self.assertEqual(errors, [])
        self.assertIn("summary.json: box lonely has no edges", warnings)
        self.assertIn(
            "summary.json: box lonely is marked open but no question targets it", warnings
        )

    def test_open_box_targeted_from_another_tab_is_fine(self) -> None:
        summary = small_summary()
        summary["questions"][0]["targets"] = ["summary:b"]
        backend = {
            "questions": [
                {
                    "id": "B1",
                    "category": "S",
                    "tier": "decision",
                    "impact": IMPACT,
                    "q": "q",
                    "decides": "d",
                    "targets": ["summary:user"],
                }
            ]
        }
        _, warnings = rm.validate(bundle_of(small_meta(), summary=summary, backend=backend))
        self.assertFalse(any("box user is marked open" in w for w in warnings))


def tab_errors(key: str, data: dict) -> tuple[list[str], list[str]]:
    meta = small_meta() | {"tabs": ["summary", key]}
    return rm.validate(bundle_of(meta, summary=small_summary(), **{key: data}))


def fork(qid: str, *options: str, default: str, targets: list[str]) -> dict:
    return {
        "id": qid,
        "category": "S",
        "tier": "decision",
        "impact": IMPACT,
        "kind": "fork",
        "q": "q",
        "decides": "d",
        "default": default,
        "options": [{"id": o, "label": o, "impact": "i"} for o in options],
        "targets": targets,
    }


def small_backend() -> dict:
    return {
        "zones": [{"id": "z-core", "label": "Core"}],
        "components": [
            {"id": "api", "zone": "z-core", "type": "service", "kind": "plain", "label": "API"}
            | {"what": "w", "summary": "summary:b"},
            {"id": "db", "zone": "z-core", "type": "store", "kind": "fork", "fork": "S2"}
            | {"label": "DB", "what": "w"},
        ],
        "links": [{"from": "api", "to": "db", "mode": "data"}],
        "stack": [
            {"id": "stack-db", "area": "Database", "label": "Store", "fork": "S2"}
            | {"affects": ["backend:db"]}
        ],
        "scale": [
            {"id": "sc-load", "kind": "load", "label": "Load", "value": "~1/s", "question": "S1"}
            | {"values": {"yes": "~1/s", "no": "0/s"}, "affects": ["backend:api"]}
        ],
    }


class BackendValidationTest(unittest.TestCase):
    def errors(self, data: dict) -> list[str]:
        return tab_errors("backend", data)[0]

    def test_small_backend_is_clean(self) -> None:
        self.assertEqual(tab_errors("backend", small_backend()), ([], []))

    def test_component_enums_and_zone(self) -> None:
        data = small_backend()
        data["components"][0] |= {"zone": "z-nowhere", "type": "robot"}
        errors = self.errors(data)
        self.assertIn("backend.json: component api: zone must be the id of a zone", errors)
        self.assertTrue(
            any(e.startswith("backend.json: component api: type must be") for e in errors)
        )

    def test_fork_component_needs_a_fork_question(self) -> None:
        data = small_backend()
        data["components"][1]["fork"] = "S1"
        self.assertIn(
            "backend.json: component db: "
            "a fork component needs fork set to the id of a fork question",
            self.errors(data),
        )

    def test_link_ends_must_be_components(self) -> None:
        data = small_backend()
        data["links"].append({"from": "api", "to": "ghost", "mode": "teleport"})
        errors = self.errors(data)
        self.assertIn("backend.json: link api -> ghost: both ends must be component ids", errors)
        self.assertTrue(any("link api -> ghost: mode must be one of" in e for e in errors))

    def test_stack_needs_exactly_one_of_fork_and_fixed(self) -> None:
        data = small_backend()
        data["stack"][0]["fixed"] = "Postgres"
        self.assertIn(
            "backend.json: stack stack-db: give exactly one of fork or fixed", self.errors(data)
        )

    def test_scale_values_must_be_options(self) -> None:
        data = small_backend()
        data["scale"][0]["values"]["maybe"] = "?"
        data["scale"][0]["value"] = "~2/s"
        errors, warnings = tab_errors("backend", data)
        self.assertIn("backend.json: scale sc-load values: S1 has no option maybe", errors)
        self.assertIn(
            "backend.json: scale sc-load: value differs from values[yes], the assumed option",
            warnings,
        )


def small_data_model() -> dict:
    return {
        "groups": [{"id": "g-a", "label": "A"}, {"id": "g-b", "label": "B"}],
        "types": [
            {"id": "type-id", "name": "id", "base": "uuid", "question": "S1"}
            | {"by": {"yes": "uuid", "no": "bigint"}}
        ],
        "tables": [
            {"id": "users", "group": "g-a", "col": 1, "row": 1, "what": "w"}
            | {"columns": [{"id": "users.id", "name": "id", "type": "@id", "pk": True}]},
            {"id": "payments", "group": "g-b", "col": 2, "row": 1, "what": "w"}
            | {
                "see": ["summary:b"],
                "requires": {"question": "S1", "options": ["yes"]},
                "columns": [
                    {"id": "payments.id", "name": "id", "type": "@id", "pk": True},
                    {"id": "payments.user_id", "name": "user_id", "type": "@id"}
                    | {"ref": "users.id"},
                ],
            },
        ],
    }


class DataModelValidationTest(unittest.TestCase):
    def errors(self, data: dict) -> list[str]:
        return tab_errors("data-model", data)[0]

    def test_small_data_model_is_clean(self) -> None:
        self.assertEqual(tab_errors("data-model", small_data_model()), ([], []))

    def test_tables_cannot_share_a_cell(self) -> None:
        data = small_data_model()
        data["tables"][1]["col"] = 1
        self.assertIn("data-model.json: two tables share cell col 1 row 1", self.errors(data))

    def test_table_inside_another_groups_rectangle(self) -> None:
        data = small_data_model()
        data["tables"].append(
            {"id": "devices", "group": "g-a", "col": 3, "row": 1, "what": "w"}
            | {"columns": [{"id": "devices.id", "name": "id", "type": "uuid", "pk": True}]}
        )
        self.assertIn(
            "data-model.json: group g-a's area contains table payments from group g-b",
            self.errors(data),
        )

    def test_column_rules(self) -> None:
        data = small_data_model()
        columns = data["tables"][1]["columns"]
        columns[0] |= {"null": True, "type": "@money"}
        columns[1] |= {"id": "payments.payer", "ref": "users.nope"}
        errors = self.errors(data)
        self.assertIn(
            "data-model.json: column payments.id: a primary-key column cannot be nullable", errors
        )
        self.assertIn(
            "data-model.json: column payments.id: shared type @money is not in types", errors
        )
        self.assertIn(
            "data-model.json: column payments.payer: id must be <table id>.<column name>", errors
        )
        self.assertIn(
            "data-model.json: column payments.payer: ref users.nope names no column", errors
        )

    def test_conditions_name_real_options(self) -> None:
        data = small_data_model()
        data["tables"][1]["requires"]["options"] = ["perhaps"]
        self.assertIn(
            "data-model.json: table payments requires: S1 has no option perhaps", self.errors(data)
        )


def small_stories() -> dict:
    return {
        "personas": [
            {"id": "payer", "label": "Payer", "kind": "customer", "sub": "s", "device": "Phone"}
            | {"goals": ["g"], "good": "g", "never": ["n"], "summary": "summary:user"}
        ],
        "areas": [
            {
                "id": "area-money",
                "label": "Money",
                "what": "w",
                "stories": [
                    {"id": "st-pay", "title": "Pay", "persona": "payer", "want": "to pay"}
                    | {"soThat": "we are square", "priority": "must", "views": ["v-pay"]}
                    | {"needs": ["need-push"], "questions": ["S1"]}
                ],
            }
        ],
        "platform": {
            "id": "platform",
            "fork": "US1",
            "summary": "s",
            "desktop": "d",
            "needs": [
                {"id": "need-push", "label": "Push", "what": "w"}
                | {"support": {"web": {"level": "partial"}, "app": {"level": "yes"}}}
            ],
        },
        "flows": [{"id": "flow-pay", "label": "Pay"}],
        "views": [
            {"id": "v-pay", "flow": "flow-pay", "label": "Pay", "what": "w"}
            | {"mobile": [{"t": "appbar", "title": "Pay"}], "desktop": [{"t": "topnav"}]}
        ],
        "questions": [fork("US1", "web", "app", default="app", targets=["stories:platform"])],
    }


class StoriesValidationTest(unittest.TestCase):
    def errors(self, data: dict) -> list[str]:
        return tab_errors("stories", data)[0]

    def test_small_stories_is_clean(self) -> None:
        self.assertEqual(tab_errors("stories", small_stories()), ([], []))

    def test_story_references(self) -> None:
        data = small_stories()
        story = data["areas"][0]["stories"][0]
        story |= {"persona": "ghost", "priority": "soon", "views": ["v-nope"]}
        errors = self.errors(data)
        self.assertIn("stories.json: story st-pay: persona ghost is not a persona id", errors)
        self.assertIn("stories.json: story st-pay: names unknown view v-nope", errors)
        self.assertTrue(
            any(e.startswith("stories.json: story st-pay: priority must") for e in errors)
        )

    def test_need_covers_every_platform_option(self) -> None:
        data = small_stories()
        del data["platform"]["needs"][0]["support"]["web"]
        self.assertIn("stories.json: need need-push: no support entry for web", self.errors(data))

    def test_wireframe_components(self) -> None:
        data = small_stories()
        data["views"][0]["mobile"].append({"t": "hologram", "id": "x"})
        errors = self.errors(data)
        self.assertIn("stories.json: view v-pay: unknown wireframe component hologram", errors)
        self.assertIn("stories.json: view v-pay: wireframe components must not carry an id", errors)


def small_operations() -> dict:
    return {
        "events": [
            {"id": "ev-paid", "name": "payment.completed", "producer": "P", "consumers": ["F"]}
            | {"key": "payment_id", "payload": ["payment_id"], "ordering": "o"}
            | {"delivery": "d", "retention": "r"}
        ],
        "webhooks": {"exposed": [{"id": "wh-paid", "event": "ev-paid", "audience": "a"}]},
        "regimes": [
            {"id": "reg-x", "name": "X", "area": "Privacy", "applies": "a", "forces": ["f"]}
            | {"constraint": "A law."}
        ],
        "obligations": [
            {"id": "ob-x", "regime": "reg-x", "label": "l", "forces": "f", "control": "c"}
            | {"refs": ["operations:al-x"], "questions": ["S1"]}
        ],
        "slos": [{"id": "slo-x", "name": "n", "sli": "s", "objective": "99%", "window": "28d"}],
        "alerts": [
            {"id": "al-x", "name": "n", "condition": "c", "severity": "high", "route": "page"}
            | {"pages": "on-call", "playbook": "pb-x", "slo": "slo-x"}
        ],
        "playbooks": [
            {"id": "pb-x", "name": "n", "trigger": "t", "owner": "o", "steps": ["s"]}
            | {"escalation": "e", "rollback": "r"}
        ],
        "pipeline": {
            "stages": [
                {"id": "st-build", "name": "Build", "what": "w"}
                | {"gate": {"id": "gate-build", "label": "l", "kind": "auto"}}
            ],
            "migrations": [{"stage": "st-build", "step": "s"}],
        },
    }


class OperationsValidationTest(unittest.TestCase):
    def errors(self, data: dict) -> list[str]:
        return tab_errors("operations", data)[0]

    def test_small_operations_is_clean(self) -> None:
        self.assertEqual(tab_errors("operations", small_operations()), ([], []))

    def test_internal_links_resolve(self) -> None:
        data = small_operations()
        data["alerts"][0]["playbook"] = "pb-nope"
        data["webhooks"]["exposed"][0]["event"] = "ev-nope"
        data["pipeline"]["migrations"][0]["stage"] = "st-nope"
        errors = self.errors(data)
        self.assertIn("operations.json: alert al-x: playbook pb-nope is not a playbook id", errors)
        self.assertIn("operations.json: webhook wh-paid: event ev-nope is not an event id", errors)
        self.assertIn(
            "operations.json: pipeline migration: stage st-nope is not a stage id", errors
        )

    def test_obligation_needs_a_constraint_or_a_question(self) -> None:
        data = small_operations()
        del data["obligations"][0]["questions"]
        self.assertIn(
            "operations.json: obligation ob-x: needs a constraint or at least one linked question",
            self.errors(data),
        )

    def test_enums(self) -> None:
        data = small_operations()
        data["alerts"][0]["severity"] = "spicy"
        self.assertTrue(
            any(e.startswith("operations.json: alerts al-x: severity") for e in self.errors(data))
        )


def small_agents() -> dict:
    def ev(eid: str, kind: str, gates: list[str]) -> dict:
        return {"id": eid, "label": "l", "kind": kind, "measures": "m", "graders": ["code"]} | {
            "dataset": {"source": "s", "size": "10"},
            "threshold": "t",
            "runs": ["pre-merge"],
            "gates": gates,
        }

    return {
        "agents": [
            {"id": "helper", "label": "Helper", "serves": "s", "purpose": "p", "surface": "s"}
            | {"autonomy": "suggest", "risk": "low", "risk_note": "r", "never": ["n"]}
            | {"model": {"tier": "small", "why": "w"}, "anchors": ["summary:user"]}
            | {"handoff": {"to": "t", "when": "w", "how": "h"}, "data": {"sees": ["s"]}}
            | {"tools": [{"tool": "lookup", "mode": "auto"}]}
            | {"fork": {"question": "AG1", "autonomy": {"none": "none", "suggest": "suggest"}}}
        ],
        "tools": [
            {"id": "lookup", "label": "Look up", "does": "d", "access": "read", "effects": "None."}
        ],
        "skills": [
            {"id": "sk-find", "label": "Find", "kind": "skill", "agent": "helper", "trigger": "t"}
            | {"steps": ["s"], "tools": ["lookup"], "stop": "s"}
        ],
        "guardrails": [
            {"id": "gr-inj", "label": "l", "kind": "injection", "threat": "t", "control": "c"}
            | {"agents": ["helper"]}
        ],
        "evals": [
            ev("ev-q", "quality", ["helper"]),
            ev("ev-s", "safety", ["sk-find"]) | {"tests": ["gr-inj"]},
        ],
        "questions": [fork("AG1", "none", "suggest", default="suggest", targets=["agents:helper"])],
    }


class AgentsValidationTest(unittest.TestCase):
    def errors(self, data: dict) -> list[str]:
        return tab_errors("agents", data)[0]

    def test_small_agents_is_clean(self) -> None:
        self.assertEqual(tab_errors("agents", small_agents()), ([], []))

    def test_required_lists_are_checked_before_the_tab(self) -> None:
        self.assertEqual(self.errors({}), ["agents.json: missing list: agents"])
        self.assertEqual(
            tab_errors("data-model", {"groups": []})[0], ["data-model.json: missing list: tables"]
        )

    def test_fork_autonomy_covers_options_and_matches_default(self) -> None:
        data = small_agents()
        data["agents"][0]["autonomy"] = "bounded"
        del data["agents"][0]["fork"]["autonomy"]["none"]
        errors = self.errors(data)
        self.assertIn("agents.json: agent helper: fork.autonomy has no level for none", errors)
        self.assertIn(
            "agents.json: agent helper: "
            "autonomy must equal fork.autonomy[suggest], the assumed option",
            errors,
        )

    def test_skill_tools_must_be_granted(self) -> None:
        data = small_agents()
        data["tools"].append(
            {"id": "refund", "label": "Refund", "does": "d", "access": "write", "effects": "e"}
        )
        data["skills"][0]["tools"].append("refund")
        self.assertIn(
            "agents.json: skill sk-find: tool refund is not granted to helper", self.errors(data)
        )

    def test_coverage_warnings(self) -> None:
        data = small_agents()
        data["evals"] = data["evals"][:1]
        errors, warnings = tab_errors("agents", data)
        self.assertEqual(errors, [])
        self.assertIn("agents.json: agent helper has no safety eval", warnings)
        self.assertIn("agents.json: guardrail gr-inj is not tested by any eval", warnings)

    def test_no_agents_needs_a_stance(self) -> None:
        self.assertIn(
            "agents.json: a map with no agents needs a stance summary saying why",
            self.errors({"agents": []}),
        )


class StatusTest(unittest.TestCase):
    def doc(self, **answers: dict) -> dict:
        return {"map": "tiny", "updated_at": "t", "answers": answers}

    def test_nothing_answered(self) -> None:
        report = rm.status(small_bundle(), None)
        self.assertEqual(report["answered"], [])
        self.assertEqual([u["id"] for u in report["unanswered"]], ["S1", "S2"])
        self.assertEqual(
            report["by_tab"],
            {"summary": {"answered": 0, "total": 2}, "backend": {"answered": 0, "total": 0}},
        )

    def test_answered_newest_first_and_free_text(self) -> None:
        answers = self.doc(
            S1={"choice": "no", "text": "", "updated_at": "2026-11-25T10:00:00Z"},
            S2={"choice": None, "text": "Left, mostly", "updated_at": "2026-11-25T11:00:00.5Z"},
        )
        report = rm.status(small_bundle(), answers)
        self.assertEqual([a["id"] for a in report["answered"]], ["S2", "S1"])
        self.assertEqual(
            report["answered"][1],
            {
                "id": "S1",
                "tab": "summary",
                "q": "In scope?",
                "choice": "no",
                "label": "No",
                "text": "",
                "updated_at": "2026-11-25T10:00:00Z",
            },
        )
        self.assertIsNone(report["answered"][0]["choice"])
        self.assertIsNone(report["answered"][0]["label"])
        self.assertEqual(report["unanswered"], [])

    def test_cleared_answers_count_as_unanswered(self) -> None:
        answers = self.doc(S1={"choice": None, "text": " ", "updated_at": "2026-11-25T10:00:00Z"})
        report = rm.status(small_bundle(), answers)
        self.assertEqual(report["answered"], [])
        self.assertEqual(
            report["unanswered"][0],
            {
                "id": "S1",
                "tab": "summary",
                "tier": "decision",
                "kind": "question",
                "importance": 5,
                "q": "In scope?",
                "assume": None,
            },
        )

    def test_rank_follows_first_then_reach_then_importance_then_id(self) -> None:
        meta = small_meta() | {"first": ["S3"]}
        summary = small_summary()
        summary["questions"] += [
            {
                "id": "S3",
                "category": "S",
                "tier": "decision",
                "impact": IMPACT,
                "q": "q",
                "decides": "d",
                "importance": 1,
            },
            {
                "id": "S4",
                "category": "S",
                "tier": "decision",
                "impact": IMPACT,
                "kind": "fork",
                "q": "q",
                "decides": "d",
                "importance": 3,
            }
            | {"options": summary["questions"][1]["options"]},
        ]
        report = rm.status(bundle_of(meta, summary=summary), None)
        self.assertEqual([u["id"] for u in report["unanswered"]], ["S3", "S1", "S2", "S4"])

    def test_since_limits_answered(self) -> None:
        answers = self.doc(
            S1={"choice": "no", "text": "", "updated_at": "2026-11-25T10:00:00Z"},
            S2={"choice": "left", "text": "", "updated_at": "2026-11-25T12:00:00Z"},
        )
        since = rm.parse_since("2026-11-25T11:00:00Z")
        report = rm.status(small_bundle(), answers, since)
        self.assertEqual([a["id"] for a in report["answered"]], ["S2"])
        self.assertEqual(report["by_tab"]["summary"]["answered"], 2)

    def test_status_command_reads_answers_and_writes_nothing(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            rm.write_answers(root, self.doc(S1={"choice": "yes", "text": "", "updated_at": "t"}))
            before = sorted(p.name for p in root.iterdir())
            code, payload = run_main("--data", str(root), "--status")
            self.assertEqual(code, 0)
            self.assertEqual(payload["total"], 2)
            self.assertEqual([a["id"] for a in payload["answered"]], ["S1"])
            self.assertEqual(sorted(p.name for p in root.iterdir()), before)

    def test_status_flags(self) -> None:
        code, payload = run_main("--data", str(VENMO), "--status", "--since", "yesterday")
        self.assertEqual(code, 1)
        self.assertIn("--since 'yesterday' is not an ISO timestamp", payload["errors"])
        code, payload = run_main("--data", str(VENMO), "--check", "--since", "2026-01-01")
        self.assertEqual(code, 1)
        self.assertIn("--since only applies to --status", payload["errors"])


class AnswersTest(unittest.TestCase):
    def answers(self, **answers: dict) -> dict:
        return {"map": "tiny", "updated_at": "2026-11-25T10:00:00Z", "answers": answers}

    def test_load_answers_absent(self) -> None:
        with TemporaryDirectory() as d:
            self.assertIsNone(rm.load_answers(Path(d)))

    def test_load_answers_rejects_bad_shape(self) -> None:
        with TemporaryDirectory() as d:
            (Path(d) / "answers.json").write_text(json.dumps({"answers": []}), encoding="utf-8")
            with self.assertRaises(rm.MapError):
                rm.load_answers(Path(d))

    def test_answer_warnings(self) -> None:
        doc = self.answers(
            S9={"choice": None, "text": "hi", "updated_at": ""},
            S1={"choice": "maybe", "text": "", "updated_at": ""},
        )
        _, warnings = rm.validate(small_bundle(), doc)
        self.assertIn("answers.json: answer S9 matches no question", warnings)
        self.assertIn("answers.json: answer S1 chose maybe, not an option", warnings)

    def test_clean_answers_rebuilds_the_document(self) -> None:
        raw = {
            "map": "tiny",
            "answers": {"S1": {"choice": "yes", "text": "ok", "updated_at": "t", "extra": 1}},
            "junk": True,
        }
        doc = rm.clean_answers(raw, "tiny")
        self.assertEqual(set(doc), {"map", "updated_at", "answers"})
        self.assertEqual(doc["answers"]["S1"], {"choice": "yes", "text": "ok", "updated_at": "t"})

    def test_clean_answers_rejects_other_maps(self) -> None:
        with self.assertRaises(LookupError):
            rm.clean_answers({"map": "other", "answers": {}}, "tiny")

    def test_write_answers_is_atomic(self) -> None:
        with TemporaryDirectory() as d:
            target = rm.write_answers(Path(d), self.answers())
            self.assertEqual(json.loads(target.read_text(encoding="utf-8"))["map"], "tiny")
            self.assertEqual(sorted(p.name for p in Path(d).iterdir()), ["answers.json"])


class PutAnswersTest(unittest.TestCase):
    def put(
        self,
        directory: Path,
        body: bytes,
        content_type: str = "application/json",
        length: int | None = None,
    ) -> tuple[int, dict]:
        stream = io.BytesIO(body)
        size = len(body) if length is None else length
        return rm.put_answers(directory, "tiny", content_type, size, stream.read)

    def test_valid_put_writes_answers_json(self) -> None:
        with TemporaryDirectory() as d:
            body = json.dumps(
                {
                    "map": "tiny",
                    "answers": {
                        "S1": {"choice": "no", "text": "", "updated_at": "2026-11-25T10:00:00Z"}
                    },
                }
            )
            status, payload = self.put(Path(d), body.encode())
            self.assertEqual(status, 200)
            self.assertTrue(payload["ok"])
            saved = json.loads((Path(d) / "answers.json").read_text(encoding="utf-8"))
            self.assertEqual(saved["answers"]["S1"]["choice"], "no")

    def test_wrong_content_type(self) -> None:
        with TemporaryDirectory() as d:
            self.assertEqual(self.put(Path(d), b"{}", "text/plain")[0], 415)

    def test_oversized_body_is_refused_unread(self) -> None:
        with TemporaryDirectory() as d:
            status, _ = self.put(Path(d), b"", length=rm.MAX_ANSWERS_BYTES + 1)
            self.assertEqual(status, 413)
            self.assertFalse((Path(d) / "answers.json").exists())

    def test_missing_length(self) -> None:
        with TemporaryDirectory() as d:
            self.assertEqual(self.put(Path(d), b"", length=0)[0], 411)

    def test_bad_json(self) -> None:
        with TemporaryDirectory() as d:
            self.assertEqual(self.put(Path(d), b"{nope")[0], 400)

    def test_bad_shape(self) -> None:
        with TemporaryDirectory() as d:
            body = json.dumps({"map": "tiny", "answers": {"S1": {"choice": 3}}}).encode()
            self.assertEqual(self.put(Path(d), body)[0], 400)

    def test_other_map(self) -> None:
        with TemporaryDirectory() as d:
            body = json.dumps({"map": "other", "answers": {}}).encode()
            self.assertEqual(self.put(Path(d), body)[0], 409)

    def test_host_and_origin_checks(self) -> None:
        self.assertTrue(rm.host_allowed("127.0.0.1:8000", None, 8000))
        self.assertTrue(rm.host_allowed("localhost:8000", "http://localhost:8000", 8000))
        self.assertFalse(rm.host_allowed("evil.example:8000", None, 8000))
        self.assertFalse(rm.host_allowed("127.0.0.1:8000", "http://evil.example", 8000))
        self.assertFalse(rm.host_allowed(None, None, 8000))


class RenderTest(unittest.TestCase):
    def page(self, answers: dict | None = None, persist: str = "file") -> str:
        return rm.render(small_bundle(), answers, persist)

    def test_render_fills_every_placeholder(self) -> None:
        page = self.page()
        self.assertIsNone(rm.PLACEHOLDER.search(page))
        self.assertIn("<title>Tiny</title>", page)

    def test_render_inlines_core_and_listed_tabs_only(self) -> None:
        page = self.page()
        self.assertIn("DesignMap.registerTab({key: 'summary'", page)
        self.assertIn("const KEY = 'backend'", page)
        self.assertNotIn("const KEY = 'agents'", page)
        self.assertNotIn("<link", page)
        self.assertNotIn(" src=", page)

    def test_boot_payload_round_trips(self) -> None:
        boot = boot_payload(self.page())
        self.assertEqual([t["key"] for t in boot["tabs"]], ["summary", "backend"])
        self.assertIsNone(boot["tabs"][1]["data"])
        self.assertEqual(boot["persist"], "file")
        self.assertIsNone(boot["answers"])

    def test_answers_are_embedded(self) -> None:
        answers = {
            "map": "tiny",
            "updated_at": "t",
            "answers": {"S1": {"choice": "yes", "text": "", "updated_at": "t"}},
        }
        boot = boot_payload(self.page(answers, "server"))
        self.assertEqual(boot["answers"], answers)
        self.assertEqual(boot["persist"], "server")

    def test_data_cannot_close_the_script_tag(self) -> None:
        summary = small_summary()
        summary["nodes"][0]["what"] = "</script><script>alert(1)</script><!--"
        page = rm.render(bundle_of(small_meta(), summary=summary), None)
        self.assertEqual(page.count("</script>"), page.count("<script"))
        self.assertNotIn("<!--", page)
        boot = boot_payload(page)
        self.assertEqual(
            boot["tabs"][0]["data"]["nodes"][0]["what"], "</script><script>alert(1)</script><!--"
        )

    def test_data_cannot_inject_placeholders(self) -> None:
        summary = small_summary()
        summary["nodes"][0]["what"] = "__SCRIPTS__ __STYLES__"
        boot = boot_payload(rm.render(bundle_of(small_meta(), summary=summary), None))
        self.assertEqual(boot["tabs"][0]["data"]["nodes"][0]["what"], "__SCRIPTS__ __STYLES__")

    def test_title_is_escaped(self) -> None:
        page = rm.render(
            bundle_of(small_meta() | {"title": "A <b> & C"}, summary=small_summary()), None
        )
        self.assertIn("<title>A &lt;b&gt; &amp; C</title>", page)

    def test_page_response_serves_and_reports_errors(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            status, page = rm.page_response(root)
            self.assertEqual(status, 200)
            self.assertEqual(boot_payload(page)["persist"], "server")
            (root / "map.json").write_text(
                json.dumps(small_meta() | {"first": ["Z9"]}), encoding="utf-8"
            )
            status, page = rm.page_response(root)
            self.assertEqual(status, 500)
            self.assertIn("first names unknown question Z9", page)


class ServerTest(unittest.TestCase):
    def test_server_round_trip(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            server = ThreadingHTTPServer(("127.0.0.1", 0), rm.make_handler(root, "tiny"))
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            port = server.server_address[1]
            try:
                conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
                body = json.dumps(
                    {
                        "map": "tiny",
                        "answers": {"S1": {"choice": "yes", "text": "", "updated_at": "t"}},
                    }
                )
                conn.request("PUT", "/answers", body, {"Content-Type": "application/json"})
                response = conn.getresponse()
                self.assertTrue(json.loads(response.read())["ok"])
                self.assertEqual(response.status, 200)
                conn.request("GET", "/")
                response = conn.getresponse()
                page = response.read().decode("utf-8")
                self.assertEqual(response.status, 200)
                self.assertEqual(boot_payload(page)["answers"]["answers"]["S1"]["choice"], "yes")
                conn.request("PUT", "/map.json", "{}", {"Content-Type": "application/json"})
                response = conn.getresponse()
                response.read()
                self.assertEqual(response.status, 404)
                conn.request("GET", "/", headers={"Host": "evil.example"})
                response = conn.getresponse()
                response.read()
                self.assertEqual(response.status, 403)
                conn.close()
            finally:
                server.shutdown()
                server.server_close()


def tiny_answers(choice: str) -> dict:
    return {
        "map": "tiny",
        "updated_at": "t",
        "answers": {"S1": {"choice": choice, "text": "", "updated_at": "t"}},
    }


class SnapshotServerTest(unittest.TestCase):
    def request(self, port: int, method: str, path: str, body: str | None = None) -> int:
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        try:
            conn.request(method, path, body, {"Content-Type": "application/json"})
            response = conn.getresponse()
            response.read()
            return response.status
        finally:
            conn.close()

    def run_server(self, root: Path) -> tuple[ThreadingHTTPServer, int]:
        server = ThreadingHTTPServer(("127.0.0.1", 0), rm.make_handler(root, "tiny"))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return server, server.server_address[1]

    def snapshot_choice(self, root: Path) -> str | None:
        answers = boot_payload((root / "index.html").read_text(encoding="utf-8"))["answers"]
        return answers["answers"]["S1"]["choice"] if answers else None

    def test_put_and_get_rewrite_the_snapshot(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            _, port = self.run_server(root)
            body = json.dumps(tiny_answers("no"))
            self.assertEqual(self.request(port, "PUT", "/answers", body), 200)
            boot = boot_payload((root / "index.html").read_text(encoding="utf-8"))
            self.assertEqual(boot["persist"], "file")
            self.assertEqual(self.snapshot_choice(root), "no")
            rm.write_answers(root, tiny_answers("yes"))
            self.assertEqual(self.snapshot_choice(root), "no")
            self.assertEqual(self.request(port, "GET", "/"), 200)
            self.assertEqual(self.snapshot_choice(root), "yes")
            self.assertEqual(
                sorted(p.name for p in root.iterdir()),
                ["answers.json", "index.html", "map.json", "summary.json"],
            )

    def test_snapshot_is_kept_while_the_map_has_errors(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            rm.write_page(root, rm.load_bundle(root), tiny_answers("yes"))
            (root / "map.json").write_text(
                json.dumps(small_meta() | {"first": ["Z9"]}), encoding="utf-8"
            )
            _, port = self.run_server(root)
            self.assertEqual(self.request(port, "GET", "/"), 500)
            self.assertEqual(self.snapshot_choice(root), "yes")

    def test_snapshot_failure_does_not_break_responses(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            (root / "index.html").mkdir()
            (root / "index.html" / "keep").write_text("x", encoding="utf-8")
            _, port = self.run_server(root)
            body = json.dumps(tiny_answers("no"))
            self.assertEqual(self.request(port, "PUT", "/answers", body), 200)
            self.assertEqual(self.request(port, "GET", "/"), 200)
            self.assertTrue((root / "index.html").is_dir())
            self.assertEqual(
                sorted(p.name for p in root.iterdir()),
                ["answers.json", "index.html", "map.json", "summary.json"],
            )

    def test_serve_writes_the_snapshot_before_reporting(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d), small_meta(), summary=small_summary())
            rm.write_answers(root, tiny_answers("yes"))
            started: list[ThreadingHTTPServer] = []

            class Recording(ThreadingHTTPServer):
                def serve_forever(self, poll_interval: float = 0.5) -> None:
                    started.append(self)

            original = rm.ThreadingHTTPServer
            rm.ThreadingHTTPServer = Recording
            buf = io.StringIO()
            try:
                with redirect_stdout(buf):
                    code = rm.serve(root, rm.load_bundle(root), rm.load_answers(root), 0, [])
            finally:
                rm.ThreadingHTTPServer = original
            payload = json.loads(buf.getvalue().strip())
            self.assertEqual(code, 0)
            self.assertEqual(len(started), 1)
            self.assertEqual(payload["page"], str((root / "index.html").resolve()))
            self.assertEqual(payload["answers"], str((root / "answers.json").resolve()))
            self.assertEqual(self.snapshot_choice(root), "yes")


class NewRunTest(unittest.TestCase):
    def test_slugify(self) -> None:
        cases = {
            "Interview notes pipeline": "interview-notes-pipeline",
            "  Venmo!!  P2P -- payments ": "venmo-p2p-payments",
            "a b c d e f": "a-b-c-d",
            "Café_Ledger v2": "caf-ledger-v2",
            "x" * 50: "x" * 40,
            "alpha " + "b" * 40: "alpha-" + "b" * 34,
            "---": "",
            "": "",
        }
        for name, slug in cases.items():
            with self.subTest(name=name):
                self.assertEqual(rm.slugify(name), slug)

    def test_new_run_creates_a_dated_folder(self) -> None:
        with TemporaryDirectory() as d:
            root = Path(d) / "system-design"
            result = rm.new_run(root, "Interview Notes Pipeline", date(2026, 12, 10))
            target = root / "2026-12-10-interview-notes-pipeline"
            self.assertEqual(
                result,
                {
                    "ok": True,
                    "dir": str(target.resolve()),
                    "slug": "interview-notes-pipeline",
                    "created": True,
                },
            )
            self.assertTrue(target.is_dir())
            self.assertEqual(list(target.iterdir()), [])

    def test_new_run_returns_an_existing_folder_from_any_date(self) -> None:
        with TemporaryDirectory() as d:
            root = Path(d)
            earlier = root / "2026-11-02-interview-notes"
            earlier.mkdir()
            (root / "2026-11-03-interview-notes-pipeline").mkdir()
            (root / "interview-notes").mkdir()
            result = rm.new_run(root, "interview notes", date(2026, 12, 10))
            self.assertEqual(result["dir"], str(earlier.resolve()))
            self.assertFalse(result["created"])
            self.assertEqual(
                sorted(p.name for p in root.iterdir()),
                [
                    "2026-11-02-interview-notes",
                    "2026-11-03-interview-notes-pipeline",
                    "interview-notes",
                ],
            )

    def test_new_run_refuses_an_empty_name(self) -> None:
        with TemporaryDirectory() as d:
            result = rm.new_run(Path(d), "!!!", date(2026, 12, 10))
            self.assertFalse(result["ok"])
            self.assertEqual(list(Path(d).iterdir()), [])

    def test_new_command_uses_today_and_root(self) -> None:
        with TemporaryDirectory() as d:
            today = date.today().isoformat()
            code, payload = run_main("--new", "Ledger Core", "--root", d)
            self.assertEqual(code, 0)
            self.assertEqual(payload["dir"], str((Path(d) / f"{today}-ledger-core").resolve()))
            self.assertTrue(payload["created"])
            code, payload = run_main("--new", "ledger core", "--root", d)
            self.assertEqual(code, 0)
            self.assertFalse(payload["created"])
            self.assertEqual(len(list(Path(d).iterdir())), 1)

    def test_new_usage_errors(self) -> None:
        for argv in (
            ("--new", "x", "--data", str(VENMO)),
            ("--new", "x", "--output"),
            ("--new", "x", "--check"),
            ("--root", "r", "--data", str(VENMO), "--check"),
            ("--check",),
            ("--new", "?"),
        ):
            with self.subTest(argv=argv):
                code, payload = run_main(*argv)
                self.assertEqual(code, 1)
                self.assertFalse(payload["ok"])


class MainTest(unittest.TestCase):
    def test_writes_page_and_reports(self) -> None:
        with TemporaryDirectory() as d:
            out = Path(d) / "nested" / "map.html"
            code, payload = run_main("--data", str(VENMO), "--output", str(out))
            self.assertEqual(code, 0)
            self.assertTrue(payload["ok"])
            self.assertEqual(payload["tabs"], {key: "mapped" for key in rm.TAB_KEYS})
            self.assertEqual(payload["questions"], len(rm.load_bundle(VENMO).questions))
            self.assertIn("Venmo", out.read_text(encoding="utf-8"))

    def test_output_without_value_writes_index_html(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d) / "m", small_meta(), summary=small_summary())
            rm.write_answers(root, tiny_answers("no"))
            code, payload = run_main("--data", str(root), "--output")
            self.assertEqual(code, 0)
            self.assertEqual(payload["output"], str((root / "index.html").resolve()))
            boot = boot_payload((root / "index.html").read_text(encoding="utf-8"))
            self.assertEqual(boot["persist"], "file")
            self.assertEqual(boot["answers"]["answers"]["S1"]["choice"], "no")
            self.assertEqual(
                sorted(p.name for p in root.iterdir()),
                ["answers.json", "index.html", "map.json", "summary.json"],
            )

    def test_check_writes_nothing(self) -> None:
        code, payload = run_main("--data", str(VENMO), "--check")
        self.assertEqual(code, 0)
        self.assertTrue(payload["checked"])
        self.assertFalse((VENMO / "index.html").exists())

    def test_embeds_answers_from_the_map_directory(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d) / "m", small_meta(), summary=small_summary())
            rm.write_answers(
                root,
                {
                    "map": "tiny",
                    "updated_at": "t",
                    "answers": {"S1": {"choice": "no", "text": "", "updated_at": "t"}},
                },
            )
            out = Path(d) / "out.html"
            code, payload = run_main("--data", str(root), "--output", str(out))
            self.assertEqual(code, 0)
            self.assertEqual(payload["answered"], 1)
            boot = boot_payload(out.read_text(encoding="utf-8"))
            self.assertEqual(boot["answers"]["answers"]["S1"]["choice"], "no")

    def test_invalid_data_exits_non_zero(self) -> None:
        with TemporaryDirectory() as d:
            summary = small_summary() | {"edges": [{"from": "x", "to": "y", "route": "h"}]}
            root = write_map(Path(d) / "m", small_meta(), summary=summary)
            code, payload = run_main("--data", str(root), "--output", str(Path(d) / "o.html"))
            self.assertEqual(code, 1)
            self.assertFalse(payload["ok"])
            self.assertFalse((Path(d) / "o.html").exists())

    def test_unreadable_directory(self) -> None:
        code, payload = run_main("--data", "does-not-exist", "--check")
        self.assertEqual(code, 1)
        self.assertFalse(payload["ok"])

    def test_output_required_without_check(self) -> None:
        code, payload = run_main("--data", str(VENMO))
        self.assertEqual(code, 1)
        self.assertIn(
            "--output is required unless --check, --serve or --status is given", payload["errors"]
        )

    def test_check_and_serve_conflict(self) -> None:
        code, payload = run_main("--data", str(VENMO), "--check", "--serve")
        self.assertEqual(code, 1)
        self.assertFalse(payload["ok"])


def flow_question(
    qid: str,
    tier: str = "decision",
    depends: list | None = None,
    settles: dict | None = None,
    importance: int = 3,
    options: tuple[str, ...] = ("x", "y"),
) -> dict:
    question = {
        "id": qid,
        "category": "S",
        "tier": tier,
        "importance": importance,
        "q": f"{qid}?",
        "decides": "d",
        "default": options[0],
        "options": [
            {"id": o, "label": o.upper(), "impact": "i"}
            | ({"settles": settles[o]} if settles and o in settles else {})
            for o in options
        ],
        "targets": ["summary:user"],
    }
    return (
        question
        | ({"depends": depends} if depends else {})
        | ({"impact": IMPACT} if tier == "decision" else {})
    )


def flow_questions() -> list[dict]:
    return [
        flow_question("A", settles={"y": {"E": "y", "G": "y", "H": "y"}}),
        flow_question("B", depends=[{"question": "A", "is": ["x"]}]),
        flow_question("C", depends=[{"question": "A"}], importance=5),
        flow_question("D", tier="assumption", depends=[{"question": "B"}]),
        flow_question("E", tier="assumption"),
        flow_question("G", tier="assumption", depends=[{"question": "A", "is": ["x"]}]),
        flow_question("H", tier="assumption", depends=[{"question": "C"}]),
    ]


def flow_bundle(extra: list[dict] | None = None, **meta: object) -> object:
    summary = small_summary()
    summary["questions"] += extra if extra is not None else flow_questions()
    return bundle_of(small_meta() | {"first": []} | meta, summary=summary)


def flow_doc(**choices: str | None) -> dict:
    answers = {
        qid: {"choice": choice, "text": "" if choice else "in my own words", "updated_at": "t"}
        for qid, choice in choices.items()
    }
    return {"map": "tiny", "updated_at": "t", "answers": answers}


class FlowStateTest(unittest.TestCase):
    def keys(self, doc: dict | None = None) -> dict[str, str]:
        states = rm.question_states(flow_bundle(), doc)
        return {qid: state["key"] for qid, state in states.items()}

    def test_flow_fixture_is_valid(self) -> None:
        self.assertEqual(rm.validate(flow_bundle()), ([], []))

    def test_initial_states(self) -> None:
        states = rm.question_states(flow_bundle(), None)
        self.assertEqual(states["A"], {"key": "live"})
        self.assertEqual(states["B"], {"key": "waiting", "on": ["A"]})
        self.assertEqual(states["D"], {"key": "waiting", "on": ["B"]})
        self.assertEqual(states["E"], {"key": "assumed"})

    def test_choice_inside_is_unlocks(self) -> None:
        keys = self.keys(flow_doc(A="x"))
        self.assertEqual((keys["A"], keys["B"], keys["C"]), ("answered", "live", "live"))
        self.assertEqual((keys["D"], keys["E"], keys["G"]), ("waiting", "assumed", "assumed"))

    def test_choice_outside_is_rules_out_and_settles(self) -> None:
        states = rm.question_states(flow_bundle(), flow_doc(A="y"))
        self.assertEqual(states["B"], {"key": "moot", "by": "A"})
        self.assertEqual(states["E"], {"key": "settled", "by": "A", "choice": "y"})
        self.assertEqual(states["D"]["key"], "assumed")

    def test_answered_beats_moot(self) -> None:
        self.assertEqual(self.keys(flow_doc(A="y", B="x"))["B"], "answered")

    def test_moot_beats_settled(self) -> None:
        self.assertEqual(self.keys(flow_doc(A="y"))["G"], "moot")

    def test_settled_beats_waiting(self) -> None:
        keys = self.keys(flow_doc(A="y"))
        self.assertEqual((keys["C"], keys["H"]), ("live", "settled"))

    def test_text_only_answer_keeps_dependants_waiting(self) -> None:
        keys = self.keys(flow_doc(A=None))
        self.assertEqual((keys["A"], keys["B"], keys["C"]), ("answered", "waiting", "waiting"))

    def test_changing_an_answer_reopens(self) -> None:
        self.assertEqual(self.keys(flow_doc(A="y"))["E"], "settled")
        keys = self.keys(flow_doc(A="x"))
        self.assertEqual((keys["B"], keys["E"], keys["H"]), ("live", "assumed", "waiting"))

    def test_settles_chain_through_settled_answers(self) -> None:
        extra = [
            flow_question("A", settles={"y": {"E": "y"}}),
            flow_question("E", tier="assumption", settles={"y": {"F": "x"}}),
            flow_question("F", tier="assumption", options=("w", "x")),
        ]
        states = rm.question_states(flow_bundle(extra), flow_doc(A="y"))
        self.assertEqual(states["F"], {"key": "settled", "by": "E", "choice": "x"})

    def test_ranking_uses_first_then_reach_then_importance_then_id(self) -> None:
        bundle = flow_bundle(first=["S2"])
        order = [q["id"] for q in rm.next_decisions(bundle, rm.question_states(bundle, None))]
        self.assertEqual(order, ["S2", "A", "S1"])
        reach = rm.reach_counts(bundle, rm.question_states(bundle, None))
        self.assertEqual(reach["A"], 6)
        answered = flow_doc(A="x")
        order = [q["id"] for q in rm.next_decisions(bundle, rm.question_states(bundle, answered))]
        self.assertEqual(order, ["S2", "C", "B", "S1"])

    def test_impact_counts_match_the_page(self) -> None:
        bundle = flow_bundle()
        states = rm.question_states(bundle, None)
        self.assertEqual(
            rm.impact_counts(bundle, None, states, "A"),
            {"unlocks": 5, "settles": 2, "rulesOut": 2},
        )

    def test_status_shape(self) -> None:
        report = rm.status(flow_bundle(), flow_doc(A="y", E="x"))
        self.assertEqual(report["decisions"], {"answered": 1, "resolved": 2, "total": 5})
        self.assertEqual([n["id"] for n in report["next"]], ["C", "S1", "S2"])
        self.assertEqual(
            {key: report["next"][0][key] for key in ("unlocks", "settles", "rulesOut")},
            {"unlocks": 1, "settles": 0, "rulesOut": 0},
        )
        self.assertEqual(report["waiting"], [])
        self.assertEqual([u["id"] for u in report["unanswered"]], ["C", "S1", "S2"])
        self.assertEqual(
            report["settled"],
            [
                {
                    "id": "H",
                    "tab": "summary",
                    "tier": "assumption",
                    "q": "H?",
                    "by": "A",
                    "choice": "y",
                    "label": "Y",
                }
            ],
        )
        self.assertEqual([(m["id"], m["by"]) for m in report["moot"]], [("B", "A"), ("G", "A")])
        self.assertEqual(report["assumed"], 1)
        self.assertEqual([o["id"] for o in report["overridden"]], ["E"])

    def test_status_lists_waiting_decisions_with_what_they_wait_on(self) -> None:
        report = rm.status(flow_bundle(), None)
        self.assertEqual(
            [(w["id"], w["on"]) for w in report["waiting"]], [("B", ["A"]), ("C", ["A"])]
        )
        self.assertEqual([u["id"] for u in report["unanswered"]], ["A", "S1", "S2", "B", "C"])


class FlowValidationTest(unittest.TestCase):
    def errors(self, extra: list[dict], **meta: object) -> list[str]:
        return rm.validate(flow_bundle(extra, **meta))[0]

    def test_tier_is_required(self) -> None:
        question = flow_question("A")
        del question["tier"]
        self.assertIn(
            "summary.json: question A: tier is required: decision or assumption",
            self.errors([question]),
        )

    def test_assumption_needs_default_or_assume(self) -> None:
        question = flow_question("A", tier="assumption")
        del question["default"]
        self.assertTrue(any("needs a default option" in e for e in self.errors([question])))
        self.assertEqual(self.errors([question | {"assume": "We assume x."}]), [])

    def test_budget_is_enforced(self) -> None:
        found = self.errors([flow_question("A"), flow_question("B")], decision_budget=3)
        self.assertTrue(any("4 decisions exceed the decision budget of 3" in e for e in found))
        self.assertEqual(self.errors([flow_question("A")], decision_budget=3), [])
        self.assertTrue(any("decision_budget" in e for e in self.errors([], decision_budget=0)))

    def test_default_budget_is_twelve(self) -> None:
        extra = [flow_question(f"Q{n}") for n in range(11)]
        self.assertTrue(any("13 decisions exceed" in e for e in self.errors(extra)))

    def test_cycles_are_rejected(self) -> None:
        extra = [
            flow_question("A", depends=[{"question": "B"}]),
            flow_question("B", depends=[{"question": "A"}]),
        ]
        self.assertIn("depends forms a cycle through A, B", self.errors(extra))

    def test_decision_may_depend_only_on_decisions(self) -> None:
        extra = [
            flow_question("A", tier="assumption"),
            flow_question("B", depends=[{"question": "A"}]),
        ]
        self.assertTrue(any("may depend only on decisions" in e for e in self.errors(extra)))

    def test_depends_names_real_questions_and_options(self) -> None:
        extra = [
            flow_question("A"),
            flow_question("B", depends=[{"question": "Z"}]),
            flow_question("C", depends=[{"question": "A", "is": ["nope"]}]),
            flow_question("D", depends=[{"question": "A", "is": []}]),
        ]
        found = self.errors(extra)
        self.assertTrue(any("B: depends on unknown question 'Z'" in e for e in found))
        self.assertTrue(any("A has no option nope" in e for e in found))
        self.assertTrue(any("is must be a non-empty list" in e for e in found))

    def test_settles_targets_must_be_real_and_downstream(self) -> None:
        extra = [
            flow_question("A", settles={"x": {"Z": "x"}, "y": {"A": "x"}}),
            flow_question("B", depends=[{"question": "A"}], settles={"x": {"A": "y"}}),
            flow_question("C", settles={"x": {"B": "nope"}}),
        ]
        found = self.errors(extra)
        self.assertTrue(any("settles unknown question Z" in e for e in found))
        self.assertTrue(any("cannot settle itself" in e for e in found))
        self.assertTrue(any("settles A, which this question depends on" in e for e in found))
        self.assertTrue(any("settles B to 'nope'" in e for e in found))

    def test_first_naming_an_assumption_warns(self) -> None:
        bundle = flow_bundle(first=["E"])
        self.assertIn(
            "map.json: first names E, which is an assumption, not a decision",
            rm.validate(bundle)[1],
        )


class ImpactValidationTest(unittest.TestCase):
    def errors(self, **impact: object) -> list[str]:
        question = flow_question("A") | {"impact": IMPACT | impact}
        return rm.validate(flow_bundle([question]))[0]

    def hedge(self, **hedge: object) -> list[str]:
        return self.errors(hedge=hedge)

    def test_fixture_impact_is_clean(self) -> None:
        self.assertEqual(self.errors(), [])

    def test_decision_needs_impact(self) -> None:
        question = flow_question("A")
        del question["impact"]
        self.assertIn(
            "summary.json: question A: a decision needs an impact summary "
            "(why, order, shapes, hedge)",
            rm.validate(flow_bundle([question]))[0],
        )

    def test_impact_is_optional_on_assumptions(self) -> None:
        self.assertEqual(rm.validate(flow_bundle([flow_question("A", tier="assumption")]))[0], [])

    def test_impact_on_an_assumption_is_still_checked(self) -> None:
        question = flow_question("A", tier="assumption") | {"impact": IMPACT | {"why": ""}}
        found = rm.validate(flow_bundle([question]))[0]
        self.assertIn("summary.json: question A: impact.why is required", found)

    def test_impact_must_be_an_object(self) -> None:
        question = flow_question("A") | {"impact": "big"}
        found = rm.validate(flow_bundle([question]))[0]
        self.assertIn("summary.json: question A: impact must be an object", found)

    def test_why_and_order_are_required_and_capped(self) -> None:
        self.assertTrue(any("impact.why is required" in e for e in self.errors(why=" ")))
        self.assertTrue(any("impact.order is required" in e for e in self.errors(order=None)))
        self.assertEqual(self.errors(why="w" * 240, order="o" * 200), [])
        self.assertTrue(
            any(
                "impact.why is 241 characters; the cap is 240" in e
                for e in self.errors(why="w" * 241)
            )
        )
        self.assertTrue(
            any(
                "impact.order is 201 characters; the cap is 200" in e
                for e in self.errors(order="o" * 201)
            )
        )

    def test_shapes_count_area_and_cap(self) -> None:
        shape = {"area": "state", "how": "h"}
        areas = ["data model", "state", "consistency", "cost", "operations"]
        too_many = [{"area": a, "how": "h"} for a in areas]
        self.assertTrue(any("1 to 4 entries" in e for e in self.errors(shapes=[])))
        self.assertTrue(any("1 to 4 entries" in e for e in self.errors(shapes=too_many)))
        self.assertTrue(any("1 to 4 entries" in e for e in self.errors(shapes=shape)))
        self.assertEqual(self.errors(shapes=too_many[:4]), [])
        self.assertTrue(
            any(
                "impact.shapes[0].area must be one of" in e
                for e in self.errors(shapes=[{"area": "throughput", "how": "h"}])
            )
        )
        self.assertTrue(
            any("lists area 'state' twice" in e for e in self.errors(shapes=[shape, shape]))
        )
        self.assertTrue(
            any(
                "impact.shapes[0].how is required" in e
                for e in self.errors(shapes=[{"area": "state"}])
            )
        )
        self.assertEqual(self.errors(shapes=[{"area": "state", "how": "h" * 140}]), [])
        self.assertTrue(
            any(
                "impact.shapes[0].how is 141 characters; the cap is 140" in e
                for e in self.errors(shapes=[{"area": "state", "how": "h" * 141}])
            )
        )

    def test_every_documented_area_is_accepted(self) -> None:
        areas = [
            "execution model",
            "data model",
            "state",
            "consistency",
            "interfaces",
            "infrastructure",
            "compliance",
            "cost",
            "operations",
            "user experience",
        ]
        self.assertEqual(list(rm.IMPACT_AREAS), areas)

    def test_hedge_fit_and_how(self) -> None:
        self.assertTrue(
            any("impact.hedge must be an object" in e for e in self.errors(hedge="yes"))
        )
        self.assertTrue(
            any("hedge.fit must be one of" in e for e in self.hedge(fit="maybe", how="h", cost="c"))
        )
        self.assertTrue(any("impact.hedge.how is required" in e for e in self.hedge(fit="no")))
        self.assertEqual(self.hedge(fit="yes", how="h" * 240, cost="c" * 160), [])
        self.assertTrue(
            any(
                "impact.hedge.how is 241 characters" in e
                for e in self.hedge(fit="no", how="h" * 241)
            )
        )

    def test_hedge_cost_follows_fit(self) -> None:
        self.assertTrue(
            any("impact.hedge.cost is required" in e for e in self.hedge(fit="yes", how="h"))
        )
        self.assertTrue(
            any("impact.hedge.cost is required" in e for e in self.hedge(fit="partly", how="h"))
        )
        self.assertTrue(
            any(
                "impact.hedge.cost is 161 characters; the cap is 160" in e
                for e in self.hedge(fit="partly", how="h", cost="c" * 161)
            )
        )
        self.assertTrue(
            any(
                "impact.hedge.cost must be empty when fit is no" in e
                for e in self.hedge(fit="no", how="h", cost="c")
            )
        )
        self.assertEqual(self.hedge(fit="no", how="No design serves both."), [])
        self.assertEqual(self.hedge(fit="no", how="No design serves both.", cost=""), [])

    def test_status_next_carries_impact(self) -> None:
        report = rm.status(flow_bundle(), None)
        self.assertEqual([n["impact"] for n in report["next"]], [IMPACT] * len(report["next"]))
        self.assertNotIn("impact", report["waiting"][0])

    def test_example_status_next_carries_impact(self) -> None:
        report = rm.status(rm.load_bundle(VENMO), None)
        head = report["next"][0]
        self.assertEqual(head["id"], "S2")
        self.assertEqual(head["impact"], rm.load_bundle(VENMO).questions["S2"]["impact"])

    def test_every_example_decision_has_impact(self) -> None:
        bundle = rm.load_bundle(VENMO)
        decisions = [q for q in bundle.ordered if q.get("tier") == "decision"]
        self.assertEqual(len(decisions), 11)
        self.assertTrue(all(isinstance(q.get("impact"), dict) for q in decisions))

    def test_rendered_example_contains_impact_text(self) -> None:
        bundle = rm.load_bundle(VENMO)
        page = rm.render(bundle, None)
        boot = boot_payload(page)
        rendered = {
            q["id"]: q["impact"]
            for tab in boot["tabs"]
            for q in (tab["data"] or {}).get("questions", [])
            if "impact" in q
        }
        self.assertEqual(rendered["S2"], bundle.questions["S2"]["impact"])
        self.assertIn("Keeping both doors open", page)
        self.assertIn("Why this matters", page)


def concern_summary(**concerns: object) -> dict:
    summary = small_summary()
    summary["questions"] = [
        {**q, "concerns": concerns[q["id"]]} if q["id"] in concerns else q
        for q in summary["questions"]
    ]
    return summary


class ConcernsTest(unittest.TestCase):
    KNOWN = sorted(rm.registry_concerns())[:2]

    def errors(self, **concerns: object) -> list[str]:
        return rm.validate(bundle_of(small_meta(), summary=concern_summary(**concerns)))[0]

    def test_vendored_registry_is_loaded(self) -> None:
        concerns = rm.registry_concerns()
        self.assertGreaterEqual(len(concerns), 50)
        self.assertTrue(all(c["name"] and c["question"].endswith("?") for c in concerns.values()))

    def test_known_ids_are_valid_on_any_tier(self) -> None:
        self.assertEqual(self.errors(S1=self.KNOWN, S2=self.KNOWN[:1]), [])

    def test_unknown_id_is_an_error(self) -> None:
        self.assertTrue(
            any(
                "concerns names not-a-concern, which is not a concern in "
                "references/registry/index.md" in e
                for e in self.errors(S1=["not-a-concern"])
            )
        )

    def test_shape_errors(self) -> None:
        for bad in ("durable-state", [], [1], None):
            with self.subTest(bad=bad):
                self.assertTrue(
                    any("concerns must be a non-empty list" in e for e in self.errors(S1=bad))
                )
        self.assertTrue(
            any("lists" in e and "twice" in e for e in self.errors(S1=[self.KNOWN[0]] * 2))
        )

    def test_note_lists_untagged_decisions_and_is_not_a_warning(self) -> None:
        bundle = bundle_of(small_meta(), summary=concern_summary(S1=self.KNOWN))
        self.assertEqual(rm.validate(bundle)[1], [])
        self.assertEqual(
            rm.concern_notes(bundle),
            [
                "1 of 2 decisions name no registry concern: S2. "
                "Add concerns where one fits; leave it off where none does."
            ],
        )
        tagged = bundle_of(small_meta(), summary=concern_summary(S1=self.KNOWN, S2=self.KNOWN))
        self.assertEqual(rm.concern_notes(tagged), [])

    def test_check_reports_notes(self) -> None:
        with TemporaryDirectory() as d:
            root = write_map(Path(d) / "m", small_meta(), summary=concern_summary(S1=self.KNOWN))
            code, result = run_main("--data", str(root), "--check")
        self.assertEqual(code, 0)
        self.assertEqual(result["warnings"], [])
        self.assertIn("name no registry concern: S2", result["notes"][0])

    def test_status_next_carries_concern_names(self) -> None:
        bundle = bundle_of(small_meta(), summary=concern_summary(S1=self.KNOWN))
        by_id = {n["id"]: n for n in rm.status(bundle, None)["next"]}
        known = rm.registry_concerns()
        self.assertEqual(
            by_id["S1"]["concerns"], [{"id": cid, "name": known[cid]["name"]} for cid in self.KNOWN]
        )
        self.assertEqual(by_id["S2"]["concerns"], [])

    def test_page_embeds_only_the_concerns_the_map_uses(self) -> None:
        bundle = bundle_of(small_meta(), summary=concern_summary(S1=self.KNOWN[:1]))
        page = rm.render(bundle, None)
        cid = self.KNOWN[0]
        self.assertEqual(boot_payload(page)["concerns"], {cid: rm.registry_concerns()[cid]})
        self.assertIn("dm-why-concern", page)
        self.assertEqual(boot_payload(rm.render(small_bundle(), None))["concerns"], {})

    def test_example_tags_its_decisions_with_registry_concerns(self) -> None:
        bundle = rm.load_bundle(VENMO)
        tagged = {q["id"]: q["concerns"] for q in bundle.ordered if "concerns" in q}
        self.assertEqual(tagged["S2"], ["conserved-quantities"])
        self.assertEqual(tagged["B4"], ["external-finality"])
        self.assertEqual(len(tagged), 9)
        self.assertEqual(
            rm.concern_notes(bundle),
            [
                "2 of 11 decisions name no registry concern: S1, M1. Add concerns where one fits; "
                "leave it off where none does."
            ],
        )
        self.assertEqual(
            rm.status(bundle, None)["next"][0]["concerns"],
            [
                {
                    "id": "conserved-quantities",
                    "name": rm.registry_concerns()["conserved-quantities"]["name"],
                }
            ],
        )


if __name__ == "__main__":
    unittest.main()
