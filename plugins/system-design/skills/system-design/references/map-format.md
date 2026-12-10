# Design map format

The contract for the design-map workbook: the data an agent writes, the page
`scripts/render_map.py` builds from it, and the API a tab module codes against.
Read this file and the spec for your tab in `references/tabs/<key>.md`. Nothing
else is needed to build a tab.

## Overview

A design map is a **directory** of JSON files. The renderer validates it and
inlines the template parts under `templates/design-map/` into one
self-contained HTML page: no network requests, no CDN, no external assets.

The page has six tabs, in this canonical order:

| Key | Title | Data file | Owner spec |
|---|---|---|---|
| `summary` | Summary | `summary.json` | `references/tabs/summary.md` |
| `backend` | Backend | `backend.json` | `references/tabs/backend.md` |
| `data-model` | Data model | `data-model.json` | `references/tabs/data-model.md` |
| `stories` | Users & stories | `stories.json` | `references/tabs/stories.md` |
| `operations` | Operations | `operations.json` | `references/tabs/operations.md` |
| `agents` | Agents | `agents.json` | `references/tabs/agents.md` |

Every question in every tab can be answered in the page. Answers are saved so
the agent can read them back and adjust the design.

Questions come in two tiers. A handful of **decisions** need the user's call;
the page asks them one at a time, most impactful first, and each answer can
settle, rule out or unlock the ones after it. Everything else is an
**assumption**: its default is taken, it sits in an assumptions ledger, and the
user may override it at any time. The header shows "N of M decisions" and a
"Next decision" button that opens the guided flow; the Summary leads with a
"Start here" card for the first decision.

## Directory layout

The map directory is the run folder, `system-design/<YYYY-MM-DD>-<slug>/`
under the working directory by default: the local date the run started and a
kebab-case name of two to three words for the subject. `render_map.py --new`
creates it (see Rendering and serving). The folder is the shareable unit:
whoever receives it opens `index.html` and sees the design and the decisions
made, with no server and no python.

```
<map dir>/
  map.json          required: id, title, categories; tab order, first decisions, decision budget
  summary.json      one file per tab; any of them may be missing
  backend.json
  data-model.json
  stories.json
  operations.json
  agents.json
  answers.json      written by the page (served mode) or saved by the user
  index.html        the rendered page, answers embedded; written by --output and --serve
```

A tab listed in `map.json` whose file is missing renders as an empty state,
"Not mapped yet". It does not fail validation. A file that exists but is not
valid JSON, or is not a JSON object, is a fatal error.

The worked example is `templates/examples/venmo/`.

## map.json

```json
{
  "id": "venmo",
  "title": "Venmo: design map",
  "prompt": "build me venmo",
  "tabs": ["summary", "backend", "data-model", "stories", "operations", "agents"],
  "first": ["S2", "M1", "D1", "S1", "M3"],
  "decision_budget": 12,
  "categories": [
    {"key": "S", "name": "Scope", "blurb": "What the product is and is not"}
  ]
}
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Stable map id: the run folder's slug without the date (lowercase letters, digits, hyphens). Keys the browser's saved answers and must match `answers.json`. Never change it. |
| `title` | yes | Page title and header. |
| `prompt` | no | The user's original prompt, shown under the title. |
| `tabs` | no | Tab keys in display order. Default: all six in canonical order. Keys must be known and unique. |
| `first` | no | Decision ids to ask first, in order. They lead the guided flow's queue (see Ranking). Naming an assumption here is a warning. |
| `decision_budget` | no | Whole number, at least 1. Default 12. More decisions than this is an error: make the rest assumptions. |
| `categories` | yes | Question categories, most consequential first: `key`, `name`, optional `blurb`. Shared by every tab. |

## Questions

Any tab file may declare `"questions": [ ... ]`. The renderer merges every
tab's questions into one registry. **Question ids must be unique across the
whole map.** A question's *home tab* is the file that declares it; per-tab
progress on the tab buttons counts home questions.

```json
{
  "id": "S2",
  "category": "S",
  "tier": "decision",
  "kind": "fork",
  "importance": 5,
  "q": "Do users hold a balance inside the app, or does every payment go bank to bank?",
  "decides": "Whether a wallet and ledger are the system of record, and what licences are needed.",
  "concerns": ["conserved-quantities"],
  "impact": {"why": "...", "order": "...", "shapes": ["..."], "hedge": {"...": "..."}},
  "default": "stored",
  "assume": "Users hold a balance that can be re-spent or cashed out.",
  "options": [
    {
      "id": "stored",
      "label": "Stored balance",
      "when": "receivers should be able to re-spend at once and cash out later",
      "impact": "The ledger becomes the system of record for customer money.",
      "changes": ["summary:wallet", "summary:ledger", "data-model:balances"]
    },
    {
      "id": "passthrough",
      "label": "Pass-through",
      "impact": "No balances to hold; every send goes through the rails.",
      "changes": ["summary:wallet", "summary:rails"],
      "settles": {"D1": "partner_mirror"}
    }
  ],
  "targets": ["summary:wallet"]
}
```

A question downstream of it:

```json
{
  "id": "M1",
  "category": "M",
  "tier": "decision",
  "depends": [{"question": "S2", "is": ["stored"]}],
  "q": "Who legally holds customer money?",
  "...": "..."
}
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Letters, digits, `_ - .`. No colon. Convention: category key plus a number (`S2`, `D1`). Tab owners may use a tab prefix (`DM3`) as long as ids stay unique. |
| `category` | yes | A `key` from `map.json` `categories`. |
| `tier` | yes | `"decision"` or `"assumption"`. A decision needs the user's call and counts toward progress and the decision budget. An assumption's default is simply taken: it is listed in the assumptions ledger, can be overridden at any time, and never counts as unanswered or toward progress. An assumption needs a `default` or an `assume` sentence. There is no fallback: a question without a tier is an error. |
| `depends` | no | List of `{"question": "<id>", "is": ["<option id>", ...]}`; `is` is optional. The question waits until every listed question is resolved, and is ruled out when one resolves outside `is`. See Question states. Must name real questions and options, must be acyclic, and a decision may depend only on decisions. |
| `kind` | no | `"question"` (default) or `"fork"`. A fork is a hard-to-reverse split in the design and needs at least two options. |
| `importance` | no | Whole number 1 to 5, 5 most important. Default 3. One scale for the whole map, not per tab: 5 is hard to reverse and reshapes several tabs (who holds the money, the ledger, the client platform); 1 is cheap to change later. |
| `q` | yes | The question, phrased as a business fact to settle. |
| `decides` | yes | One line: what the answer moves in the design. |
| `concerns` | no | Registry concern ids behind the question, from `references/registry/index.md`: `["conserved-quantities"]`. A non-empty list of known ids, none twice; an unknown id is an error. Any question may carry it; `--check` lists decisions without it as a note, not a warning. See `references/concerns.md`. |
| `impact` | decisions | The why behind the question: architecture-level stakes, why it is asked now, the areas it moves and whether one design can serve both answers. Required on every decision; optional on an assumption, and checked the same way when present. See Impact summary. |
| `default` | no | Id of the option assumed while unanswered. Only valid when `options` exist. |
| `assume` | no | One sentence stating the working assumption while unanswered. Use it on free-text questions too. |
| `options` | no | 2 to 4 options. Omit for a free-text-only question. |
| `targets` | no | Element refs where the question lands (shown on and lit by those elements). A question with no targets is a warning. |

