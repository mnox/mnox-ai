# Backend tab

The Backend tab is the high-level backend overview: the services, stores,
caches, queues, streams, jobs, outside systems and platform that the design
needs, grouped into zones, with the stack decisions under them and the scale
numbers they rest on. It answers "what runs, where does state live, how does
work flow, and how big is it".

Shared shapes (questions, options, element refs, answers) are in
`references/map-format.md`. This file specifies `backend.json`.

## What goes on it

- **Components.** One box per backend responsibility, named in plain words:
  "Payments orchestrator", "Ledger database", "Event stream". A box is a
  responsibility, not a deployable; whether boxes deploy separately is itself
  a question (see the Venmo `BK1`).
- **Links.** Who calls, sends to, or reads and writes whom.
- **Stack decisions.** Language and runtime, primary database, cache,
  queue or stream, workflow, hosting, region topology, analytics, search:
  each one a fork with options and impact.
- **Scale assumptions.** The numbers the design rests on (load, storage
  growth, latency budgets, availability, hot spots), each tied to the
  question that would change it.
- **Questions** about volume, throughput, latency, consistency and stack.

Not on this tab: tables, columns, keys and index shapes (Data model), metrics,
alerts, CI and runbooks (Operations), personas and flows (Users & stories).
Product and vendor names are fine here when they are the choice being made,
but prefer the category ("managed partitioned log") in labels and put the
named product in an option when it matters.

### How many, and what makes a good one

- 20 to 35 components in 5 to 8 zones. Fewer than 15 usually misses the async
  side (outbox, queues, scheduler, batch jobs) or the outside parties; more
  than 40 stops reading at a glance.
- Order zones the way a request travels: edge, the synchronous core path,
  other product services, data stores, async and events, outside parties,
  platform.
- Every component earns its place with a `why` that names its trigger, in the
  vocabulary of `references/elements.md` ("retried calls with side effects",
  "several independent consumers need each event", "work driven by time").
- Every component says what happens `failure`: slow and down, and what the user
  sees. This is the line learners most often leave out.
- 8 to 12 stack decisions. Each is a real fork for this problem; skip ones
  with no credible alternative.
- 8 to 15 scale assumptions, 4 to 6 of them `headline`. Show the arithmetic in
  `basis` with powers of ten. Only include a number if a different answer to
  its question would change a box or a stack choice (see "Estimation" in
  `references/questions.md`).
- 10 to 18 questions of your own, prefixed `BK`. Reuse existing questions
  (for example a Summary scale question) through `fork`, `question` and
  `summary` instead of restating them. At most one or two are
  `"tier": "decision"` (where the ledger lives is the usual one); the rest are
  assumptions with a default. Give a stack question `depends` on the decision
  that makes it irrelevant (`{"question": "D1", "is": ["own"]}` for the ledger
  store), so it is ruled out rather than asked.

## backend.json

```json
{
  "lede": "Optional paragraph under the tab title.",
  "zones": [
    {"id": "z-money", "label": "Money path", "blurb": "Synchronous services a send passes through"}
  ],
  "components": [
    {"id": "ledger-db", "zone": "z-data", "type": "store", "kind": "fork", "fork": "BK3",
     "label": "Ledger database", "sub": "append-only entries, balances, outbox",
     "what": "Holds every ledger entry and the current balance per account.",
     "why": "The ledger is the record of truth for money, so it needs strong transactions.",
     "stack": "Managed relational database: one primary, a synchronous standby.",
     "scale": ["About 0.6 TB of entries a year at launch volume."],
     "failure": "Failover to the standby takes under a minute and loses nothing committed.",
     "summary": "summary:ledger"}
  ],
  "links": [
    {"from": "ledger-svc", "to": "ledger-db", "mode": "data", "label": "entries and outbox in one transaction"}
  ],
  "stack": [
    {"id": "stack-ledger-db", "area": "Primary database", "label": "Ledger store", "fork": "BK3",
     "why": "The one store where a wrong choice is a migration of customer money.",
     "affects": ["backend:ledger-db", "summary:ledger"]},
    {"id": "stack-keys", "area": "Keys and secrets", "label": "Key custody",
     "fixed": "Cloud key management with hardware-backed keys.",
     "note": "Partner bank due diligence requires it.",
     "affects": ["backend:object-store"]}
  ],
  "scale": [
    {"id": "sc-pay-avg", "kind": "load", "headline": true,
     "label": "Payments per second, average", "value": "~12/s",
     "basis": "One million payments a day / 86,400 seconds.",
     "question": "B1", "values": {"million": "~12/s", "tens_of_millions": "~120/s"},
     "affects": ["backend:pay-svc", "backend:ledger-svc"]}
  ],
  "questions": [
    {"id": "BK3", "category": "T", "kind": "fork", "importance": 5, "q": "...", "decides": "...",
     "default": "relational", "options": ["..."], "targets": ["backend:ledger-db"]}
  ]
}
```

Top level:

| Field | Required | Meaning |
|---|---|---|
| `lede` | no | Replaces the default paragraph under the tab title. |
| `zones` | yes | Bands of the diagram, top to bottom. |
| `components` | yes | The boxes. |
| `links` | no | Connections between components. |
| `stack` | no | Stack decisions, in display order. |
| `scale` | no | Scale assumptions, in display order. |
| `questions` | no | Shared question shape. Ids start with `BK`. |

Zone fields:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id; its ref is `backend:<id>`. Prefix `z-` to keep it apart from component ids. |
| `label` | yes | Band title. |
| `blurb` | no | One short line under the title. |

