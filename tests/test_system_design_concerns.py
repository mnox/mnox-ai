"""Tests for plugins/system-design/skills/system-design/scripts/concerns.py."""

from __future__ import annotations

import io
import json
import re
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from tempfile import TemporaryDirectory

from tests.design_blocks_fixture import concerns_helper, lookup, run

helper = concerns_helper()


def fixture() -> object:
    return helper.Registry(lookup())


def main_on_fixture(*argv: str) -> tuple[int, str]:
    with TemporaryDirectory() as d:
        path = Path(d) / "data.json"
        path.write_text(json.dumps(lookup()), encoding="utf-8")
        with redirect_stderr(io.StringIO()):
            return run(helper.main, [*argv, "--data", str(path)])


class SignalsTest(unittest.TestCase):
    def test_signal_match_ranks_its_concern_with_the_tip(self) -> None:
        top = fixture().signals("approval that waits days on a person")["concerns"][0]
        self.assertEqual(top["ref"], "concern:durable")
        self.assertEqual(top["matched"][0]["source"], "signal")
        self.assertEqual(top["matched"][0]["tips"], "kept")

    def test_raises_reach_concerns_the_prompt_never_names(self) -> None:
        ranked = fixture().signals("approval that waits days on a person")["concerns"]
        raised = next(item for item in ranked if item["ref"] == "concern:ledger")
        self.assertEqual(raised["raised_by"], ["concern:durable"])
        self.assertEqual(raised["matched"], [])
        self.assertLess(raised["score"], ranked[0]["score"])

    def test_expansions_add_registry_words_at_reduced_weight(self) -> None:
        weights = fixture().query_weights("pay a friend")
        self.assertEqual(weights["pay"], 1.0)
        self.assertEqual(weights[helper.stem("balance")], 0.6)
        self.assertEqual(fixture().signals("pay")["concerns"][0]["ref"], "concern:ledger")

    def test_phrase_expansions_replace_the_phrase(self) -> None:
        weights = fixture().query_weights("peer to peer")
        self.assertEqual(set(weights), {"payment", "transfer"})

    def test_limit_and_no_match(self) -> None:
        self.assertEqual(len(fixture().signals("balance search person", 1)["concerns"]), 1)
        self.assertEqual(fixture().signals("zebra")["concerns"], [])

    def test_vendored_helper_ranks_the_registry_probes_exactly(self) -> None:
        registry = helper.load()
        probes = registry.data["probes"]
        self.assertGreaterEqual(len(probes), 3)
        for probe in probes:
            with self.subTest(query=probe["query"]):
                ranked = registry.signals(probe["query"], len(probe["concerns"]))["concerns"]
                self.assertEqual(
                    [{"ref": item["ref"], "score": item["score"]} for item in ranked],
                    probe["concerns"],
                )