Option fields:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique within its question. Letters, digits, `_ - .`. |
| `label` | yes | Short name of the choice. |
| `impact` | yes | What choosing it does to the design, in a sentence or two. States consequences; does not recommend. |
| `when` | no | Completes "Tips this way when ...". Use it on forks. A signal, not a recommendation. |
| `changes` | no | Element refs this choice changes, on any tab. |
| `settles` | no | `{"<question id>": "<option id>"}`. Choosing this option settles those downstream questions to those options: they are not asked, show "Settled by <id>: <label>", and stay overridable. Targets and option ids must exist; a question may not settle itself or anything it depends on (directly or transitively). Use it only where the choice genuinely determines the answer. |

### Impact summary

```json
"impact": {
  "why": "Decides whether the system holds customer money. A stored balance makes a double-entry ledger the system of record; pass-through makes every send a rail transfer tracked through settlement.",
  "order": "Licensing, the ledger and fronting all hang on it: M1, D1 and B4 cannot be framed until it is known whether balances exist.",
  "shapes": [
    {"area": "data model", "how": "Stored adds accounts, postings and balances; pass-through keeps transfers and rail references only."},
    {"area": "execution model", "how": "Pass-through makes each send a multi-day saga of rail callbacks; stored settles internally in one transaction."}
  ],
  "hedge": {"fit": "partly",
            "how": "Record every movement as ledger postings from day one, with pass-through sends clearing through a suspense account.",
            "cost": "A ledger to build and reconcile before anything strictly needs one."}
}
```

| Field | Required | Rule |
|---|---|---|
| `why` | yes | What changes at the architecture level depending on the answer. At most 240 characters. |
| `order` | yes | Why it is asked at this point: what cannot be decided sensibly until it is. At most 200 characters. |
| `shapes` | yes | 1 to 4 entries of `{"area", "how"}`, no area twice. `area` is one of `execution model`, `data model`, `state`, `consistency`, `interfaces`, `infrastructure`, `compliance`, `cost`, `operations`, `user experience`. `how` is required, at most 140 characters. |
| `hedge` | yes | `{"fit", "how", "cost"}`. `fit` is `yes`, `partly` or `no`: whether one design can serve either answer. `how` is required, at most 240 characters; for `no` it says why no design serves both. `cost` is required for `yes` and `partly`, at most 160 characters, and must be absent or empty for `no`. |

Lengths count the trimmed text. Every breach is an error: a missing `impact`
on a decision, a missing or over-length field, an unknown area, a repeated
area, a wrong number of shapes, an unknown `fit`, a missing `cost` or a `cost`
on `fit: "no"`. The caps are the point: the page shows the summary above the
options, so it has to stay short.

The summary explains stakes and structure and never recommends an option.
The hedge says whether a both-ways design exists and what it costs, not that
the user should take it. Writing guidance is in `references/questions.md`
(Writing the impact summary).

Which questions a decision affects is not authored. The page derives it from
`depends` and `settles` (unlocks, can settle, can rule out) and lists it
under the summary.

Where it shows:

