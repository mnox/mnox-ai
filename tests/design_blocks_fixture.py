"""A tiny design-blocks lookup bundle, and loaders for the scripts that read it."""

from __future__ import annotations

import copy
import importlib.util
import io
import json
import sys
from collections.abc import Callable
from contextlib import redirect_stdout
from pathlib import Path
from types import ModuleType

from tests._loader import PLUGINS, REPO_ROOT

SKILL_DIR = PLUGINS / "system-design" / "skills" / "system-design"


def load_module(name: str, path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise ImportError(f"could not build import spec for {path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def concerns_helper() -> ModuleType:
    return load_module("_mnoxai_concerns_helper", SKILL_DIR / "scripts" / "concerns.py")


def sync_script() -> ModuleType:
    return load_module(
        "_mnoxai_sync_design_blocks", REPO_ROOT / "scripts" / "sync_design_blocks.py"
    )


CONCERNS = {
    "durable": {
        "id": "durable",
        "name": "Durable progress",
        "area": "state",
        "question": "Does work need to survive a restart?",
        "why": "Progress kept in memory is lost on restart.",
        "signals": [
            {"text": "A step waits on a person for days", "tips": "kept"},
            {"text": "Every request finishes in seconds", "tips": "dropped"},
            {"text": "Nightly batch walks millions of rows"},
        ],
        "asks": ["Does any step wait on a person?", "What happens to work in progress on restart?"],
        "positions_are": "alternatives",
        "positions": [
            {
                "id": "kept",
                "label": "Kept",
                "means": "Progress is written to a table.",
                "blocks": ["block:progress-table"],
                "costs": "A table to run.",
                "exit_cost": "high",
            },
            {
                "id": "dropped",
                "label": "Dropped",
                "means": "Nothing is stored.",
                "blocks": [],
                "costs": "Retries restart from scratch.",
                "exit_cost": "low",
            },
        ],
        "shapes": [{"area": "data model", "how": "Adds a progress table."}],
        "raises": [{"ref": "concern:ledger", "under": "kept", "why": "Kept progress moves money."}],
        "hedges": [
            {
                "between": ["kept", "dropped"],
                "fit": "partly",
                "seam": "A status column.",
                "cost": "A column.",
            }
        ],
        "examples": [{"system": "Loan application", "where": "Waits days for documents."}],
    },
    "ledger": {
        "id": "ledger",
        "name": "Ledger",
        "area": "consistency",
        "question": "Must balances never go negative?",
        "why": "Overspending cannot be undone.",
        "signals": [
            {"text": "Users hold a balance they spend", "tips": "posted"},
            {"text": "Balances move between accounts"},
        ],
        "asks": ["Do users hold a balance?", "Can a balance go negative?"],
        "positions_are": "alternatives",
        "positions": [
            {
                "id": "posted",
                "label": "Postings",
                "means": "Every movement is a posting.",
                "blocks": [],
                "costs": "A ledger to run.",
                "exit_cost": "high",
            },
            {
                "id": "column",
                "label": "Balance column",
                "means": "One guarded update.",
                "blocks": [],
                "costs": "No history.",
                "exit_cost": "moderate",
            },
        ],
        "shapes": [{"area": "consistency", "how": "One guarded write path."}],
        "raises": [{"ref": "concern:durable", "why": "Transfers wait on banks."}],
        "hedges": [
            {
                "between": ["posted", "column"],
                "fit": "no",
                "cost": "Backfilling postings is guesswork.",
            }
        ],
        "examples": [{"system": "Wallet", "where": "Holds balances."}],
    },
    "search": {
        "id": "search",
        "name": "Search",
        "area": "interfaces",
        "question": "Do users find things by free text?",
        "why": "A search index is a second store.",
        "signals": [
            {"text": "Users type words into a search box", "tips": "index"},
            {"text": "Lookups are by exact key", "tips": "keys"},
        ],
        "asks": ["Do users search by words?", "How fresh must results be?"],
        "positions_are": "alternatives",
        "positions": [
            {
                "id": "keys",
                "label": "Exact keys",
                "means": "Lookups by key.",
                "blocks": [],
                "costs": "No free text.",
                "exit_cost": "low",
            },
            {
                "id": "index",
                "label": "Search index",
                "means": "A separate index.",
                "blocks": [],
                "costs": "Lag behind writes.",
                "exit_cost": "moderate",
            },
        ],
        "shapes": [{"area": "interfaces", "how": "A search endpoint."}],
        "raises": [],
        "hedges": [
            {
                "between": ["keys", "index"],
                "fit": "yes",
                "seam": "One query function.",
                "cost": "Little.",
            }
        ],
        "examples": [{"system": "Shop", "where": "Product search."}],
    },
}

TENSIONS = {
    "keep-vs-erase": {
        "id": "keep-vs-erase",
        "name": "Keeping progress vs moving money",
        "between": ["concern:durable#kept", "concern:ledger"],
        "why": "Kept progress repeats postings after a crash.",
        "tips": [
            {"signal": "Long waits", "toward": "concern:durable#kept"},
            {"signal": "Money moves", "toward": "concern:ledger"},
        ],
        "resolved_by": [
            {"ref": "block:progress-table", "how": "Each step records its posting key."}
        ],
        "examples": [{"system": "Payouts", "where": "Waits on banks."}],
    }
}

SCORING = {
    "stopwords": sorted(
        {"a", "and", "for", "in", "of", "on", "the", "they", "to", "by", "is", "are"}
    ),
    "domain_stopwords": ["user", "users"],
    "expansions": [["pay", "balance spend"], ["peer to peer", "payment transfer"]],
    "field_weights": {
        "id": 1.5,
        "name": 1.5,
        "signal": 1.0,
        "example": 1.0,
        "label": 0.8,
        "block": 0.7,
        "question": 0.6,
        "ask": 0.5,
        "means": 0.3,
    },
    "matches_shown": 5,
    "expansion_weight": 0.6,
    "common_share": 0.4,
    "raise_decay": 0.35,
    "raising_leaders": 10,
    "unmatched_position_decay": 0.5,
    "later_raise_share": 0.5,
}


def phrases(concerns: dict) -> list[dict]:
    return [
        *(
            {"concern": f"concern:{cid}", "source": "signal", "text": s["text"]}
            | ({"tips": s["tips"]} if "tips" in s else {})
            for cid, c in concerns.items()
            for s in c["signals"]
        ),
        *(
            {"concern": f"concern:{cid}", "source": "question", "text": c["question"]}
            for cid, c in concerns.items()
        ),
        *(
            {"concern": f"concern:{cid}", "source": "name", "text": c["name"]}
            for cid, c in concerns.items()
        ),
    ]


def lookup(**changes: object) -> dict:
    concerns = copy.deepcopy(CONCERNS)
    return {
        "counts": {"concerns": len(concerns), "blocks": 1, "tensions": len(TENSIONS)},
        "concerns": concerns,
        "tensions": copy.deepcopy(TENSIONS),
        "blocks": {"progress-table": "Progress table"},
        "phrases": phrases(concerns),
        "scoring": copy.deepcopy(SCORING),
        "probes": [],
        **changes,
    }


def write_checkout(root: Path, bundle: dict) -> Path:
    dist = root / "dist"
    dist.mkdir(parents=True, exist_ok=True)
    (dist / "lookup.json").write_text(json.dumps(bundle, indent=2), encoding="utf-8")
    return root


def run(main: Callable[[list[str]], int], argv: list[str]) -> tuple[int, str]:
    out = io.StringIO()
    with redirect_stdout(out):
        code = main(argv)
    return code, out.getvalue()