class DetailTest(unittest.TestCase):
    def test_detail_groups_signals_under_positions(self) -> None:
        detail = fixture().detail("durable")
        kept, dropped = detail["positions"]
        self.assertEqual(kept["tipped_by"], ["A step waits on a person for days"])
        self.assertEqual(kept["blocks"], ["Progress table"])
        self.assertEqual(dropped["tipped_by"], ["Every request finishes in seconds"])
        self.assertEqual(detail["other_signals"], ["Nightly batch walks millions of rows"])

    def test_detail_raises_hedges_and_tensions(self) -> None:
        detail = fixture().detail("durable")
        self.assertEqual(
            detail["raises"],
            [{"concern": "ledger", "why": "Kept progress moves money.", "under": "kept"}],
        )
        self.assertEqual(detail["raised_by"], ["ledger"])
        self.assertEqual(detail["hedges"][0]["seam"], "A status column.")
        self.assertEqual(
            detail["tensions"],
            [
                {
                    "id": "keep-vs-erase",
                    "name": "Keeping progress vs moving money",
                    "between": ["durable#kept", "ledger"],
                }
            ],
        )

    def test_across_orders_tensions_and_what_is_raised_outside(self) -> None:
        within = fixture().concerns(["durable", "ledger"])["across"]
        self.assertEqual(
            within["order"],
            [
                {"first": "durable", "then": "ledger", "under": "kept"},
                {"first": "ledger", "then": "durable"},
            ],
        )
        self.assertEqual([t["id"] for t in within["tensions"]], ["keep-vs-erase"])
        self.assertEqual(within["also_raised"], [])
        outside = fixture().concerns(["durable", "search"])["across"]
        self.assertEqual(outside["order"], [])
        self.assertEqual(outside["tensions"], [])
        self.assertEqual(
            outside["also_raised"],
            [{"concern": "ledger", "via": [{"concern": "durable", "under": "kept"}]}],
        )

    def test_one_concern_has_no_across_and_repeats_collapse(self) -> None:
        self.assertNotIn("across", fixture().concerns(["durable", "durable"]))

    def test_raises_under_a_position(self) -> None:
        registry = fixture()
        self.assertEqual([r["concern"] for r in registry.raises("durable")["raises"]], ["ledger"])
        self.assertEqual(
            [r["concern"] for r in registry.raises("durable", "kept")["raises"]], ["ledger"]
        )
        self.assertEqual(registry.raises("durable", "dropped")["raises"], [])
        self.assertEqual(
            registry.raises("ledger", "column")["raises"][0]["question"],
            "Does work need to survive a restart?",
        )
        with self.assertRaises(helper.NotFound):
            registry.raises("durable", "sometimes")

    def test_tension_names_its_softeners(self) -> None:
        tension = fixture().tension("keep-vs-erase")
        self.assertEqual(tension["between"], ["durable#kept", "ledger"])
        self.assertEqual(tension["tips"][1], {"signal": "Money moves", "toward": "ledger"})
        self.assertEqual(
            tension["resolved_by"],
            [{"by": "Progress table", "how": "Each step records its posting key."}],
        )

    def test_unknown_ids(self) -> None:
        with self.assertRaises(helper.NotFound):
            fixture().detail("nope")
        with self.assertRaises(helper.NotFound):
            fixture().tension("nope")


class MainTest(unittest.TestCase):
    def test_concern_text(self) -> None:
        code, out = main_on_fixture("--concern", "durable", "ledger")
        self.assertEqual(code, 0)
        self.assertIn("## durable: Durable progress (state)", out)
        self.assertIn(
            "- kept: Kept [high]. Progress is written to a table. Costs: A table to run."
            " Blocks: Progress table.",
            out,
        )
        self.assertIn("  Tipped by: A step waits on a person for days", out)
        self.assertIn("- kept / dropped: partly. Seam: A status column. Cost: A column.", out)
        self.assertIn("- posted / column: no. Cost: Backfilling postings is guesswork.", out)
        self.assertIn(
            "Raises within the set (ask the first before the second): durable -> ledger if kept",
            out,
        )
        self.assertIn("Tensions within the set: keep-vs-erase (durable#kept vs ledger)", out)

    def test_brief_text(self) -> None:
        code, out = main_on_fixture("--concern", "durable", "--brief")
        self.assertEqual(code, 0)
        self.assertEqual(
            out.splitlines()[:5],
            [
                "## durable (state): Does work need to survive a restart?",
                "Positions (alternatives): kept Kept [high]; dropped Dropped [low]",
                "Raises: ledger if kept",
                "Hedges: kept/dropped partly",
                "Tensions: keep-vs-erase",
            ],
        )

    def test_signals_raises_and_tension_text(self) -> None:
        _, ranked = main_on_fixture("--signals", "waits days on a person")
        self.assertRegex(
            ranked,
            re.compile(r"^\s+\d+\.\d\d  durable: Does work need to survive a restart\?$", re.M),
        )
        self.assertIn("         signal: A step waits on a person for days -> kept", ranked)
        self.assertIn("         raised by durable", ranked)
        _, raised = main_on_fixture("--raises", "durable", "--under", "dropped")
        self.assertEqual(raised.strip(), "durable under dropped raises nothing.")
        _, tension = main_on_fixture("--tension", "keep-vs-erase")
        self.assertIn("- Progress table: Each step records its posting key.", tension)

    def test_json_output(self) -> None:
        code, out = main_on_fixture("--raises", "durable", "--json")
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(out)["raises"][0]["concern"], "ledger")

    def test_unknown_id_exits_2(self) -> None:
        self.assertEqual(main_on_fixture("--concern", "nope")[0], 2)

    def test_flags_that_need_their_action(self) -> None:
        with self.assertRaises(SystemExit):
            main_on_fixture("--concern", "durable", "--under", "kept")
        with self.assertRaises(SystemExit):
            main_on_fixture("--raises", "durable", "--brief")


if __name__ == "__main__":
    unittest.main()
