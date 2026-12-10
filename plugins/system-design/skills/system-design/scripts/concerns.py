#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# ///
"""Look up system design concerns in the registry vendored with this skill.

Reads ``references/registry/data.json``, generated from the design-blocks
registry. ``--signals`` ranks the concerns a prompt makes live with the
registry's own scoring; ``--concern`` gives positions, hedges, raises and
tensions for the concerns judged live; ``--raises`` lists what a concern, or one
of its positions, brings into play; ``--tension`` explains one conflict. Prints
text for reading, or JSON with ``--json``.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections import Counter
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
DATA = SKILL_DIR / "references" / "registry" / "data.json"
SIGNAL_LIMIT = 12
MATCHES_LISTED = 2


def strip_suffix(word: str, rules: tuple[tuple[str, str, int], ...]) -> str:
    return next(
        (
            word[: -len(suffix)] + replacement
            for suffix, replacement, keep in rules
            if word.endswith(suffix)
            and len(word) - len(suffix) >= keep
            and not word.endswith(("ss", "us", "is"))
        ),
        word,
    )


def stem(word: str) -> str:
    plural = (
        strip_suffix(word, (("ies", "y", 3), ("sses", "ss", 2), ("s", "", 3)))
        if word.endswith("s")
        else word
    )
    stripped = strip_suffix(plural, (("ing", "", 4), ("ed", "", 4)))
    return stripped[:-1] if len(stripped) > 4 and stripped.endswith("e") else stripped


def base(ref: str) -> str:
    return ref.split("#", 1)[0]


def bare(ref: str) -> str:
    return ref.split(":", 1)[1]


def ident(ref: str) -> str:
    return bare(base(ref))


def pick(item: dict, key: str) -> dict:
    return {key: item[key]} if key in item else {}


def concern_ids(tension: dict) -> set[str]:
    return {ident(ref) for ref in tension["between"] if ref.startswith("concern:")}


def summary(tid: str, tension: dict) -> dict:
    return {
        "id": tid,
        "name": tension["name"],
        "between": [bare(ref) for ref in tension["between"]],
    }


class NotFound(LookupError):
    pass


@dataclass(frozen=True)
class Registry:
    data: dict

    @cached_property
    def scoring(self) -> dict:
        return self.data["scoring"]

    @cached_property
    def stopwords(self) -> frozenset[str]:
        return frozenset(self.scoring["stopwords"]) | frozenset(self.scoring["domain_stopwords"])

    def tokens(self, text: str) -> set[str]:
        return {
            stem(word)
            for word in re.findall(r"[a-z0-9]+", text.lower())
            if len(word) > 1 and word not in self.stopwords
        }

    @cached_property
    def word_expansions(self) -> dict[str, str]:
        return {stem(key): value for key, value in self.scoring["expansions"] if " " not in key}

    @cached_property
    def phrase_expansions(self) -> dict[str, str]:
        return {key: value for key, value in self.scoring["expansions"] if " " in key}

    def query_weights(self, text: str) -> dict[str, float]:
        words = " ".join(re.findall(r"[a-z0-9]+", text.lower()))
        phrases = [p for p in self.phrase_expansions if re.search(rf"\b{p}\b", words)]
        rest = re.sub("|".join(rf"\b{p}\b" for p in phrases), " ", words) if phrases else words
        direct = self.tokens(rest) | {
            word for phrase in phrases for word in self.tokens(self.phrase_expansions[phrase])
        }
        expanded = {
            word for token in direct for word in self.tokens(self.word_expansions.get(token, ""))
        }
        return {
            **dict.fromkeys(expanded - direct, self.scoring["expansion_weight"]),
            **dict.fromkeys(direct, 1.0),
        }

    @cached_property
    def phrases(self) -> list[dict]:
        return [{**phrase, "own": self.tokens(phrase["text"])} for phrase in self.data["phrases"]]

    @cached_property
    def vocabulary(self) -> dict[str, set[str]]:
        return {
            ref: {
                word
                for phrase in self.phrases
                if phrase["concern"] == ref
                for word in phrase["own"]
            }
            for ref in {phrase["concern"] for phrase in self.phrases}
        }

    def direct_scores(self, wanted: dict[str, float]) -> dict[str, dict]:
        weights = self.scoring["field_weights"]
        total = len(self.vocabulary)
        df = Counter(word for words in self.vocabulary.values() for word in words & wanted.keys())
        weight = {
            word: wanted[word] * math.log((total + 1) / (count + 0.5))
            for word, count in df.items()
            if count == 1 or count < self.scoring["common_share"] * total
        }
        scored = [
            {
                **phrase,
                "words": words,
                "score": weights[phrase["source"]] * sum(weight[word] for word in sorted(words)),
            }
            for phrase in self.phrases
            if (words := phrase["own"] & weight.keys())
        ]
        by_concern = {
            ref: [match for match in scored if match["concern"] == ref]
            for ref in {match["concern"] for match in scored}
        }
        return {
            ref: {
                "score": sum(
                    weight[word]
                    * max(weights[match["source"]] for match in matches if word in match["words"])
                    for word in sorted({word for match in matches for word in match["words"]})
                ),
                "matches": sorted(matches, key=lambda item: -item["score"]),
                "tips": {match["tips"] for match in matches if "tips" in match},
            }
            for ref, matches in by_concern.items()
        }

    def raised_scores(self, direct: dict[str, dict]) -> dict[str, dict]:
        leaders = set(
            sorted(direct, key=lambda ref: (-direct[ref]["score"], ref))[
                : self.scoring["raising_leaders"]
            ]
        )
        concerns = self.data["concerns"]
        indegree = Counter(
            base(item["ref"]) for concern in concerns.values() for item in concern["raises"]
        )
        rarity = {
            ref: math.log((len(concerns) + 1) / (count + 0.5)) / math.log(len(concerns) + 1)
            for ref, count in indegree.items()
        }
        offers = [
            (
                base(item["ref"]),
                f"concern:{cid}",
                self.scoring["raise_decay"]
                * rarity[base(item["ref"])]
                * direct[f"concern:{cid}"]["score"]
                * (
                    1
                    if "under" not in item or item["under"] in direct[f"concern:{cid}"]["tips"]
                    else self.scoring["unmatched_position_decay"]
                ),
            )
            for cid, concern in concerns.items()
            if f"concern:{cid}" in leaders
            for item in concern["raises"]
            if ident(item["ref"]) in concerns
        ]
        by_target = {
            target: sorted((score for other, _, score in offers if other == target), reverse=True)
            for target in {target for target, _, _ in offers}
        }
        return {
            target: {
                "score": scores[0] + self.scoring["later_raise_share"] * sum(scores[1:]),
                "via": sorted({source for other, source, _ in offers if other == target}),
            }
            for target, scores in by_target.items()
        }

    def signals(self, text: str, limit: int | None = None) -> dict:
        direct = self.direct_scores(self.query_weights(text))
        raised = self.raised_scores(direct)
        shown = self.scoring["matches_shown"]
        ranked = [
            {
                "ref": ref,
                "name": self.data["concerns"][ident(ref)]["name"],
                "question": self.data["concerns"][ident(ref)]["question"],
                "score": round(
                    direct.get(ref, {"score": 0})["score"] + raised.get(ref, {"score": 0})["score"],
                    3,
                ),
                "matched": [
                    {key: match[key] for key in ("source", "text", "tips", "block") if key in match}
                    | {"words": sorted(match["words"])}
                    for match in direct.get(ref, {"matches": []})["matches"][:shown]
                ],
                **({"raised_by": raised[ref]["via"]} if ref in raised else {}),
            }
            for ref in direct.keys() | raised.keys()
        ]
        ordered = sorted(ranked, key=lambda item: (-item["score"], item["ref"]))
        return {"query": text, "concerns": ordered if limit is None else ordered[:limit]}

    def concern_data(self, cid: str) -> dict:
        found = self.data["concerns"].get(cid)
        if found is None:
            raise NotFound(f"no concern '{cid}'")
        return found

    def tensions_of(self, cids: set[str]) -> list[tuple[str, dict]]:
        return [
            (tid, tension)
            for tid, tension in sorted(self.data["tensions"].items())
            if cids & concern_ids(tension)
        ]

    def raised_by(self, cid: str) -> list[str]:
        return sorted(
            other
            for other, concern in self.data["concerns"].items()
            if any(ident(item["ref"]) == cid for item in concern["raises"])
        )

    def detail(self, cid: str) -> dict:
        concern = self.concern_data(cid)
        signals = concern["signals"]
        return {
            "id": cid,
            "name": concern["name"],
            "area": concern["area"],
            "question": concern["question"],
            "why": concern["why"],
            "asks": concern["asks"],
            "positions_are": concern["positions_are"],
            "positions": [
                {
                    "id": position["id"],
                    "label": position["label"],
                    "means": position["means"],
                    "costs": position["costs"],
                    "exit_cost": position["exit_cost"],
                    "blocks": [
                        self.data["blocks"].get(bare(ref), bare(ref)) for ref in position["blocks"]
                    ],
                    "tipped_by": [s["text"] for s in signals if s.get("tips") == position["id"]],
                }
                for position in concern["positions"]
            ],
            "other_signals": [s["text"] for s in signals if "tips" not in s],
            "shapes": concern["shapes"],
            "raises": [
                {"concern": bare(item["ref"]), "why": item["why"]} | pick(item, "under")
                for item in concern["raises"]
            ],
            "raised_by": self.raised_by(cid),
            "hedges": concern["hedges"],
            "tensions": [summary(tid, tension) for tid, tension in self.tensions_of({cid})],
        }

    def across(self, cids: list[str]) -> dict:
        chosen = set(cids)
        edges = [(cid, item) for cid in cids for item in self.concern_data(cid)["raises"]]
        return {
            "order": [
                {"first": cid, "then": ident(item["ref"])} | pick(item, "under")
                for cid, item in edges
                if ident(item["ref"]) in chosen
            ],
            "tensions": [
                summary(tid, tension)
                for tid, tension in self.tensions_of(chosen)
                if len(chosen & concern_ids(tension)) > 1
            ],
            "also_raised": [
                {
                    "concern": target,
                    "via": [
                        {"concern": cid} | pick(item, "under")
                        for cid, item in edges
                        if ident(item["ref"]) == target
                    ],
                }
                for target in sorted({ident(item["ref"]) for _, item in edges} - chosen)
            ],
        }

    def concerns(self, cids: list[str]) -> dict:
        details = [self.detail(cid) for cid in dict.fromkeys(cids)]
        return {
            "concerns": details,
            **({"across": self.across([d["id"] for d in details])} if len(details) > 1 else {}),
        }

    def raises(self, cid: str, under: str | None = None) -> dict:
        concern = self.concern_data(cid)
        positions = [position["id"] for position in concern["positions"]]
        if under is not None and under not in positions:
            raise NotFound(f"'{under}' is not a position of {cid}: {', '.join(positions)}")
        return {
            "concern": cid,
            **({"under": under} if under else {}),
            "raises": [
                {
                    "concern": bare(item["ref"]),
                    "name": self.concern_data(ident(item["ref"]))["name"],
                    "question": self.concern_data(ident(item["ref"]))["question"],
                    "why": item["why"],
                }
                | pick(item, "under")
                for item in concern["raises"]
                if under is None or item.get("under") in (None, under)
            ],
        }

    def tension(self, tid: str) -> dict:
        found = self.data["tensions"].get(tid)
        if found is None:
            raise NotFound(f"no tension '{tid}'")
        return {
            "id": tid,
            "name": found["name"],
            "between": [bare(ref) for ref in found["between"]],
            "why": found["why"],
            "tips": [
                {"signal": tip["signal"], "toward": bare(tip["toward"])} for tip in found["tips"]
            ],
            "resolved_by": [
                {"by": self.label(item["ref"]), "how": item["how"]} for item in found["resolved_by"]
            ],
        }

    def label(self, ref: str) -> str:
        return (
            self.data["blocks"].get(bare(ref), bare(ref)) if ref.startswith("block:") else bare(ref)
        )


def load(path: Path = DATA) -> Registry:
    return Registry(json.loads(path.read_text(encoding="utf-8")))


def condition(item: dict) -> str:
    return f" if {item['under']}" if "under" in item else ""


def signals_text(result: dict) -> list[str]:
    return [
        f'Concerns for "{result["query"]}", highest score first:',
        *(
            line
            for item in result["concerns"]
            for line in [
                f"{item['score']:7.2f}  {bare(item['ref'])}: {item['question']}",
                *(
                    f"         {match['source']}: {match['text']}"
                    + (f" -> {match['tips']}" if "tips" in match else "")
                    for match in item["matched"][:MATCHES_LISTED]
                ),
                *(
                    [f"         raised by {', '.join(map(bare, item['raised_by']))}"]
                    if "raised_by" in item
                    else []
                ),
            ]
        ),
    ]


def hedge_fit(hedge: dict) -> str:
    return f"{'/'.join(hedge['between'])} {hedge['fit']}"


def raised_via(via: dict) -> str:
    return via["concern"] + condition(via)


def tension_list(tensions: list[dict]) -> str:
    return "; ".join(f"{t['id']} ({' vs '.join(t['between'])})" for t in tensions)


def detail_text(item: dict) -> list[str]:
    return [
        f"## {item['id']}: {item['name']} ({item['area']})",
        f"Q: {item['question']}",
        f"Why: {item['why']}",
        f"Asks: {' | '.join(item['asks'])}",
        f"Positions ({item['positions_are']}; exit cost in brackets):",
        *(
            line
            for p in item["positions"]
            for line in [
                f"- {p['id']}: {p['label']} [{p['exit_cost']}]. {p['means']} Costs: {p['costs']}"
                + (f" Blocks: {', '.join(p['blocks'])}." if p["blocks"] else ""),
                *([f"  Tipped by: {'; '.join(p['tipped_by'])}"] if p["tipped_by"] else []),
            ]
        ),
        *([f"Other signals: {'; '.join(item['other_signals'])}"] if item["other_signals"] else []),
        "Shapes:",
        *(f"- {shape['area']}: {shape['how']}" for shape in item["shapes"]),
        *(["Raises:"] if item["raises"] else []),
        *(f"- {r['concern']}{condition(r)}: {r['why']}" for r in item["raises"]),
        *(["Hedges:"] if item["hedges"] else []),
        *(
            f"- {' / '.join(h['between'])}: {h['fit']}."
            + (f" Seam: {h['seam']}" if "seam" in h else "")
            + f" Cost: {h['cost']}"
            for h in item["hedges"]
        ),
        *([f"Tensions: {tension_list(item['tensions'])}"] if item["tensions"] else []),
        "",
    ]


def brief_text(item: dict) -> list[str]:
    return [
        f"## {item['id']} ({item['area']}): {item['question']}",
        f"Positions ({item['positions_are']}): "
        + "; ".join(f"{p['id']} {p['label']} [{p['exit_cost']}]" for p in item["positions"]),
        *(
            [f"Raises: {'; '.join(r['concern'] + condition(r) for r in item['raises'])}"]
            if item["raises"]
            else []
        ),
        *([f"Hedges: {'; '.join(hedge_fit(h) for h in item['hedges'])}"] if item["hedges"] else []),
        *(
            [f"Tensions: {', '.join(t['id'] for t in item['tensions'])}"]
            if item["tensions"]
            else []
        ),
        "",
    ]


def across_text(across: dict) -> list[str]:
    return [
        "## Across these concerns",
        *(
            [
                "Raises within the set (ask the first before the second): "
                + "; ".join(f"{o['first']} -> {o['then']}{condition(o)}" for o in across["order"])
            ]
            if across["order"]
            else []
        ),
        *(
            [f"Tensions within the set: {tension_list(across['tensions'])}"]
            if across["tensions"]
            else []
        ),
        *(
            [
                "Raised but not in the set: "
                + "; ".join(
                    f"{a['concern']} (by {', '.join(map(raised_via, a['via']))})"
                    for a in across["also_raised"]
                )
            ]
            if across["also_raised"]
            else []
        ),
    ]


def concerns_text(result: dict, brief: bool = False) -> list[str]:
    render = brief_text if brief else detail_text
    return [
        *(line for item in result["concerns"] for line in render(item)),
        *(across_text(result["across"]) if "across" in result else []),
    ]


def raises_text(result: dict) -> list[str]:
    scope = f" under {result['under']}" if "under" in result else ""
    return [
        f"{result['concern']}{scope} raises:"
        if result["raises"]
        else f"{result['concern']}{scope} raises nothing.",
        *(
            f"- {r['concern']}{condition(r)}: {r['why']} Q: {r['question']}"
            for r in result["raises"]
        ),
    ]


def tension_text(result: dict) -> list[str]:
    return [
        f"## {result['id']}: {result['name']}",
        f"Between: {' vs '.join(result['between'])}",
        f"Why: {result['why']}",
        "Tips:",
        *(f"- {tip['signal']} -> {tip['toward']}" for tip in result["tips"]),
        *(["Softened by:"] if result["resolved_by"] else []),
        *(f"- {item['by']}: {item['how']}" for item in result["resolved_by"]),
    ]


def emit(text: str) -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.stdout.write(text)


def run(registry: Registry, args: argparse.Namespace) -> tuple[dict, list[str]]:
    if args.signals is not None:
        ranked = registry.signals(args.signals, args.limit)
        return ranked, signals_text(ranked)
    if args.concern:
        found = registry.concerns(args.concern)
        return found, concerns_text(found, args.brief)
    if args.raises:
        raised = registry.raises(args.raises, args.under)
        return raised, raises_text(raised)
    tensions = [registry.tension(tid) for tid in args.tension]
    return {"tensions": tensions}, [line for t in tensions for line in [*tension_text(t), ""]]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--signals", metavar="TEXT", help="rank the concerns TEXT makes live")
    action.add_argument(
        "--concern", metavar="ID", nargs="+", help="detail for one or more concerns"
    )
    action.add_argument("--raises", metavar="ID", help="concerns that ID brings into play")
    action.add_argument("--tension", metavar="ID", nargs="+", help="one or more tensions in full")
    parser.add_argument(
        "--brief", action="store_true", help="with --concern: positions, raises, hedge fits only"
    )
    parser.add_argument(
        "--under", metavar="POSITION", help="with --raises: only what this position raises"
    )
    parser.add_argument(
        "--limit", type=int, default=SIGNAL_LIMIT, help="with --signals: how many to list"
    )
    parser.add_argument("--json", action="store_true", help="print JSON instead of text")
    parser.add_argument("--data", type=Path, default=DATA, help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    if args.under and not args.raises:
        parser.error("--under only applies to --raises")
    if args.brief and not args.concern:
        parser.error("--brief only applies to --concern")
    try:
        result, lines = run(load(args.data), args)
    except NotFound as exc:
        sys.stderr.write(f"{exc}\n")
        return 2
    text = (
        json.dumps(result, indent=2, ensure_ascii=False)
        if args.json
        else "\n".join(lines).rstrip("\n")
    )
    emit(f"{text}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