- **Guided flow**, current decision: a "Why this matters" block above the
  options with the question's `concerns` as small chips (their registry names;
  hovering or focusing a chip shows the concern's question), `why`, `order` as "Why now", the shapes as an area-to-how list
  (one line each; hover or focus shows the full text), and a "Keeping both
  doors open" line with the fit, `how` and `cost`. Below it, the downstream
  questions grouped as Unlocks, Can settle and Can rule out, each linking to
  the question; collapsed when there are more than four.
- **Question cards** (the Summary "Decisions" list, the drawer, any
  `ctx.question` card): a collapsed "Why this matters" disclosure with `why`
  as a one-line teaser; opened, the same block, concern chips included, with
  the full shapes text and the downstream list. Chips show only inside this
  block, so an assumption without `impact` shows none.
- **"Start here" / "Up next" card**: `why` under the question.

Every question also takes free text in the page: a note, or an answer that
matches none of the options. A question counts as answered when it has a
choice or non-blank text.

### Question states

Every question has one computed state. The page (`core.js`) and the script
(`question_states` in `render_map.py`) compute it with the same rules, in this
order of precedence:

| State | When |
|---|---|
| `answered` | The user answered it: a choice or non-blank text. |
| `moot` (ruled out) | A `depends` entry with `is` names a question that resolves to an option outside `is`, or that is itself moot. Not asked; shown struck through with "Ruled out by <id>". |
| `settled` | An option chosen on another question (by the user, or itself settled) `settles` it. Not asked; shown as "Settled by <id>: <label>". When several settle it, the first in tab and file order wins. |
| `waiting` | Some `depends` entry names a question that is neither resolved by a choice nor moot. A decision that waits cannot be answered yet but can be opened and read. |
| `live` | A decision that can be asked now. |
| `assumed` | An assumption riding on its default. |

A question *resolves* to the user's choice, else to the option that settled
it. Free text alone counts as answered, but resolves nothing: questions that
depend on a text-only answer keep waiting, and the page says the agent will
interpret the answer. A moot dependency with no `is` does not hold its
dependant back.

The **effective answer**, which everything keyed to an answer reads (boxes
that change, tables that drop, platform matrix columns, agent autonomy), is the
user's choice, else the settling option, else the `default`.

### Ranking

Live decisions are asked in this order:

1. `first` order in `map.json`, where listed.
2. Reach, highest first: how many not-yet-answered questions the decision
   unlocks, settles or can rule out, following `depends` and `settles`
   transitively.
3. `importance`, highest first.
4. Id.

The guided flow asks the top-ranked live decision; skipping moves it to the end
of the queue for the session.

## Element refs

An element ref names one element on one tab: `"<tab key>:<element id>"`, for
example `summary:wallet` or `data-model:users.email`.

**Element ids.** Every object anywhere in a tab file (outside its top-level
`questions` list) that has a string `id` is an addressable element of that
tab. Ids must be unique within the tab file. Nested objects count, so a
column `{"id": "users.email"}` inside a table is an element too; give nested
ids a prefix to keep them unique.

**Fields that carry refs.** These keys hold element refs (a string or a list
of strings) wherever they appear in a tab file, and are validated the same
way: `targets`, `changes`, `affects`, `anchors`, `refs`, `see`. Give a new
ref-carrying field one of these names so it is checked. A tab may also give a
single ref a field of its own (`summary` on a Backend component or a persona);
that tab's validator checks it.

**Fields that carry question ids.** Outside the top-level `questions` list,
`question` (one id), `questions` and `shapedBy` (lists) and `fork` (one id,
when it is a string) must name questions declared somewhere in the map. Agents
nest theirs as `fork: {"question": ...}`, which `question` covers.

Validation of refs, wherever they appear:

| Ref | Result |
|---|---|
| not `<tab>:<id>` | error |
| tab not in `map.json` `tabs` | error |
| tab listed but its file is missing | warning, not checked |
| tab mapped but id not among its elements | error |

On the page, a tab must call `ctx.registerElement(id, node, ...)` for each
element it draws, using the same id as the data file. Registered elements are
what highlighting lights and what jumping scrolls to. A ref to an element
that was never registered still renders as a chip (dashed) and jumping to it
switches to its tab.

The URL hash is a ref too: `#data-model` opens a tab; `#summary:wallet`
opens the Summary and jumps to the wallet box.

## answers.json

```json
{
  "map": "venmo",
  "updated_at": "2026-11-25T19:48:15Z",
  "answers": {
    "S2": {"choice": "stored", "text": "", "updated_at": "2026-11-25T19:48:10.512Z"},
    "B1": {"choice": null, "text": "Closer to 5 million at launch", "updated_at": "2026-11-25T19:49:02.004Z"}
  }
}
```

- `choice` is an option id or `null`. `text` is free text, possibly empty.
  `updated_at` is an ISO timestamp per answer.
- A cleared answer stays in the file as `{"choice": null, "text": ""}` so a
  newer clear beats an older choice when stores merge.
- Answers to question ids that no longer exist are kept and reported as
  warnings. A choice that is no longer an option is a warning.
- An `answers.json` that does not have this shape is a fatal error, so a bad
  file is never silently overwritten.

How answers move:

1. The page always saves to the browser's `localStorage` under
   `design-map:<map id>:answers`.
2. At render time an existing `answers.json` in the map directory is embedded
   in the page. On load the page merges the embedded answers with the browser's,
   **per question, newest `updated_at` wins; on a tie the file wins**.
