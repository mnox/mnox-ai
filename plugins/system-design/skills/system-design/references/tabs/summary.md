# Summary tab

The Summary is the whole system on one canvas, with the unknowns drawn on it.
A box is coloured when a fork, a constraint or an open question attaches to it.
Hovering a box shows the gist; clicking pins it and opens the detail in the
drawer, where everything that lands on it can be answered. Below the canvas:
the forks in the road, the constraints, and every question in the map by
category.

Shared shapes (questions, options, element refs, answers) are in
`references/map-format.md`. This file specifies `summary.json`.

## What goes on it

It is a map of open decisions laid over a plausible shape of the system. It is
not the answer. Draw the boxes any sensible design would have, then mark where
the design is still undecided.

- 25 to 40 boxes. Fewer than 20 is usually missing the back office; more than
  40 no longer reads as the whole system at a glance.
- One box per responsibility, named in plain words. No product or vendor names.
- Include the people. Personas are the top row, internal staff included.
- Include the outside parties the system depends on as the bottom row.
- Include the control plane and back office. Group them with a `groups` entry.

## Box kinds

| Kind | Use when | Must carry |
|---|---|---|
| `fork` | The design splits depending on an answer | `fork`: the id of a question with `"kind": "fork"` |
| `constraint` | Something outside the team's control dictates behaviour here | `note` saying what imposes it |
| `open` | The box exists either way but its shape depends on open questions | at least one question whose `targets` include this box (warning otherwise) |
| `plain` | Needed either way and not in question | nothing extra |

A box takes the strongest kind that applies, in the order above. If more than
about a third of the boxes are forks, some of them are open questions. Add the
`plg` tag to any box the growth loop runs through.

A fork option's `when` completes "Tips this way when ...". It states a signal.
It does not recommend. Once the fork question is answered, the box shows
"Chosen: <option label>" in place of its `sub` line.

## summary.json

```json
{
  "columns": 6,
  "rows": ["People", "Entry", "Product services", "Money core", "Outside parties"],
  "groups": [{"label": "Back office", "col": 6, "fromRow": 2, "toRow": 4}],
  "nodes": [
    {"id": "sender", "row": 1, "label": "Sender", "sub": "pays a friend", "kind": "open",
     "what": "Someone paying another person.", "expects": "It feels instant."},
    {"id": "wallet", "row": 4, "col": 1, "label": "Wallet", "sub": "stored balance, or pass-through?",
     "kind": "fork", "fork": "S2", "what": "What a user can spend."},
    {"id": "processor", "row": 5, "col": 5, "label": "Card rails", "kind": "constraint",
     "what": "Moves money between banks.", "note": "Each rail sets its own cut-offs and return rules."}
  ],
  "edges": [{"from": "wallet", "to": "processor", "route": "riser", "via": "limits"}],
  "questions": [
    {"id": "S2", "category": "S", "tier": "decision", "kind": "fork", "importance": 5,
     "q": "...", "decides": "...", "default": "stored", "options": ["..."],
     "targets": ["summary:wallet"]}
  ]
}
```

Top level:

| Field | Required | Meaning |
|---|---|---|
| `columns` | no | Grid columns. Default 6. |
| `rows` | yes | Row labels, top to bottom. |
| `groups` | no | Dashed backdrops: `label`, `col`, `fromRow`, `toRow` (1-based, inclusive). |
| `nodes` | yes | The boxes. |
| `edges` | no | The lines. |
| `questions` | no | Shared question shape. Put the product-level questions here: scope, money and regulation, personas, correctness, scale, growth, configurability, stack and sneaky unknowns. In the Venmo example that is about half the map, and most of the map's decisions live here: scope, who holds the money, stored balance or pass-through, the ledger of record, verification, risk in the payment path. The rest are assumptions. The other tabs declare their own. |

Node fields:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id; its ref is `summary:<id>`. |
| `row` | yes | 1-based row. |
| `col`, `span` | see Layout | 1-based column and width in columns. |
| `label` | yes | Box title. |
| `sub` | no | One short line under the label stating the open point ("in scope?", "stored balance, or pass-through?"). |
| `kind` | yes | `fork`, `constraint`, `open`, `plain`. |
| `tags` | no | `["plg"]`. |
| `what` | yes | What the box is responsible for. |
| `expects` | no | For persona boxes: what that person needs from the system. |
| `note` | constraint | What imposes the constraint. Any box may carry one. |
| `fork` | fork | Id of the fork question this box splits on. Only fork boxes. |

