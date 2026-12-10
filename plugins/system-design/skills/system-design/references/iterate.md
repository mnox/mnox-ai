# Iterate

How to turn a round of the user's answers into an updated workbook and the next
decision. The file formats are in `references/map-format.md`; each tab's fields
are in `references/tabs/<key>.md`; how decisions, assumptions, `depends` and
`settles` are written is in `references/questions.md`. `<skill dir>` is the
directory that holds `SKILL.md`.

## Rounds

The workbook is built in rounds, not all at once.

- **Round one** writes `map.json`, the decision sequence and the Summary tab,
  validates, and serves the page. The user starts answering at once.
- **Every later round** reads the status, applies the answers and what they
  settled and ruled out, builds or updates the tabs the answers now make
  concrete, adjusts the sequence if an answer exposed a new fork, validates,
  and tells the user in two or three lines what changed and what the next
  decision is. Every round ends with `index.html` in the map directory
  current, so the folder can be shared at any point.

A round can follow one answer or several. Take one whenever the user says they
have answered something or asks what is next.

## 1. Read the status

```bash
python3 <skill dir>/scripts/render_map.py --data <map dir> --status
python3 <skill dir>/scripts/render_map.py --data <map dir> --status --since <iso>
```

The output is one JSON object. `--status` validates first and refuses to run
(exit 1, with `errors`) while the map has errors. The fields that drive a
round:

| Field | What it holds | What you do |
|---|---|---|
| `answered` | Answers the user gave, newest first, each with `id`, `tab`, `q`, `choice`, `label`, `text`, `updated_at` | Apply each new or changed one |
| `decisions` | `{answered, resolved, total}` | Report progress as "N of M decisions" with `resolved` as N, the number the page shows |
| `next` | Live decisions in ask order, each with `unlocks`, `settles` and `rulesOut` counts and its `impact` summary | The first is the next decision to name; explain it from its `impact` |
| `unanswered` | Live and waiting decisions, nothing else | Empty means the decisions are done |
| `waiting` | Decisions whose dependencies have not resolved, each with `on`, the questions it waits on | Nothing yet; they become live or moot later |
| `settled` | Questions of either tier fixed by an option's `settles`, each with `by` (the settling question), `choice` and `label` | Apply the settled value as if the user had answered it |
| `moot` | Questions of either tier ruled out, each with `by`, the question that ruled it out | Remove or mark as ruled out what they governed |
| `overridden` | Assumptions the user answered, in the `answered` shape | Apply as answers; check what they unsettle |
| `assumed` | How many assumptions still ride on their defaults | Already drawn; never count as outstanding |

`decisions.resolved` counts decisions answered, settled or ruled out, as the
page header does; `decisions.answered` counts only the user's own answers.
Report both when they differ ("3 of 11 decisions, 1 answered, 2 ruled out").

A question resolves only to a choice: the user's, or the option that settled
it. A default resolves nothing, so a question that depends on an assumption
waits until the user overrides it or something settles it. The effective
answer, which the design is drawn against, is the user's choice, else the
settling option, else the default.

- First round: run without `--since`. Later rounds: pass the newest
  `updated_at` already handled; only answers stamped strictly after it are
  listed in `answered`. Every other field always covers the whole map. Use the
  timestamps from the answers, not your own clock.
- A changed answer has a new `updated_at`, so it shows up again. A cleared
  answer drops out of `answered`, and what it settled or ruled out comes back.
  When the user says they changed something, or the groups do not match what
  you applied, run without `--since` and compare.
- In file mode the answers are in the user's browser until they save them. Ask
  for the downloaded `answers.json` in the map directory, or the copied JSON
  pasted. Write pasted JSON to `answers.json` only when the user asks, and never
  over a newer file without asking.
- `--status` changes nothing. Answers to question ids that no longer exist come
  back as warnings from `--check`; each is a sign that a question was deleted
  that should not have been.

## 2. Apply

Work in this order, because earlier items change how later ones read:
answered decisions (in ask order), overridden assumptions, settled questions,
moot questions.

### Answered decisions and overridden assumptions

For each new or changed one:

1. **Read the question and the chosen option**: `decides`, the option's
   `impact`, `changes` and `settles`, and the free text.
2. **Find everything that depends on it.** Search the map directory for the
   question id in quotes (`"M1"`) and for each ref in `targets` and in every
   option's `changes`. That finds elements that name the question
   (`questions`, `question`, `fork`, `requires`, `variants`, `shapedBy`, agent
   `fork`) and elements on the same boxes. Then read for meaning: an element can
   depend on the decision without naming it.