3. Served mode (`--serve`): every change is sent, debounced, as `PUT /answers`
   with the whole document. The server writes `answers.json` atomically. The
   header shows "Saved to answers.json". If the browser held newer answers than
   the file at load, the page sends them straight away.
4. File mode (opened from `file://`): the header shows "Download answers" and
   "Copy answers", which produce the same JSON. Save it as `answers.json` in the
   map directory and re-render with `--output`.

The agent reads what changed with `--status` (below), updates the tab files (for example: removes a
question that is settled, rewrites boxes, adds new questions the answer raised,
re-tiers questions while staying within the decision budget)
and re-renders. In served mode a reload picks up the change, because the server
renders on every `GET /`, and the same request rewrites `index.html`.

## Rendering and serving

```bash
python3 <skill dir>/scripts/render_map.py --new "<two or three words>" [--root <dir>]
python3 <skill dir>/scripts/render_map.py --data <map dir> --check
python3 <skill dir>/scripts/render_map.py --data <map dir> --output [<file>]
python3 <skill dir>/scripts/render_map.py --data <map dir> --serve [--port 8765]
python3 <skill dir>/scripts/render_map.py --data <map dir> --status [--since <ISO time>]
```

`--data` is required for every mode but `--new`.

Every mode prints JSON on stdout and exits 1 on errors:

- `--new NAME`: makes the name a slug (lowercase; each run of other
  characters becomes one hyphen; at most four words and 40 characters) and
  creates `<root>/<today>-<slug>/`, where `<root>` is `--root` or
  `system-design` under the working directory and `<today>` is the local date.
  If a folder for that slug already exists under the root with any date, it
  returns that folder and creates nothing. It writes nothing but the directory
  and prints `{"ok": true, "dir": "<absolute path>", "slug": "<slug>",
  "created": true|false}`; a name with no letters or digits fails with `{"ok":
  false, "errors": [...]}`.
- `--output` with no value writes `<map dir>/index.html`; `--output <file>`
  writes that file instead. Either way the page is in file mode with the
  current `answers.json` embedded, written atomically.
- `--check` and `--output`: one object, `{"ok", "map", "tabs": {key:
  "mapped"|"empty"}, "questions", "answered", "decisions": {"answered",
  "resolved", "total"}, "decision_budget", "warnings", "notes", ...}`; on failure `{"ok":
  false, "errors": [...], "warnings": [...]}`. `notes` never fail the check:
  today it holds one line naming the decisions with no `concerns`, for the
  author to tag or leave untagged on purpose. `--output` adds `"output":
  "<absolute path of the page>"`; `--check` adds `"checked": true` and writes
  nothing.
- `--status`: writes nothing and prints one object for the agent:

  ```json
  {"ok": true, "map": "venmo", "total": 91,
   "decisions": {"answered": 1, "resolved": 3, "total": 11},
   "answered": [{"id": "S2", "tab": "summary", "q": "...", "choice": "stored",
                 "label": "Stored balance", "text": "", "updated_at": "2026-11-25T19:48:10.512Z"}],
   "unanswered": [{"id": "M1", "tab": "summary", "tier": "decision", "kind": "fork",
                   "importance": 5, "q": "...", "assume": "..."}],
   "next": [{"id": "M1", "tab": "summary", "tier": "decision", "kind": "fork",
             "importance": 5, "q": "...", "assume": "...",
             "unlocks": 1, "settles": 1, "rulesOut": 0,
             "impact": {"why": "...", "order": "...", "shapes": [], "hedge": {}},
             "concerns": [{"id": "source-of-truth", "name": "Source of truth"}]}],
   "waiting": [{"id": "BK3", "tab": "backend", "tier": "decision", "...": "...", "on": ["D1"]}],
   "settled": [{"id": "D1", "tab": "summary", "tier": "decision", "q": "...",
                "by": "M1", "choice": "own", "label": "Own ledger"}],
   "moot": [{"id": "T4", "tab": "summary", "tier": "assumption", "q": "...", "by": "S3"}],
   "assumed": 78,
   "overridden": [{"id": "BK2", "tab": "backend", "q": "...", "choice": "go", "...": "..."}],
   "by_tab": {"summary": {"answered": 1, "total": 45}}}
  ```

  - `decisions`: `resolved` is what the page shows as done, decisions
    answered, settled or ruled out; `answered` counts only the user's own
    answers; `total` is every decision.
  - `answered`: every answered question, newest first; `choice` and `label`
    are `null` for an answer given only as text. A cleared answer is not
    answered. `--since <ISO time>` keeps only answers changed after that time
    here; every other field still covers everything.
  - `next`: live decisions in ask order (see Ranking). `unlocks`, `settles`
    and `rulesOut` are the counts the page shows for it: not-yet-answered
    questions that depend on it, transitively; questions one of its options
    would settle; questions one of its options would rule out. `impact` is the decision's authored impact
    summary, for the agent to explain the decision in chat. `concerns` lists
    its registry concerns with their names, empty when it has none.
  - `waiting`: decisions that wait, with `on`, the questions they wait on.
  - `unanswered`: `next` then `waiting`. Assumptions are never listed here.
  - `settled` and `moot`: questions of either tier in those states, with `by`,
    the question that settled or ruled them out.
  - `assumed`: how many assumptions still ride on their default (state
    `assumed` or `waiting`).
  - `overridden`: assumptions the user answered, in the `answered` shape.
  - `by_tab`: answered and total questions of both tiers per home tab.

  It reads `answers.json` from the map directory; with none, nothing is
  answered. A map with errors fails as `--check` does.
