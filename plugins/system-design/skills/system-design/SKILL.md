---
name: system-design
description: Turns a one-line system or component ("build me Venmo") into a short, ordered sequence of decisions the user makes, most impactful first, where each answer settles or rules out the questions below it. Builds an interactive six-tab workbook (Summary, Backend, Data model, Users & stories, Operations, Agents) with a guided flow: one decision at a time within a budget, everything else a stated assumption the user can override, detail tabs built in rounds as answers land. Falls back to a text design map; gives the full clarification set on request. Ends with a design review (risky assumptions, tensions, hard-to-reverse choices, what to validate first) and a decisions summary. Use for "/system-design", "design the architecture for X", "what are the big decisions in X", "help me think through the design of X", or "design workbook". Lands the decisions and the shape of the design; does not write the implementation. The decisions summary can feed an ADR or design doc but is not one.
---

# System Design

## Overview

Given as little as one sentence, find the few decisions that shape the design,
put them in the order that removes the most uncertainty soonest, and write
everything else down as an assumption. Then help the user make those decisions
one at a time, applying each answer before asking the next. The skill
scaffolds and tracks the design. The user makes the decisions.

Four rules shape everything below:

1. **Ask little.** A question is asked only if its plausible answers lead to
   different designs. Everything else is a written assumption the user can
   override, or is not written at all.
2. **Most impactful first.** Ask the decision whose answer settles, rules out
   or unlocks the most of what is below it. Hard-to-reverse choices come before
   anything that depends on them.
3. **Build in rounds.** Draw only what the answers so far make concrete. The
   detail of the design follows the decisions; it is not written ahead of them.
4. **The user decides.** The skill names options, what tips the choice and
   what each choice changes. The user makes and records every decision. Asked
   which way to go, the skill says which way the known facts lean, why, and
   what would flip it, and leaves the choice with the user.

The user and their stakeholders are the source of requirements and numbers.
When the user does not know a fact, write it as an assumption with a stated
default, mark it as one to confirm, and keep those listed so they can be taken
to whoever owns the answer. Never make up a number and present it as a
requirement. Deriving figures from stated facts is fine.

## Choosing what to produce

| Output | What it is | Use when |
|---|---|---|
| **Workbook** | A self-contained HTML page built from a directory of JSON files. Its front door is a guided flow that asks one decision at a time; six tabs hold the design those decisions produce | The default, whenever the host has a filesystem and `python3` |
| **Map** | A text design map in chat: up to four questions, ranked forks, element verdicts, work order | No filesystem, or the user asks for a quick or text-only pass |
| **Clarify** | The exhaustive requirements question set, by category | Only when the user explicitly asks for every question, for example to take to a stakeholder |

A Map can grow into a Workbook. Offer the workbook once at the end of a Map
when the host can build one. Do not build one unasked after a Map.

## Quick Reference

| The user says | Do | Read first |
|---|---|---|
| "/system-design X", "design the architecture for X", "what are the big decisions in X", "help me think through the design of X", "design workbook" | Workbook | `references/concerns.md`, `references/registry/index.md`, `references/questions.md` (Decisions and assumptions), `references/map-format.md`, then `references/tabs/<key>.md` per tab as it is built |
| "quick pass", "just in text", or no filesystem | Map | `references/concerns.md`, `references/registry/index.md`, `references/questions.md`, `references/forks.md`, `references/elements.md` |
| "I answered", "check my answers", "what next", after any workbook round | Iterate | `references/iterate.md` |
| "which should I pick?", "what would you do?" | Say the lean | `references/forks.md` (Leans) |
| "give me every question", "the full list", "everything to ask the stakeholder" | Clarify | `references/questions.md` (Full clarification) |
| "review the design", pastes a design, or the decisions are landed | Review | `references/review.md` |

## Workflow: Map

### Step 1: Read the prompt and classify it

From the user's sentence alone, infer and write down:

- **Shape**: product (user-facing flows), infrastructure component (rate
  limiter, cache, queue), data pipeline, or internal platform.
- **Customer model**: consumer, B2B multi-tenant, or internal. B2B pulls in the
  whole control-plane area of `references/elements.md`.
- **The distinctive part**: the one thing that makes this problem this problem
  (fan-out for a feed, contention for ticketing, ordering for chat). Name it.
  It is nearly always the first deep dive.

Do not ask the user to confirm the classification. State it so they can
correct it.