Component fields:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id; ref `backend:<id>`. |
| `zone` | yes | Id of its zone. A component with an unknown zone is not drawn. |
| `type` | yes | `service`, `store`, `cache`, `queue`, `stream`, `job`, `scheduler`, `external`, `infra`. Sets the icon. |
| `kind` | yes | `fork`, `constraint`, `open`, `plain`, exactly as on the Summary (see below). |
| `label` | yes | Box title. |
| `sub` | no | One short line under the label. Replaced by "Chosen: <option>" once its fork is answered. |
| `what` | yes | What it does, one or two sentences. |
| `why` | recommended | The trigger: why the design needs it. |
| `stack` | no | The working stack choice for this box, as an assumption. |
| `scale` | no | List of short scale notes for this box. |
| `failure` | recommended | What happens when it is slow or down, and what users see. |
| `fork` | fork | Id of a question with `"kind": "fork"` that this box splits on. Any tab's question. Only fork boxes. |
| `note` | constraint | What imposes the constraint. |
| `summary` | recommended | Ref of the Summary box this component details, e.g. `summary:ledger`. Questions that target that box also land on this component. |

Kinds, strongest first: `fork` (the box splits on an answer; carries `fork`),
`constraint` (something outside the team dictates behaviour; carries `note`),
`open` (exists either way but its shape depends on open decisions; a
question must target it or its `summary` box), `plain` (needed either way).

Link fields:

| Field | Required | Meaning |
|---|---|---|
| `from`, `to` | yes | Component ids. Direction is the direction of the call or the data. |
| `mode` | no | `sync` (a request waits on it, default), `async` (sent and handled later), `data` (reads or writes a store). Drawn solid, dashed and dotted. |
| `label` | no | A few words: "posts entries", "webhooks". |

Links have no `id`. Draw the ones that explain how work flows; leave out
links that every service has (to the platform, to the auth check).

Stack decision fields:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. Prefix `stack-`. |
| `area` | yes | The slot being filled: "Language and runtime", "Primary database", "Events", "Hosting". |
| `label` | yes | Short name of the decision. |
| `fork` | one of | Id of a question with at least two options (normally `"kind": "fork"`). The options, their `when`, `impact` and `changes` are the comparison; do not repeat them here. |
| `fixed` | one of | The mandated choice, when nothing is open. Pair it with `note` saying who mandates it. |
| `note` | no | What imposes a fixed choice. |
| `why` | recommended | One line: what this decision moves. |
| `affects` | recommended | Element refs the decision touches. |

Scale assumption fields:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. Prefix `sc-`. |
| `kind` | yes | `load`, `storage`, `latency`, `availability`, `hotspot`. |
| `label` | yes | What is measured: "Payments per second, peak". |
| `value` | yes | The working number, short: "~120/s", "p99 < 1 s", "0.6 TB/year". Must match `values[<question default>]` when both exist. |
| `basis` | recommended | The arithmetic or reasoning, in one or two sentences. |
| `question` | yes | Id of the question whose answer would change the number. Any tab's question. |
| `values` | no | Map of that question's option ids to the number each one gives. The tile then shows the number for the chosen option and marks it as moved. |
| `headline` | no | `true` to show it in the first row. If none is set, the first five are shown. |
| `hot` | no | `true` marks a hot spot (also implied by `kind: "hotspot"`). Components in `affects` get a hot-spot mark. |
| `affects` | recommended | Element refs that this number sizes. |

## Element ids

The tab registers every zone, component, stack decision and scale assumption
under its `id`. Ids must be unique across the file, including between those
four lists. Do not put other objects with an `id` inside them (options belong
in questions), or they become elements that are never drawn.

## Validation

The renderer's shared checks cover question shape, unique ids and every ref
field (`affects` included). `backend_issues` in `render_map.py` enforces the
rest:

Errors: `zones` or `components` not a list; a component missing `id`, `label`
or `what`; unknown `zone`, `type` or `kind`; a fork component without a fork
question, or `fork` on a non-fork component; a constraint without `note`; a
`summary` ref that does not resolve; a link whose ends are not components or
whose `mode` is unknown; a stack decision without `area` and `label`, or with
both or neither of `fork` and `fixed`, or whose `fork` question has fewer than
two options; a scale assumption without `label` and `value`, with an unknown
`kind`, an unknown `question`, or a `values` key that is not an option of that
question; any ref in `affects` that does not resolve.

Warnings: an `open` component that no question targets (directly or through
its `summary` box); a non-`infra` component with no links; empty `affects`; a
`value` that differs from `values` for the question's default option.

## What the tab renders

1. Header with progress on the tab's own decisions (hidden when it has none).
2. Scale assumptions: the headline tiles, then "All N assumptions" for the
   rest. Each tile shows the live number for the current answer, its kind,
   and the question it rests on with that question's status. Hover lights what
   it sizes; click opens the drawer with the arithmetic, a table of the number
   under each option, and the question to answer.
3. The diagram: one band per zone, boxes coloured by kind as on the Summary,
   with a type icon, a hot-spot mark, the open-decision count (live and waiting decisions only) and a dot when a
   chosen answer changed the box. Hover shows the gist, draws that box's
   connections and outlines its questions below; "Show all connections" draws
   every link faintly. Click pins the box and opens the drawer: what, why,
   stack (with its fork answerable), scale notes and tiles, failure
   behaviour, questions landing there, answers that changed it, connections,
   and the Summary box it details.
4. Stack decisions: a card per decision with its options as pills (dashed:
   assumed, solid: chosen), what it moves and what it affects. Click opens
   the options with impact and the free-text field.
5. Backend questions: decisions first by state, assumptions collapsed
   underneath by category.
6. Questions from other tabs this rests on (collapsed): forks and scale
   questions declared elsewhere that the tab's components and numbers use.