- `--serve`: validates first, writes `index.html`, then prints one line
  `{"ok": true, "url": "http://127.0.0.1:<port>/", "page": "<path to
  index.html>", "answers": "<path to answers.json>", "warnings": [...]}` and
  serves until interrupted. `--port 0` (the default) picks a free port. The
  page it serves saves to the server; `index.html` is the file-mode snapshot
  for sharing.

The server binds 127.0.0.1 only and answers:

| Request | Response |
|---|---|
| `GET /` | The page, rendered fresh from disk in served mode, and `index.html` rewritten from the same files. If the map has errors, an HTML page listing them (status 500) and `index.html` left as it was. |
| `GET /answers` | Current `answers.json`, or `null`. |
| `PUT /answers` | `Content-Type: application/json`, at most 1 MB. Must have this map's id (409 otherwise). Rebuilt to the documented shape and written atomically; `index.html` is then rewritten when the map is valid. |
| anything else | 404 (or 501 for other methods). |

Requests whose `Host` is not `127.0.0.1:<port>` or `localhost:<port>`, or
whose `Origin` is present and not that host, get 403. No path is taken from
the request; nothing but `answers.json` and `index.html` is ever written. A
failed `index.html` write never fails the response.

## Validation

`render_map.py` runs, in order: `map.json` checks, the shared question and
element checks above (including every ref-carrying and question-id field, and
`tier`, `impact`, `depends`, `settles`, cycles and the decision budget),
then one validator per mapped tab from the `TAB_VALIDATORS` mapping. Every tab
has one, and each tab spec's Validation section lists what it enforces. A
validator looks like this:

```python
def backend_issues(data: dict, bundle: Bundle) -> Iterator[Issue]:
    yield from (
        error(f"store {s.get('id')}: kind is required")
        for s in data.get("stores", [])
        if not s.get("kind")
    )
    yield warning("...")

TAB_VALIDATORS = {"summary": summary_issues, "backend": backend_issues}
```

`Issue` is `("error" | "warning", message)`; use the `error()` and `warning()`
helpers. Messages are prefixed with `<key>.json: ` for you. `bundle.questions`
(merged, by id), `bundle.homes` (question id to home tab), `bundle.elements`
(ids per mapped tab), `bundle.targeted` (every ref any question targets) and
`bundle.tabs` are available, with the helpers `required`, `one_of`, `objects`,
`option_ids`, `is_fork` and `ref_issues`. Add a minimal valid fixture and the
main failure modes to `tests/test_render_map.py`.

## Template parts

```
templates/design-map/
  shell.html          page skeleton; placeholders __TITLE__ __STYLES__ __SCRIPTS__ __BOOT__
  core.css            tokens and shared components
  core.js             DesignMap: router, stores, registry, components
  tabs/<key>.js       one module per tab
  tabs/<key>.css      that tab's styles (may be empty)
```

The renderer inlines `core.css` then each listed tab's CSS into one `<style>`,
and `core.js` then each listed tab's JS, each in its own `<script>` (so one
tab's syntax error cannot break the others). The boot data goes in
`<script id="dm-boot" type="application/json">` with every `<` escaped as
`<`. Vanilla JS and CSS only, no build step.

### Writing a tab module

```js
(() => {
  const render = (root, data, ctx) => {
    const {el} = ctx;
    const stores = data.stores ?? [];
    root.append(
      ctx.tabHeader({title: 'Backend', lede: 'Stores, services and queues.', aside: ctx.progress(ctx.questions.forTab('backend'))}),
      el('div', {class: 'backend-grid'}, ...stores.map(store => {
        const card = el('button', {type: 'button', class: 'backend-store'}, el('b', {}, store.label));
        ctx.registerElement(store.id, card, {label: store.label});
        card.addEventListener('click', () => ctx.drawer.open({title: store.label, body: el('p', {}, store.what)}));
        return card;
      })),
      ctx.questionList(ctx.questions.forTab('backend'), {groupBy: 'category', filters: true})
    );
  };
  DesignMap.registerTab({key: 'backend', title: 'Backend', render});
})();
```

Rules:

- **Wrap the module in an IIFE.** All inlined scripts share one global scope;
  a top-level `const` would collide with another tab's.
- `DesignMap.registerTab({key, title, render})` is the whole registration API.
  `key` is one of the six keys; `title` is the tab button label.
- `render(root, data, ctx)` is called once at load, for every tab, before any
  tab is shown, so the element registry is complete for cross-tab highlighting.
  Keep it cheap: nothing in a render may grow with the square of the data. The
  worked example (about 550 KB of data, some 28,000 nodes) builds all six tabs
  well inside a second, and hidden panels cost no layout, so tabs are not
  rendered lazily.
  It is **not** called when the tab's file is missing; core shows the empty
  state instead. `data` is the parsed tab file. Append to `root`.
- A panel is hidden while another tab is active, so it has zero size. Measure
  layout (SVG lines, canvas sizes) in a `ResizeObserver` or `ctx.onShow`.
- Never insert data with `innerHTML` unescaped. Use `ctx.el` (strings become
  text nodes) or wrap with `ctx.esc`. `html:` on `el` is for trusted markup
  such as `ctx.icon()`.
- `root.append(null)` inserts the text "null". Filter optional children:
  `root.append(...[a, maybe ? b : null].filter(Boolean))`. `ctx.el` children
  already skip `null`, `undefined` and `false`.