Questions attach to boxes through their own `targets` (any tab's questions may
target a Summary box), not through a list on the node. A box's status line
counts the open decisions that target it ("2 open", or "decided" when every
one is answered, settled or ruled out); assumptions are not counted. A box changed by a chosen option (its `changes` include the box)
gets a dot.

Edge fields: `from`, `to` (node ids), `route`, and for `riser` a `via` node id
and optional `"side": "left"`.

## Layout

The canvas is a grid of `rows` by `columns`.

- A row where no box has a `col` is a **strip**: its boxes share the full width
  evenly. Use strips for people and, if they do not need to line up with
  anything, outside parties.
- In every other row each box has a `col` and an optional `span`. A row is
  either all strip or all placed. No two boxes share a cell.
- Order rows the way a request travels: people, entry, product services, the
  core, events, async workers, outside parties.
- Put the back office in the last column and group it.

Edges only run through the gutters between rows and columns, never across a
box. Each edge names its route:

| Route | Draws | Allowed when |
|---|---|---|
| `elbow` | Down from the source, across the gutter, down into the target | Target is in the next row |
| `drop` | Straight down into the target from a wide source above it | Target is in the next row and under the source's columns |
| `down` | Straight down from the source | Source sits inside the target's columns and every cell between them is empty |
| `h` | Horizontal between neighbours | Same row, both placed, nothing between them |
| `margin` | Out of the left side, down the left margin, into the target | Source is in column 1, target is lower |
| `riser` | Down to the gutter, across to the gap beside the `via` box, down that gap, into the target | Target is lower; `via` names a box whose right-hand gap is clear all the way down (`"side": "left"` uses its left-hand gap) |

To keep lines from crossing:

- Place a box directly above what it feeds in the next row whenever possible.
- When a box must reach two or more rows down, leave the cells below it empty
  and use `down`, or send it along one `riser` gap and keep that gap free of
  horizontal edges.
- A wide box (an event stream spanning several columns) should feed its
  consumers with `drop` edges from the row above them.
- Two edges may share a gutter segment. They should not cross a vertical edge.
- Not every relationship needs a line. Leave out the ones the hover text
  explains.

## Validation

Errors: duplicate node ids; missing `id`, `label` or `what`; unknown kind or
tag; row out of range; `col` plus `span` past the last column; a row mixing
strip and placed boxes; two boxes in one cell; a fork box without a fork
question, or `fork` on a non-fork box; a constraint without a `note`; edges
whose ends are not nodes, whose route is unknown, or that break the route rules
above; groups out of bounds.

Warnings: a box with no edges; an `open` box that no question targets.

Validation proves the lines avoid boxes. It cannot prove the picture reads
well: look at the rendered page.

## What the tab renders

1. Header with decision progress across the map, then the core "Start here"
   card (`ctx.guide.card()`): the top-ranked live decision with the `why`
   of its impact summary and what it unlocks, and a button that opens the guided flow. Once something is
   answered it reads "Up next"; when no decision is left it offers the
   assumptions ledger. Then the legend.
2. The canvas. Hover a box: a tooltip with what it is, the fork and its
   options, the constraint, and the questions landing there; its edges darken
   and its questions in the lists below are outlined. Click: pins the box and
   opens the drawer with the fork (answerable), the other questions landing
   there, the answers that changed it, and connected boxes. Click again or
   press Escape to release.
3. Decisions: every decision in the map as cards, ordered by state. An
   opened card has a collapsed "Why this matters" disclosure with the impact
   summary and the questions it unlocks, can settle or can rule out.
4. Constraints (collapsed): each constraint box and its note.
5. Assumptions (collapsed): the core assumptions ledger, searchable and
   grouped by tab, each row expanding into its card to override it.

Boxes show "n open" for live and waiting decisions that land on them, and
"decided" once those are answered, settled or ruled out; a box where only
assumptions land shows no count.

Hovering any question card lights the boxes it targets; hovering an option
lights the boxes it changes, and its chips list the elements on other tabs.
