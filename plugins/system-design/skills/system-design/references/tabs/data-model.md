# Data model tab

The Data model tab is the schema behind the design. It opens on an
entity-relationship diagram: tables as boxes grouped by domain, with
relationship lines in crow's-foot notation. Each box shows the table's key
columns. From there the reader can switch the whole diagram to names only or
to every column, or click a table to see its full definition in the drawer:
every column with type, nullability, default and check, plus indexes,
constraints, invariants and alternatives.

The schema is not fixed. Tables and columns can depend on answers to
questions anywhere in the map, and they change on the page as those questions
are answered.

Shared shapes (questions, options, element refs, answers) are in
`references/map-format.md`. This file specifies `data-model.json`.

## What goes in it

Write the schema a senior engineer would put up for review: complete enough to
build from, with every open decision marked.

- **Every table the design needs.** That includes the back office and the
  plumbing: staff users, audit log, idempotency keys, outbox, reconciliation,
  notifications, settings. A product of Venmo's size has 35 to 45 tables.
  Fewer than 20 usually means the back office is missing.
- **Every column.** Use real names, logical types, nullability, defaults and
  checks. A column the reader would have to guess is a gap.
- **Indexes that serve a stated read**, each with a `why`. Partial indexes for
  queues ("open cases by deadline") and unique indexes for idempotency and
  dedupe are the interesting ones. The primary key's own index is implied, so
  leave it out.
- **Invariants** that the database cannot enforce alone, such as "entries sum
  to zero per transaction" or "status moves only along allowed transitions".
- **Volume, partitioning and retention** on the big tables.
- **Open decisions, in two weights.** If a choice changes the design across
  tables (money representation, key type, how balances are kept, partitioning,
  fan-out), make it a shared question: a `DM` fork in `questions`, with options
  whose `changes` name the tables and columns it reshapes. If a choice is local
  to one column or table and changes nothing else (citext against a
  lower()-index, jsonb scope against typed columns), add it as an
  `alternatives` entry on that column or table instead.
- **Answers elsewhere.** If a table only exists under some answer to a
  question on another tab (requests only if requests are in scope, a claims
  table only if non-users can be paid), say so with `requires`. If an answer
  only changes a column's type, default, nullability or check, use `variants`.

### Naming and types

- Table names are plural `snake_case` nouns (`payments`, `ledger_entries`).
  Join tables name both sides or the relationship (`friendships`).
- Column names are `snake_case`. Foreign keys are `<thing>_id`, and timestamps
  are `<event>_at`.
- Types are PostgreSQL-flavoured and generic: `uuid`, `bigint`, `integer`,
  `smallint`, `numeric(p,s)`, `text`, `citext`, `char(n)`, `boolean`, `date`,
  `timestamptz`, `jsonb`, `bytea`, `inet`, `text[]`. Set `dialect` if the
  design targets something else, and translate the types.
- Columns are NOT NULL unless `"null": true` is set. Null means not known yet.
  It never stands in for false or zero.
- Money is never floating point. Keys and money go through shared types (see
  `types`), so the decision about them lives in one place.
- Status values are `text` with a `check` listing them, unless the design's
  enum question decides otherwise.
- Personal data sits in as few tables as possible and is marked `"pii": true`.

## data-model.json

```json
{
  "dialect": "PostgreSQL 18",
  "columns": 6,
  "view": "keys",
  "groups": [{"id": "g-ledger", "label": "Ledger", "what": "Double-entry record of where every cent is."}],
  "types": [
    {"id": "type-amount", "name": "amount", "base": "bigint", "question": "DM2",
     "by": {"minor": "bigint", "decimal": "numeric(19,4)"}, "what": "Every money amount."}
  ],
  "conventions": [
    {"id": "conv-money", "label": "Money", "rule": "Amounts are @amount with a char(3) currency beside them.", "question": "DM2"}
  ],
  "tables": [
    {"id": "ledger_accounts", "group": "g-ledger", "col": 1, "row": 4,
     "what": "Every account money can sit in.",
     "columns": [
       {"id": "ledger_accounts.id", "name": "id", "type": "@id", "pk": true},
       {"id": "ledger_accounts.kind", "name": "kind", "type": "text", "key": true, "check": "kind in ('user_available', 'fee_revenue')"}
     ]},
    {"id": "account_balances", "group": "g-ledger", "col": 1, "row": 5, "fork": "DM3",
     "requires": {"question": "S2", "options": ["stored"]},
     "what": "Cached balance per account, updated with its entries.",
     "columns": [
       {"id": "account_balances.account_id", "name": "account_id", "type": "@id", "pk": true,
        "ref": "ledger_accounts.id", "side": "left"},
       {"id": "account_balances.available", "name": "available", "type": "@amount", "key": true,
        "generated": "posted - held"}
     ],
     "indexes": [],
     "invariants": ["available >= 0 unless the account allows negative balances."]}
  ],
  "questions": [{"id": "DM3", "category": "D", "kind": "fork", "q": "...", "decides": "...", "options": ["..."]}]
}
```