- If `render` throws, core logs it and shows an error state in that tab only.
- No emoji as icons. Use `ctx.icon(name)` or inline SVG.

## The ctx API

`ctx` is scoped to your tab: ids you register become `<your key>:<id>`, and
components render tab badges for anything that lives on another tab.

| Member | Signature | Notes |
|---|---|---|
| `map` | object | Parsed `map.json`. |
| `el` | `(tag, props?, ...children) => Element` | Props: `class`, `dataset`, `style` (object), `html` (trusted), `on<event>` functions, DOM properties, otherwise attributes (`aria-*`). Children: nodes, strings (as text), arrays; nullish and `false` skipped. |
| `esc` | `text => string` | HTML-escape. |
| `icon` | `(name, className?) => svg string` | Names: `chevron close check arrow download copy target fork note alert empty`. Use with `el('span', {html: ctx.icon('fork')})`. |
| `uid` | `prefix => string` | Unique DOM id. |
| `live` | `(node, update) => node` | Runs `update` now and after every answer change, until `node` is removed from the page. Bindings inside the drawer are released when it closes or its content is replaced. |
| `questions` | registry | See below. |
| `answers` | store | See below. |
| `registerElement` | `(id, node, {label?, reveal?}) => ref` | Makes `node` an element: lit by highlight, target of jump. `label` names it in chips on other tabs. `reveal()` is called before a jump scrolls to it (expand your own containers). |
| `ref` | `id => '<key>:<id>'` | |
| `highlight` | `(refs, {scope?}) => void` | Adds `dm-lit` to those elements, `dm-lit-within` to every registered element that contains one, and `dm-dim` to any panel holding one. `[]` clears. A lit element's registered ancestors and everything inside it stay at full strength. `scope: 'tab'` lights only the refs on your own tab; the default `'all'` lights every tab. |
| `clearHighlight` | `() => void` | |
| `hover` | `(node, enter, leave) => node` | Runs `enter` on mouseenter and focus, `leave` on mouseleave and blur. |
| `lights` | `(node, () => refs) => node` | `hover` that lights the refs and clears on leave. |
| `markQuestions` | `ids => void` | Marks the question cards with those ids on your tab (`dm-lit-q`); `[]` clears. |
| `jump` | `ref => void` | Switches tab, opens enclosing collapsibles, calls `reveal`, scrolls, flashes, updates the hash. |
| `question` | `(idOrQuestion, {open?, showTab?, compact?}) => Element` | Answerable question card: header (id, decision tag, fork tag, importance, status), body with decides, assumption, a state note (ruled out, settled or waiting, naming the question responsible), options with impact and changes, free-text field, "Lands on" chips, clear. A moot card is struck through; a waiting decision and a moot question cannot be answered (fields disabled) but can be read. Collapsed unless `open`. Hovering lights its targets; hovering an option lights that option's changes. |
| `questionList` | `(items, {groupBy?: 'none'\|'category', open?, groupsOpen?, filters?, showTab?, layout?: 'stack'\|'grid'}) => Element` | Cards for ids or question objects: decisions first, ordered by state (live, waiting, answered, settled, ruled out), then the assumptions in one collapsed "Assumptions" section (grouped by category when `groupBy: 'category'`, built on first open). `filters` adds All / Open / Decided for the decisions and a progress bar. |
| `questionStatus` | `idOrQuestion => {key, cls, text}` | `key` is `done` (answered), `open` (live decision), `waiting` ("Waits on X"), `settled` ("Settled by X: label"), `moot` ("Ruled out by X") or `assumed` ("Assuming X"); `cls` is `dm-status--<key>`. An assumption that waits still reads "Assuming X". |
| `statusPill` | `(idOrQuestion, {wrap?}) => Element` | Live `.dm-status` pill with that status, the same one question cards show, with the full text as its `title`. `wrap: true` lets a long "Assuming ..." wrap instead of being cut; use it wherever the pill is narrower than its text. |
| `forkImpact` | `(idOrQuestion, {pick?, chosen?, extra?}) => Element` | Just the selectable options with impact, tipping signal and change chips. Use inside your own cards or drawers. By default choosing an option answers the question; `pick(optionId)` and `chosen()` replace that, and `extra(option)` adds a node to each option. |
| `openQuestion` | `idOrQuestion => void` | Opens the question, expanded, in the drawer. |
| `refChip` | `ref => Element` | Button chip for one element; tab badge if on another tab; hover lights it, click jumps. Its label (the registered `label`) and dashed "not drawn" state are settled after every tab has rendered, so a chip may point at an element registered later or on a later tab. Always pass `label` to `registerElement`. |
| `refList` | `(refs, label) => Element \| null` | Labelled row of chips; `null` when empty. |
| `tabBadge` | `key => Element` | Small pill with the tab's title. |
| `collapsible` | `({title, meta?, actions?, open?, level?, variant?, body, id?, className?}) => Element` | Accessible disclosure (`h<level>` > button with `aria-expanded`). `variant`: `section` (default), `card`, `group`, `plain`. `body` is a node, or a function called on first open (lazy). `meta` is non-interactive, `actions` sit outside the button. Returned node has `dmSetOpen(bool)`. Elements inside a lazy body are not registered until first open, so do not make jump targets lazy. |
| `disclose` | `({toggle, body, node?, fill?}) => setOpen` | Wires `toggle` to show and hide `body`, keeping `aria-expanded` and `node`'s `dm-is-open` in step. `fill()` builds the body on first open. Returns `setOpen(bool)`. |
| `section` | `(title, ...children) => Element` | Drawer section with its small uppercase heading. |
| `facts` | `([term, value][]) => Element \| null` | `dl.dm-facts`; pairs with an empty value are dropped, `null` when none is left. |
| `bullets` | `(items, className?) => Element` | `ul.dm-bullets` of text. |
| `chosen` | `idOrQuestion => option \| undefined` | The resolved option. |
| `changedBy` | `refs => question[]` | Questions whose resolved option changes any of `refs`. |
| `changeList` | `questions => Element` | One button per question with the chosen option and its impact; opens the question. |
| `forkTip` | `question => Element` | Tooltip block for a fork: the question and each option's tipping signal. The resolved option is marked "(chosen)"; while unresolved the default is marked "(assumed)". |
| `tipOptions` | `(question, option => node) => Element` | The option list `forkTip` uses, with your own detail per option. |
| `openBadge` | `(node, decisions) => number` | Fills `node` with "n open" or "decided" for those decisions, hides it when there are none, and returns the open count. |
| `plural`, `unique`, `capital`, `motion` | | `plural(n, one, many?)`; de-duplicate a list; capitalise the first letter; `'auto'` under reduced motion, else `'smooth'`. |
| `drawer` | `{open({title, kicker?, body, onClose?, key?}), close(), isOpen(key?)}` | One right-side panel for detail. Non-modal: the tab stays visible and can still be lit. Escape and the close button close it; focus returns to the opener. Opening replaces the current content and runs the previous `onClose`. `key` lets you test what is showing. Closing empties it once it has slid away. |
| `tooltip` | `{show(anchor, content), hide(), attach(anchor, () => content)}` | Hover card positioned beside `anchor`: an element, or a point `{x, y}` in viewport coordinates (pass the pointer position for an SVG line, whose bounding box is misleading). A point tooltip hides on scroll. `content` is a node or a string. Not interactive: put anything clickable in the drawer. |
| `progress` | `(items, {label?}) => Element` | Live bar and "n of m decided" over the **decisions** among the items; resolved means answered, settled or ruled out. Hidden when the items hold no decision. |
| `assumptionLedger` | `({items?, open?, title?}) => Element` | Collapsed, searchable list of assumptions (all of them, or those among `items`) grouped by home tab, one line each with the assumed answer; a row expands into the normal question card to override it. Overridden ones are tagged. |
| `guide` | `{card()}` | `card()` is the live "Start here" / "Up next" card that opens the guided flow. |
| `emptyState` | `({title, body?, iconName?, children?}) => Element` | |
| `tabHeader` | `({title, lede?, aside?}) => Element` | Standard tab heading. |
| `onShow` | `fn => void` | Called each time this tab becomes active. |