Then run the registry pass in `references/concerns.md`: read
`references/registry/index.md`, mark each live concern with the fact that made
it live, and read the live ones through `scripts/concerns.py`. The questions,
forks and defaults below start from these concerns; the registry informs them,
your judgement and the tests below decide them.

### Step 2: Choose the questions

Load `references/questions.md`. Walk the ranked categories and keep a question
only if it passes the **flip test**: write the two most plausible answers; if
both lead to the same diagram, assume it.

Keep **at most four**. For each, record what the answer flips and the default
that will be assumed if the user does not answer. Ask them in one round, using
the host's structured way of asking the user when it has one, otherwise as a
short numbered list. Always offer "use your defaults". Do not re-ask what the
prompt already answers. If the user says to just go, proceed on defaults.

Never ask for derived numbers (requests per second, storage per year). Ask for
the high-level fact (daily users, items per user) and derive.

### Step 3: Rank the forks

Start from the live concerns that are candidates for decisions, then load
`references/forks.md` for the forks the registry lacks. A fork is **live** when
its tipping signals do not settle it, or settle it in a way the user should
confirm. Score each live fork on reversibility, blast radius and
uncertainty, and present the top **three to five**, ordered so a fork never
appears above one it depends on (the concerns' `raises` show most of this) and,
among the rest, the one whose answer constrains the most comes first. Name the
concern behind each fork. Give each a "keeping both doors open" line: the
registry's hedge between the two likely options with its seam made specific to
this system, or why no design serves both. Say which forks' likely answers sit
on two sides of a registry tension.
Everything else goes in a short "reversible defaults" list: one line each, with
the default and why it can wait. Add any fork the catalogue lacks but this
problem has; the distinctive part usually contains one.

### Step 4: Inventory the elements

Load `references/elements.md`. Give **every area** a verdict: `core` (the
design fails without it), `likely` (needed before this runs in production, but
the first version of the design can be drawn without it) or `skip` (with the
reason in a few words). Skipped areas stay in the map. Within `core` and
`likely` areas, list the elements and attach one open question about each. Do not describe how to build
them. State which async triggers and scale triggers from `references/forks.md`
fired, and on what signal.

### Step 5: Write the map

Fill `templates/design-map.md` in this order: frame, questions, assumptions
ledger, ranked forks, element inventory, reversible defaults, work order,
deep-dive candidates, before review. Decisions come before components.
Show the map in the conversation. Offer once to also save it as a worksheet
file; if the user accepts, save it as `design-map.md` in a run folder (Workbook,
Step 1), created with `render_map.py --new <name>` or by hand at the same path,
and never write outside that folder. End with the next move: resolve fork 1,
then work down.

## Workflow: Clarify

The exception, not the default. Use it only when the user explicitly asks for
the complete set of questions, for example to take to a stakeholder. The four-question limit does not apply,
and nothing is asked interactively.

1. Classify the prompt as in Map, Step 1.
2. Follow **Full clarification** in `references/questions.md`: categories most
   consequential first, an ID and a "decides" line on every question.
3. State the personas as a hypothesis to confirm, internal staff included.
4. End with the five to ask first.

If the user then wants a workbook, do not carry the set over as open
questions. Run it through the decision test in `references/questions.md`:
the few that pass become decisions (the five to ask first usually lead them),
most of the rest become assumptions with stated defaults, and the ones whose
answer would change nothing are dropped.

## Workflow: Workbook

Needs a filesystem and `python3`. Serving needs a process that can keep running
and a browser on the same machine. Without a filesystem, say so and give the
Map in text.

The data contract, every field, and the render, serve and status commands are
in `references/map-format.md`. Each tab's schema is in
`references/tabs/<key>.md`. `<skill dir>` below is the directory that holds this
`SKILL.md`.

### Step 1: Decide where and the budget

**Where.** Each run is one folder, `system-design/<YYYY-MM-DD>-<slug>/` under
the working directory: the local date the run started and a two-to-three-word
kebab-case name for the subject, for example
`system-design/2026-12-10-interview-notes-pipeline/`. Create it with:

```bash
python3 <skill dir>/scripts/render_map.py --new "<two or three words>"
```

It prints `{"ok": true, "dir": ..., "slug": ..., "created": ...}`; `dir` is the
map directory. Do not ask where. If the user named a location, pass it as
`--root <dir>`, or use their path as the map directory if they named the folder
itself. Tell the user the path. Never write inside the skill's own directory,
and never write outside the map directory.

`"created": false` means a folder for that slug already exists (from any
date), and `--new` returned it instead of making a second one. That, or a
`map.json` already in the folder, is an existing workbook: go to Iterate.

The map `id` in `map.json` is the slug, without the date, and never changes.

**The folder is the shareable unit.** It holds `index.html`, the page to open
with no server and no python; the JSON files the design lives in; and
`answers.json`, the decisions made. Sharing the workbook is sending the folder
(zipped, attached, committed).

**The budget follows the scope.** Write it into `map.json` as
`decision_budget`. A single component or a narrow change takes about 5 to 8
decisions, and the Summary plus the one or two tabs that hold its hard part
(often Backend or Data model). A full system takes up to 12, the default
budget, and every tab that applies (drop `stories` with no user interface,
`agents` with no plausible agent job). When unsure, take the smaller size and
say so; the budget can grow later, and an oversized workbook is the failure
this skill exists to avoid.

**The example.** `templates/examples/venmo/` is a complete workbook. Read
`map.json` whole and only enough of a tab file to see the shape you are about
to write. Do not load the whole directory or copy Venmo's content into another
domain.

### Step 2: Design the decision sequence, before any tab

This is the core of the workbook. Follow **Decisions and assumptions** in
`references/questions.md`. In short:

1. **Brainstorm.** Classify the prompt and run the registry pass (Map, Step
   1). List every candidate: the live concerns first, then the forks and
   clarifying questions the categories, the fork catalogue and the distinctive
   part add. Expect fifteen to thirty.
2. **Test each one.** A candidate becomes a **decision** only if both hold:
   its options lead to structurally different designs, **and** it is hard to
   reverse or wide in blast radius. Otherwise it is an **assumption** with a
   stated default, or it is not a question at all.
3. **Delete, do not demote, what changes nothing.** A question nobody's answer
   would change (baseline hygiene, an obvious default, a detail no element
   depends on) is deleted. The assumptions ledger is for real defaults a user
   might want to override, not a place to park noise.
4. **Cut to the budget.** Merge decisions that are one choice in two phrasings,
   demote the ones whose blast radius is narrow, and stop at the budget.
5. **Order.** Put first the decision whose answer settles, rules out or unlocks
   the most below it. Never put a decision above one it depends on. Record the
   opening order in `map.json` `first`.
6. **Write the structure.** `depends` on every question that only makes sense
   after another is answered (with `is` when only some answers keep it in
   play), and `settles` on every option whose choice fixes a downstream answer.
   A concern's `raises` under one position is usually a `depends` with `is`.
7. **Write each decision's `impact`.** What the answer drives at the
   architecture level (execution model, data model, state, consistency), why
   it is asked at this point, and the hedge test: can one design serve both
   answers, through what seam, at what cost. Start from the concern's shapes
   and hedge and make them specific. It states stakes, never a pick. Tag the
   decision with its `concerns`. See Writing the impact summary in
   `references/questions.md` and the mapping in `references/concerns.md`.

Write the result in chat as a short numbered list (decision, the concern behind
it, its `why`, the hedge fit, what it unlocks or settles) before writing files,
so the user can object to the sequence itself. Add one line per registry
tension that two likely answers walk into.

### Step 3: Round one: `map.json`, the decisions, the Summary

Write `map.json` (`id`, which never changes once answers exist; `title`,
`prompt`, `tabs`, `categories`, `first`, `decision_budget`) and `summary.json`
with every decision and assumption from Step 2 and the boxes they land on.
Follow `references/tabs/summary.md` for boxes and layout. List in `tabs` every
tab you intend to build; a listed tab with no file shows "Not mapped yet" and
passes validation.

Do not write the other tabs yet. Their content depends on the first answers:
there is no point drawing ledger tables before the user decides who holds the
ledger.

Validate, then serve:

```bash
python3 <skill dir>/scripts/render_map.py --data <map dir> --check
python3 <skill dir>/scripts/render_map.py --data <map dir> --serve
```

Fix every `--check` error (more decisions than `decision_budget` is one).
Read its `notes`: it lists decisions that name no concern, for you to tag or
leave untagged on purpose.
Run `--serve` as a long-running background process; it prints one JSON line
with the `url` on 127.0.0.1, the `page` path (`index.html`) and the `answers`
path. It writes `index.html` when it starts and keeps it current: after every
answers save and every page load. Give the user the URL and open it if the
host can. Tell them: the page asks one decision at a time; pick
an option or write free text; the assumptions ledger lists what is being taken
as given, and any assumption can be overridden; say when you have answered a
few. Keep the server running across rounds.

When a server is not possible, render `index.html` in the map directory
instead with `--output` (no value), and tell the user the answers stay in the
browser until they use "Download answers" (save it as `answers.json` in the map
directory) or "Copy answers" (paste it to you).

### Step 4: Later rounds

Each round is the Iterate workflow below. In addition to applying answers, each
round builds or refines the tabs that the answers now make concrete: once the
decisions governing a tab are answered or settled, write that tab against them.
The tab specs in `references/tabs/<key>.md` say what goes on each. A tab whose
governing decisions are still live or waiting stays unbuilt.

If the host can delegate work to other agents, a tab file may go to its own
agent once its governing decisions have effective answers; tabs whose
decisions resolved in the same round can be written in parallel. Give each
agent the paths to `map.json`, `summary.json`, `references/map-format.md` and
its own `references/tabs/<key>.md`; the effective answers it must draw
against; its question id prefix (`BK`, `DM`, `US`, `OP`, `AG`) and the rule
that ids are unique across the map and new questions there are assumptions
unless you approve a decision; and the instruction to reuse Summary questions
by id, point refs at `summary:` boxes and write only its own file.
Never delegate tabs in round one. Validate after every tab is in.

## Workflow: Iterate

Each round turns the user's answers into a more settled design and names the
next decision. Follow `references/iterate.md` for the rules and a worked
example. The loop:

1. **Read.** `python3 <skill dir>/scripts/render_map.py --data <map dir> --status`,
   with `--since <iso>` after the first round, set to the newest `updated_at`
   already handled. In file mode, get `answers.json` into the map directory
   first.
2. **Apply** each status group:
   - **answered** decisions: edit what the chosen option's `changes` point at,
     every element that names the question, and the tabs it governs.
   - **settled**: apply the settling option's value exactly as if the user had
     answered it.
   - **moot**: remove, or show as ruled out, what that question governed; it
     is not asked and not counted.
   - **overridden** assumptions: treat as answers and apply them; an override
     can unsettle or rule out other questions, so re-read `--status` after.
   - **waiting**: nothing to apply yet; it becomes live when its dependencies
     resolve.
   - **assumed**: already drawn under their defaults. Never count them as
     outstanding and never list them as open questions.
3. **Build** the tabs the answers now make concrete (Workbook, Step 4).
4. **Adjust the sequence.** For each answered decision with a concern, run
   `scripts/concerns.py --raises <id> --under <position>` to see which concerns
   the answer made live (`references/concerns.md`, After an answer). Promote an
   assumption to a decision only when an answer exposed a genuinely new fork
   and `decision_budget` allows it; at the budget, demote or delete another
   decision first. Update `first` so it lists
   what to ask next, not what is done.
5. **Validate** with `--check` until `ok` is true.
6. **Report** in two or three lines: what the answers changed (including what
   was settled and ruled out), anything ambiguous or contradictory that needs
   the user, progress as "N of M decisions", and the next decision from `next`
   in a fresh `--status`, with its `impact` in a line or two (why it matters
   now, and whether both doors can stay open). Then the user reloads the page
   (served; the reload also rewrites `index.html`) or you re-render it with
   `--output` (file mode). Either way the round ends with `index.html` in the
   map directory current.

Rules that hold in every round:

- Never edit, overwrite or delete `answers.json`, except to write out answers
  the user pasted, at their request.
- Never answer a decision on the user's behalf. Asked "which should I pick?",
  give the lean in chat as in `references/forks.md` (Leans).
- Keep the files neutral: options state impact and tipping signals, never a
  recommendation; a `default` is a working assumption, not advice.
- A fact the user does not know becomes an assumption to confirm, never an
  invented requirement.
- Keep answered questions in the files. They are the record and the place the
  user changes their mind.

**Done** means `--status` shows no live or waiting decisions (`unanswered` is
empty), or the user has deliberately stopped. Then run the Review.

## Workflow: Review

When the decisions are landed, the user stops, or the user brings a design,
load `references/review.md` and review the design, not the person: the
assumptions still standing and which are risky, the registry tensions the
choices walk into (`scripts/concerns.py --tension`), the choices hardest to
reverse, single points of failure and the main risks, and what to validate
first with a spike or a measurement. Then offer the decisions summary: each
decision, the choice, the reason the user gave, and what would change it.

## Supporting files

- `references/questions.md`: the flip test, ranked question categories, the
  full clarification set, and **decisions and assumptions**: the decision
  test, writing decisions, impact summaries and assumptions, ordering,
  `depends` and `settles`, the budget, and a worked Venmo example.
- `references/concerns.md`: the registry pass, how a concern becomes a
  question (positions, shapes, raises, hedges, tensions), iterate and review.
- `references/registry/index.md`: every registry concern with its question and
  strongest signals. Generated; do not edit.
- `references/registry/data.json`: the registry data `scripts/concerns.py`
  reads. Generated; do not edit.
- `references/forks.md`: fork catalogue mapped to registry concerns, the forks
  the registry lacks; dependency order; ranking; triggers.
- `references/elements.md`: the element inventory by area, with triggers and
  the workbook tab for each.
- `references/review.md`: the design review checklist and format, and the
  decisions summary.
- `references/iterate.md`: rounds, the status groups and what to do with each,
  free text, contradictions, changed answers, when the workbook is done; a
  worked example.
- `references/map-format.md`: the workbook data contract, question tiers,
  `impact`, `depends`, `settles`, `decision_budget`, `answers.json`, and the
  commands.
- `references/tabs/<key>.md`: one per tab: its schema, what goes on it, its
  checks.
- `references/sources.md`: the prior art, with notes on how each claim was
  verified.
- `scripts/render_map.py`: creates the run folder, validates, renders,
  serves, and reports status.
- `scripts/concerns.py`: registry lookup: rank concerns for a prompt, read
  them, what an answer raises, tensions.
- `templates/design-map.md`: the text map layout.
- `templates/design-map/`: the page parts the script inlines. Do not edit them
  to build a map.
- `templates/examples/venmo/`: a complete six-tab workbook, for reference.

## Common Mistakes

**Authoring every question up front.** A workbook with a hundred open questions
is a questionnaire, not a design session. Brainstorm widely, then keep only the
decisions that pass the decision test; the rest are assumptions or deleted.

**More decisions than the budget.** Over budget is a validation error for a
reason. Merge, demote or delete until it fits; if more than the budget truly
qualify, the scope is too wide, so cut scope.

**Decisions with no dependency order.** A flat list makes the user answer
questions that a previous answer would have settled or ruled out. Every
decision that only matters after another carries `depends`; every option that
fixes a downstream answer carries `settles`.

**Assumptions phrased as open questions.** An assumption is a sentence the
design is drawn against ("one country, US dollars only"), with the condition
that would make it worth revisiting. Written as a question, it reads as work
the user still owes.

**Keeping questions that change nothing.** Demoting them to assumptions only
moves the noise into the ledger. Delete them.

**Building all six tabs before the first answer.** Detail drawn ahead of the
decisions gets rewritten when they land. Round one is `map.json`, the
decisions and the Summary.

**Producing the design.** A fork in the files never carries a recommendation
and an element never carries an implementation.

**Inventing facts.** A number the user did not give is an assumption to
confirm, not a requirement.

**Options that answer the question.** An `impact` that reads as advice ("the
safer choice"), or a `default` chosen as the right answer rather than the
simplest coherent assumption, has turned the workbook into a design.

**Answering for the user.** Settled questions are settled by the user's own
answer through `settles`, never by you. Assumptions stand until the user
overrides them; they are not decisions the user made.

**Answers that change nothing in the files.** Reading the status and replying
"noted" leaves the page showing a design the user has moved past. Every
answer, settle and ruling-out is applied or explained.

**Deleting the record.** Removing an answered question, rewriting
`answers.json`, or changing the map `id` loses the user's decisions.

**Loading the whole example.** The Venmo files are reference shapes, hundreds
of kilobytes in all. Read the parts you need.

**Dropping skipped areas.** Every area of the inventory appears with a
verdict, including the control plane for B2B prompts.

**Vague assumptions.** "Highly available" is not an assumption. Write a number
or a comparison: "search may lag writes by 30 seconds".

**Scaling arithmetic for its own sake.** Calculate only when the result picks
between two designs, and say which two.

## Notes

- The skill is host-neutral. Map, Clarify and Review need only conversation. The workbook needs a filesystem and
  `python3` (standard library only); serving it also needs a process that
  keeps running.
- The server binds 127.0.0.1 only and writes nothing but `answers.json` and
  `index.html` in the map directory.
- The decision budget defaults to 12 when `map.json` omits it. A narrow scope
  sets it lower on purpose.
- The fork catalogue and question ranking are a synthesis of the sources in
  `references/sources.md`; the concerns come from the design-blocks registry.
  Treat both as a starting list and add to it.