### Top level

| Field | Required | Meaning |
|---|---|---|
| `dialect` | no | Shown in the toolbar. Default assumption is PostgreSQL. |
| `columns` | no | Diagram grid columns. Default: the largest table `col`. |
| `view` | no | Initial diagram view: `names`, `keys` (default) or `all`. |
| `groups` | yes | Domains: `id`, `label`, optional `what`. |
| `types` | no | Shared column types that a decision controls. |
| `conventions` | no | Schema-wide rules: `id`, `label`, `rule`, optional `question`. |
| `tables` | yes | The tables. |
| `questions` | no | Shared question shape. Ids start with `DM`. |

### Shared types

A column whose `type` is `@<name>` uses the shared type with that `name`.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id (`type-amount`). |
| `name` | yes | Referenced as `@name` by columns. |
| `base` | yes | The SQL type while no option of `question` applies. |
| `default` | no | Default for primary-key columns of this type that set none and have no `ref`. |
| `question` | no | Question whose answer picks the type. |
| `by` | with `question` | Option id to either a SQL type string or `{"sql", "default"}`. |
| `what` | no | What the type is used for. |

The answer if given, else the question's `default`, picks the entry from
`by`. The diagram and drawer always show the resolved SQL type.

### Tables

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | The table name, which is also its element id: `data-model:payments`. |
| `group` | yes | A group id. |
| `col`, `row` | yes | 1-based cell in the diagram grid. See Layout. |
| `what` | yes | One or two sentences: what one row is and why the table exists. |
| `columns` | yes | The columns, in DDL order. |
| `fork` | no | Id of a fork question that reshapes this table. The box is drawn as a fork. |
| `requires` | no | The table exists only under some answers. See Conditions. |
| `shapedBy` | no | Ids of other questions that shape the table without targeting it. |
| `note` | no | A constraint imposed from outside (regulation, a partner's file format). Drawn as a constraint. |
| `rows` | no | Expected volume, with the scale question it comes from. |
| `partition` | no | Partitioning scheme and its consequences for keys. |
| `retention` | no | How long rows live and what removes them. |
| `variants` | no | Answer-dependent overrides of `rows`, `partition` and `retention`. |
| `indexes` | no | `{name, columns, unique?, where?, using?, why}`. `columns` are strings and may carry `desc` or an expression. |
| `checks` | no | Table-level checks: `{name, expr, why}`. |
| `invariants` | no | Sentences the design must uphold. |
| `alternatives` | no | Local alternatives: `{label, impact}`. |
| `see` | no | Element refs shown as "See also", normally Summary boxes. |

### Columns

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | `<table id>.<column name>`. Its element ref is `data-model:payments.amount`. |
| `name` | yes | Column name. |
| `type` | yes | SQL type, or `@<shared type>`. |
| `null` | no | `true` if nullable. Default NOT NULL. |
| `pk` | no | Part of the primary key. Several columns with `pk` make a composite key. |
| `unique` | no | Unique on its own. Multi-column uniqueness goes in `indexes`. |
| `key` | no | Show this column in the compact (`keys`) view although it is not a key. Use it for the two or three columns that say what the table is about: amount, status, kind. |
| `default` | no | SQL default expression, as text: `"now()"`, `"'pending'"`, `"0"`. |
| `check` | no | Column check expression. |
| `generated` | no | Expression for a stored generated column. |
| `pii` | no | `true` for personal data. |
| `note` | no | Why the column exists or how it is used. One sentence. |
| `ref` | no | Foreign key: the id of the referenced column (`users.id`). Draws a relationship. |
| `line` | no | `false` draws the foreign key as a label (`→ users`) instead of a line. |
| `side` | no | `left` or `right`: which side of a same-column table the line runs on. Default `right`. |
| `via` | no | Row-gutter number for a line that crosses columns. See Layout. |
| `onDelete` | no | `cascade`, `set null`, and so on. Omit for the default RESTRICT. |
| `requires` | no | The column exists only under some answers. |
| `variants` | no | Answer-dependent overrides of `type`, `null`, `default`, `check`, `note`. |
| `shapedBy` | no | Ids of questions that shape this column. |
| `alternatives` | no | Local alternatives: `{label, impact}`. |

Relationship cardinality comes from the columns, so it is never written by
hand. The referencing side is "many", or "one" if the foreign key is unique or
is the whole primary key. The referenced side is "exactly one" if the foreign
key is NOT NULL and "zero or one" if it is nullable.

### Conditions

`requires` is `{"question": "S5", "options": ["requests", "scheduled"]}` or a
list of those, all of which must hold. The table or column is:

- **kept** when every listed question is answered with a listed option;
- **assumed** (dashed) when it holds only through a question's `default`;
- **dropped** (hatched, struck through, lines dashed) when an answer or default
  falls outside the options.

Dropped items stay on the diagram so the reader sees what the answer removed.

`variants` is `{"question": "DM10", "by": {"app": {"type": "bytea"}}}`. The
answer, or else the default, picks the patch. Fields in the patch replace the
item's own; `null` clears one, for example `"check": null`. Write the item's
base fields for the default option and patch the others.

Use `requires` and `variants` for questions declared in any tab. Each question
they name appears in the drawer as an answerable card, and in "Answers
elsewhere that add, drop or reshape tables" below the diagram.

### Questions

Declare the schema's own decisions in `questions`, with ids `DM1`, `DM2` and
so on, and categories from `map.json`. Do not redeclare questions from other
tabs. Point at them with `fork`, `requires`, `variants` or `shapedBy`.

Schema questions are almost always `"tier": "assumption"` with a sound
`default`: key type, money representation and the like have a right answer an
interviewer accepts. Give them `depends` on the map-level decision that makes
them moot (where balances live depends on `{"question": "D1", "is": ["own"]}`).
`requires`, `variants` and shared types read the effective answer, so a
settled question reshapes tables exactly as a chosen one does.

Each option's `changes` should name the shared type, convention, tables and
columns it reshapes (`data-model:type-amount`, `data-model:ledger_entries.amount`),
plus the Summary box the change belongs to. Its `targets` should name the
tables and types where the question lands. A table "lands" a question when the
question targets the table or one of its columns, or when the table or column
names it through `fork`, `requires`, `variants`, `shapedBy` or a shared type.

Good data-model forks are hard to reverse once data exists: key type, money
representation, where balances live, partitioning, payment state model, feed
fan-out, deletion strategy, field encryption, and where the audit log lives.

## Layout

The diagram is a grid of `columns` by rows. Each table sits in one cell
(`col`, `row`). Between and around the cells are gutters: column gutters `0`
to `columns` (gutter `k` is to the right of column `k`), and row gutters `0`
to the last row (gutter `r` is below row `r`). Lines run only in gutters, so
**a line never crosses a table**. Gutters widen to fit the lines that use
them.

Groups are drawn as dashed backdrops around the bounding rectangle of their
tables' cells.

Routing is derived from the cells:

| Tables | Route |
|---|---|
| Same column | Out of the `side` (default right), along that column gutter, back in on the same side. Self-references loop the same way. |
| Neighbouring columns | Out of the facing sides, along the shared gutter. |
| Columns further apart | Out of the facing side into the nearest gutter, along a row gutter, down the gutter beside the target, and in. The row gutter is the one just above the target if it is lower, just below it if it is higher, and just below the row if both are in the same row. `via` overrides it. |

Lines leave at the foreign-key column's row and enter at the referenced
column's row; with names only, they meet the table headers.

Rules for a readable diagram:

1. **Cells are unique** and every row from 1 to the last holds at least one
   table.
2. **Group rectangles do not overlap.** No table may sit inside another
   group's bounding rectangle. Lay groups out as blocks: identity top left,
   the money core in the middle or below it, platform and back office along
   the bottom.
3. **Put a table next to what it references.** A child goes directly below or
   beside its parent in the same group. Prefer same-column and
   neighbouring-column lines, which use one gutter.
4. **Draw the relationships that explain the design, label the rest.** A
   table that nearly everything references, typically `users` and
   `staff_users`, gets `"line": false` on most foreign keys pointing at it.
   Long lines to far-away tables are usually better as labels too. Aim for
   20 to 35 lines in a 40-table schema.
5. **Balance the gutters.** When a column gutter carries more than four or five
   lines, move some same-column lines to the other `side` (column 1 can use
   the outer left gutter, the last column the outer right).
6. Six columns at 236 px fit a laptop. More columns scroll sideways inside
   the diagram.

## Element ids

The tab registers every table (`<table id>`), every column (`<table id>.<column
name>`), every group, every shared type and every convention. Indexes, checks
and alternatives have no ids. Refs such as `data-model:payments.amount` light
the column in the diagram, and jumping to one expands its table to show all
columns.

## Validation

`render_map.py` checks the shared rules: unique element ids, question shape,
and that refs (`targets`, `changes`, `see`) and question ids (`fork`,
`question`, `shapedBy`, `requires`, `variants`) name real things.
`data_model_issues` enforces the rest as errors:

- every table has `id`, `group` (a known group), `col` within `columns`, a
  `row` of at least 1, `what` and at least one column, and at least one `pk`
  column;
- column ids are `<table id>.<name>`, names are unique within a table, a `pk`
  column is not nullable;
- every `ref` names an existing column id; `side` is `left` or `right`; `via`
  is a whole number;
- `@` types name an entry in `types`;
- questions named by `fork` (a fork question), `requires`, `variants`,
  `shapedBy`, types and conventions exist, and every option id they list
  exists;
- no two tables share a cell, and no table sits inside another group's
  rectangle;
- `view` is `names`, `keys` or `all`; alternatives have `label` and `impact`.

It warns about a grid row with no table and a group with no table.

A foreign key whose `ref` names no column is drawn with no line and no label.

## What the tab renders

1. Header with this tab's decision progress (hidden when it has none).
2. Toolbar: the view switch (names / keys / all columns), "Fit width" (scales
   the diagram to the page width; "Actual size" switches back), counts, and the
   legend: fork, assumed, dropped, changed by an answer, column shaped by a
   question, column with alternatives, nullable (`text?`), and the crow's-foot
   marks.
3. The diagram. Each box shows its name, its tags (fork, `If S5`, constraint),
   its open-decision count (live and waiting decisions only), its chosen or settled fork option or why it was dropped, and
   its visible columns with key badges (PK, FK, PF, UQ), resolved types and
   markers. A footer expands or collapses that one table.
   - Hovering a table shows the gist and lights its lines and the questions
     that land on it.
   - Hovering a foreign-key column lights it, the referenced column and the
     line between them. Hovering a primary key lights every column that
     references it.
   - Hovering a line lights both ends and explains the cardinality.
   - Clicking a table or a column opens the drawer: what, volume,
     partitioning, retention, constraint, the conditions with their questions,
     the fork (answerable), every column (expandable to type, default, check,
     references, conditions, alternatives and the questions that shape it),
     indexes, checks and invariants, table alternatives, related tables, the
     other questions that land here, and the answers that changed it.
   - Keyboard: Tab reaches each table; the arrow keys move through its
     columns.
4. Schema decisions: this tab's decisions first by state, then its assumptions
   collapsed underneath by category.
5. Conventions and shared types: each shared type shows the SQL type it
   resolves to now. Hovering it lights every column that uses it.
6. All tables (collapsed): a searchable list, filterable by group. Searching
   also matches column names.
7. Answers elsewhere that add, drop or reshape tables (collapsed): every
   question from another tab that the schema depends on.