`ctx.questions`:

| Member | Returns |
|---|---|
| `get(id)` | Question or `undefined`. Normalised: `kind`, `importance`, `options`, `targets` always present; `tab` is the home tab key. |
| `all()` | Every question, in tab order then file order. |
| `resolve(idOrQuestion)` | Question. |
| `forTab(key)` | Questions declared in that tab's file. |
| `targeting(ref)` | Questions whose `targets` include `ref`. |
| `changing(ref)` | Questions with an option whose `changes` include `ref`. |
| `firstRank(id)` | Position in `map.json` `first`, else `Infinity`. |
| `position(id)` | File-order position, else `Infinity`. |
| `ranked(items?)` | Static order: decisions before assumptions, then `map.json` `first` order, importance (high first), forks before questions, file order. The guided flow uses its own live ranking (see Ranking). |
| `decisions(items?)`, `assumptions(items?)` | The questions of that tier among `items` (ids or objects), or in the whole map. |
| `option(qid, oid)` | Option or `undefined`. |
| `categories`, `category(key)` | From `map.json`. |

`ctx.answers`:

| Member | Returns |
|---|---|
| `get(qid)` | `{choice, text, updated_at}`; an empty answer when none. |
| `set(qid, patch)` | Merges `{choice?, text?}`, stamps `updated_at`, saves, notifies. |
| `isAnswered(qid)` | Choice set, or text not blank. |
| `state(idOrQuestion)` | `{key}` with `key` one of `answered`, `moot`, `settled`, `waiting`, `live`, `assumed`; plus `by` (moot, settled), `choice` (settled) and `on` (waiting). |
| `resolved(qid)` | The user's choice, else the settling option, else `null`. Use it for "Chosen: X" labels and "changed by your answers". |
| `effective(qid)` | `resolved`, else the question's `default`, else `null`: what the design assumes now. Key every element that changes with an answer to this. |
| `isOpen(idOrQuestion)` | A decision that is live or waiting. Count these for "n open" and "blocked"; never count assumptions. |
| `isDone(idOrQuestion)` | Answered, settled or ruled out. |
| `isOverridden(idOrQuestion)` | An assumption the user answered. |
| `doc()` | The `answers.json` document. |

### Highlight and jump: an example

```js
const card = ctx.el('div', {class: 'data-model-table'}, table.label);
ctx.registerElement(table.id, card, {label: table.label, reveal: () => section.dmSetOpen(true)});
ctx.lights(card, () => ctx.questions.targeting(ctx.ref(table.id)).flatMap(q => q.targets));
const chips = ctx.refList(['summary:ledger', 'backend:ledger-db'], 'See also');
```