3. **Edit the design to match.** Rewrite what the choice reshapes (a box's
   `sub` and `what`, a component's `why`, a story's priority). Add what it
   brings in, with the refs and question links its tab spec asks for. Remove
   what it rules out, after nothing points at it; `--check` lists every
   dangling ref. Leave conditional elements (`requires`, `variants`, agent
   `fork.autonomy`, Summary fork boxes) alone: they already render the answer,
   and keeping them makes a changed answer cheap.
4. **Do not delete the questions it settled or ruled out.** The page and
   `--status` compute those states from `depends` and `settles`, and they come
   back if the answer changes. Handle their consequences below.

An overridden assumption is an answer like any other. It may contradict a
decision, or unsettle a question that a decision had settled for it; read
`--status` again after applying it.

### Settled questions

Apply the settled value exactly as you would the user's answer: its option's
`changes`, the elements that name it, the tabs it governs. In the report, name
what was settled and by which answer, so the user can override it if it does
not fit.

### Moot questions

The question is out of play. Remove, or mark as ruled out, the elements it
governed and that nothing else needs: a Summary box becomes a `plain` box whose
`sub` says it is out of scope (preferred, since it keeps the exclusion
visible), or is deleted with its edges. Conditional elements keyed to
the question already show it dropped. Keep the question in its file.

### Waiting and assumed

Nothing to apply. Waiting questions resolve when their dependencies do.
Assumptions are already drawn under their defaults. Never list either as work
the user owes.

### New forks an answer exposes

A choice often raises something new: "own licences" raises which states to
license first. When the answered decision names a registry concern,
`scripts/concerns.py --raises <id> --under <position>` lists the concerns the
chosen position brings into play (`references/concerns.md`, After an answer).
Write each new question to the standard in `references/questions.md`, with
`depends` on the answer that raised it. Make it an **assumption** by default.
Make it a **decision** only when it passes the decision test and the budget
allows; at the budget, demote or delete a lower decision first, and say so.
Then update `map.json` `first` so it lists what to ask next, not what is done.

### Free text

A question counts as answered when it has a choice or non-blank text.

- **Text with a choice** is a note or a condition. Apply both.
- **Text that clearly matches one option**: apply that option and say which
  one you read it as.
- **Text describing a choice the options lack**: apply it as described. If it
  is a real alternative and there are fewer than four options, add it as an
  option with impact and `changes`, and tell the user they can select it.
- **Ambiguous text**, or text that could mean two options with different
  diagrams, is not applied. Ask, naming the two readings and what each changes.
- **A question back** ("what's the difference?") is answered in chat from the
  options' impact and signals; "which should I pick?" gets the lean, as in
  `references/forks.md` (Leans). It settles nothing.

Text alone counts as answered but resolves nothing: questions that depend on
it keep waiting, and the page tells the user the agent will interpret it. When
you have read the text as an option (or added it as one), ask the user to
select that option in the page so the dependants resolve. Never write the
choice into `answers.json` yourself.

### Contradictions

Two answers contradict when they cannot both hold in one design: pass-through
payments and an instant spendable balance; no staff access to customer data
and a support agent that reads payment history. Do not pick a winner. Apply
the parts that do not conflict, tell the user which two conflict, why, and what
each resolution would change, and ask which to revise. If the conflict reveals
a fork nobody asked about, treat it as a new fork (above).

### Changed answers

Undo the old choice's consequences and apply the new one's. What the old option
settled is no longer settled, and what it ruled out may be back in play; a
fresh `--status` shows both. Say plainly in the report what the change
reopened.

### Answers that change nothing

If an answer moved nothing in the design, say so in one line. If it happens
twice, the decision test was applied loosely: demote or delete the remaining
decisions like it.

## 3. Build the tabs the answers made concrete

A detail tab is ready when the decisions that govern it have effective answers
from the user or from a settle, not only from defaults. Which decisions govern
which tab follows from their `changes` and `targets`: a decision whose options
change `data-model:` elements governs the Data model tab. Build each ready tab
from `references/tabs/<key>.md`, drawing against the effective answers. Its own
new questions are assumptions unless one passes the decision test and fits the
budget. A tab that is still governed by a live or waiting decision stays
unbuilt; a built tab is updated in later rounds like any other file.

If the host can delegate work to other agents, ready tabs can be written in
parallel, one agent per tab file, with the brief in SKILL.md (Workbook, Step 4).
Validate after every tab is in.

## 4. Validate

```bash
python3 <skill dir>/scripts/render_map.py --data <map dir> --check
```