### Fork impact in your own card

```js
const fork = ctx.questions.get('D1');
ctx.drawer.open({title: 'Ledger store', body: ctx.el('div', {}, ctx.el('p', {}, store.what), ctx.forkImpact(fork))});
```

### Tooltip plus drawer, the Summary pattern

```js
ctx.tooltip.attach(node, () => ctx.el('div', {}, ctx.el('h3', {}, item.label), ctx.el('p', {}, item.what)));
node.addEventListener('click', () => ctx.drawer.open({title: item.label, body: detail(item), onClose: unpin}));
```

### Live state

```js
const badge = ctx.el('span', {class: 'stories-badge'});
ctx.live(badge, () => {
  const open = ctx.questions.decisions(qsOf(story)).filter(ctx.answers.isOpen).length;
  badge.textContent = open ? `${open} open` : 'decided';
});
```

Counting rule for every tab: per-element "n open" and "blocked" counts use
`ctx.answers.isOpen` (live or waiting decisions). Assumptions never block and
never count as open; a box whose questions are all assumptions shows no count.

## CSS

Use the tokens; never hard-code colours, so light and dark both work (dark
comes from `prefers-color-scheme`).

| Token | Use |
|---|---|
| `--dm-bg` `--dm-surface` `--dm-surface-2` `--dm-surface-3` | Page, cards, subtle fills, wells |
| `--dm-ink` `--dm-ink-2` `--dm-muted` `--dm-faint` | Text, strongest to weakest |
| `--dm-line` `--dm-line-strong` `--dm-edge` | Borders, stronger borders, diagram lines |
| `--dm-accent` `--dm-accent-ink` `--dm-accent-soft` | Primary button and its text; neutral selection fill |
| `--dm-focus` `--dm-ring` | Focus outline; selection and highlight ring |
| `--dm-fork` `--dm-fork-soft` | Fork |
| `--dm-con` `--dm-con-soft` | Constraint |
| `--dm-open` `--dm-open-soft` | Open question |
| `--dm-plg` `--dm-plg-soft` | Growth loop |
| `--dm-ok` `--dm-ok-soft` `--dm-warn` `--dm-danger` `--dm-danger-soft` | Status |
| `--dm-shadow-1` `--dm-shadow-2` `--dm-shadow-3` | Resting, hover and tooltip, drawer |
| `--dm-r-s` `--dm-r-m` `--dm-r-l` `--dm-r-pill` | 6, 10, 14 px, pill |
| `--dm-s1` ... `--dm-s7` | 4, 8, 12, 16, 24, 32, 48 px |
| `--dm-text-xs` `-s` `-m` `-l` `-xl` `-2xl` | 11, 12.5, 14, 16, 20, 26 px |
| `--dm-font` `--dm-mono` | System sans and mono stacks |
| `--dm-ease` `--dm-fast` `--dm-med` | Easing, 120 ms, 200 ms |

Class conventions:

- Shared classes start `dm-`. Do not restyle them from a tab file.
- A tab's classes start with its key: `summary-`, `backend-`, `data-model-`,
  `stories-`, `operations-`, `agents-`.
- Each tab root is `.dm-tab-root[data-tab="<key>"]`; each panel is
  `.dm-panel[data-tab="<key>"]`.
- State: `.dm-is-open`, `.dm-is-chosen`, `.dm-is-answered`. Highlight:
  `.dm-lit` on lit elements, `.dm-lit-within` on registered elements that
  contain a lit one, and `.dm-dim` on their panel. The default style fades
  every other registered element to 30 %, once: an element inside a faded one
  is not faded again, and nothing inside a lit element fades. Nesting
  registered elements (a table and its columns) needs no workaround. Add your
  own rule if an element needs a different lit look, as `.summary-node.dm-lit`
  does.
- `.dm-sr-only` hides text visually and keeps it for screen readers (table
  captions, the word behind a symbol).
- Reusable visuals: `.dm-button` (`--primary`, `--quiet`), `.dm-icon-button`,
  `.dm-link`, `.dm-tag` (`--fork`, `--constraint`, `--open`, `--plg`),
  `.dm-tab-badge`, `.dm-status` (`--done`, `--assumed`, `--open`, `--waiting`,
  `--settled`, `--moot`), `.dm-tag--decision`, `.dm-tag--override`,
  `.dm-q-label` (small uppercase label), `.dm-drawer-section` (a titled block in
  a drawer body), `.dm-empty`.
- Layout should hold from laptop widths down to about 900 px. Wide diagrams
  scroll horizontally inside their own container, not the page.
- Respect `prefers-reduced-motion`; core already zeroes transition durations.

## Adding a tab's data

1. Write `references/tabs/<key>.md`: the schema of `<key>.json`, what each
   element is, and which ids it registers.
2. Add `<key>.json` to the example map in `templates/examples/venmo/`.
3. Build `templates/design-map/tabs/<key>.js` and `.css`, replacing the stub.
4. Add a validator to `TAB_VALIDATORS` and tests.
5. Render the example, run the tests, read the output.

Questions in your file can target any tab, and options can change elements
anywhere. Prefer pointing at the Summary box a detail belongs to, so the
Summary stays the index of the whole design.