Fix every error and re-run until `ok` is true. Errors include more decisions
than `decision_budget`, a `depends` cycle, and a decision depending on an
assumption. Read new warnings: a question without `targets`, an answer whose
choice is no longer an option (never rename an option id the user has chosen).

Then bring `index.html` up to date. Served, the server rewrites it when the
user reloads the page, and after every answers save. Without a server, run:

```bash
python3 <skill dir>/scripts/render_map.py --data <map dir> --output
```

## 5. Report

Two or three lines. The page holds the detail.

1. What the answers changed, including what they settled and ruled out, and
   any tab built.
2. Anything that needs the user: ambiguous text, contradictions, reopened
   questions, a decision promoted or demoted.
3. "N of M decisions", the next decision from `next` in plain words with
   its `impact` in a line or two (what it drives, and whether both doors can
   stay open), and "Reload the page" (served) or the path of `index.html`
   (file mode).

Name the next decision without saying which way to go unless the user asks.
The hedge is part of the stakes, not a suggestion to take it.

## 6. Done

The workbook is done when `unanswered` is empty (no live or waiting
decisions), or the user deliberately stops. Then:

- List the assumptions still standing, briefly, for the user to acknowledge or
  override. Mark the ones still to confirm with whoever owns the answer.
- Run the **design review** in `references/review.md`, using the answers and
  the reasons written with them, then offer its **decisions summary**: each
  decision, the choice, the reason given, and what would change it.

## Worked example

The shipped Venmo example (`templates/examples/venmo/`), a full system design
with 11 decisions. Suppose round one had written only
`map.json` and `summary.json`; the other tabs are listed in `tabs` but not yet
written.

The user answers **S2**, "Do users hold a balance inside the app, or does
every payment go straight from bank to bank?", with **Pass-through**
(`passthrough`).

1. `--status --since <last>` shows:
   - `answered`: S2 (`passthrough`). `decisions`: 1 of 11.
   - `settled`: D1, "Is our ledger the record of truth?", fixed to
     `partner_mirror` by S2, whose option carries
     `"settles": {"D1": "partner_mirror"}`.
   - `moot`: M1 (who legally holds customer money) and B4 (how much money the
     company fronts), both decisions that depend on S2 `is: ["stored"]`; BK3
     (where the ledger lives), a decision that depends on D1 `is: ["own"]`;
     and the assumptions DM3 (where a balance lives) and OP11 (whether the
     balance is a prepaid account).
   - `next`: S1, M3, D2, S3, S4, US1. `waiting` is empty.
2. **Apply S2.** Its option's `changes` point at the wallet, ledger, rails and
   pay boxes, `data-model:account_balances`, `backend:rails-svc` and
   `operations:ob-safeguarding`. The wallet box's `what` becomes a payment
   history with no balance; every send now pulls and pushes through the rails.
3. **Apply the settled D1 as an answer.** Its `partner_mirror` option's
   `changes`: the ledger box now reads as a read mirror of the partner's
   ledger, and the reconciliation-break playbook and balance-drift risk come
   into play.
4. **Handle the moot questions.** M1, B4, BK3, DM3 and OP11 stay in their
   files. What only they governed goes: the licensing detail M1 hung on the
   bank box, the fronting-limit detail B4 hung on the limits box. Where the
   exclusion is worth seeing, keep the box as `plain` with a `sub` such as
   "out of scope: pass-through". Tables with `requires` on these questions
   already show as dropped; leave them.
5. **Build the Data model tab.** The decisions that change `data-model:`
   elements and could have reshaped it most, S2 and D1, now have effective
   answers from the user and a settle. Write `data-model.json` from
   `references/tabs/data-model.md`: users and accounts, payments, and a mirror
   of the partner's ledger; no `account_balances` or `holds`. Its own new
   questions (how money is stored, how a retried request is recognised) go in
   as assumptions. Backend stays unbuilt: D2 (does the risk check block the
   payment) and S3 (ways in and out) still decide which services exist.
6. Run `--check` until `ok`.
7. Report:

   > S2 pass-through: no stored balance, so D1 is settled to the partner's
   > ledger with a local mirror (override it if you want our own), and M1,
   > B4 and BK3 are ruled out. Built the Data model tab around payments and a
   > ledger mirror. 1 of 11 decisions, 3 ruled out. Next: S1, is this
   > person-to-person only, or do people also pay businesses? It adds or
   > removes seller accounts, fees and tax reporting. Both doors can stay
   > open: an account type with per-type policy, at the cost of a lookup
   > that does nothing at launch. Reload the page.
