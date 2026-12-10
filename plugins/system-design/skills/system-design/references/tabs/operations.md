# Operations tab

Operations is everything about running the system safely and proving it: the
domain events it emits and the webhooks it exposes, what must be audited and
which rules force it, how it is watched and who gets paged, what can go wrong
and what to do then, where the code needs the most protection, and how a change
reaches production.

Shared shapes (questions, options, element refs, answers) are in
`references/map-format.md`. This file specifies `operations.json`.

## What the tab renders

1. **Health overview.** One card per section that has data: headline counts,
   how many items are constraints, how many are blocked on open
   questions, and a bar showing that split. A click opens the section.
2. **Deploy pipeline.** The stages left to right with the gate that exits each
   one, the rollback rule, and the migration order. Stages and gates open in
   the drawer.
3. **Highest risks and what pages a person.** The five worst risks (severity
   times likelihood) and the alerts that page, most severe first. A click jumps
   to the row in its register.
4. **Sections**, collapsed: Events and webhooks, Audit and compliance,
   Observability, Risk and playbooks, Code protection, CI and delivery.
   Catalogues are filterable tables whose rows expand in place; the expanded
   row shows the detail, the refs, and the questions that decide the item,
   answerable there.
5. **Operations questions**: every question declared in this file, by
   category.

A section, or a block inside it, is omitted when its data is absent. An empty
`operations.json` (`{}`) renders the header and nothing else.

## Status of an item: constraint, open, settled

Every item below accepts three shared fields:

| Field | Meaning |
|---|---|
| `constraint` | One sentence naming what outside the team imposes this item: a law, a network rule, a partner contract. Marks it as a constraint. |
| `questions` | Ids of questions (from any tab) whose answers decide this item. Use it to point at questions declared elsewhere, such as the Summary's. |
| `refs` | Element refs (`summary:ledger`, `operations:pb-recon-break`) shown as "See also" chips. |

The questions linked to an item are its `questions` plus every question whose
`targets` include `operations:<item id>`. An item with any linked **decision**
still open (live or waiting) counts as **blocked**; once every linked decision
is answered, settled or ruled out it shows **settled**. Assumptions never
block an item.
An item can be a constraint and blocked at once: the rule is fixed, how we
meet it is not.

## operations.json

```json
{
  "events": [{"id": "ev-payment-completed", "name": "payment.completed", "producer": "Payments orchestrator",
              "consumers": ["Feed", "Notifications"], "key": "payment_id", "payload": ["payment_id", "amount"],
              "ordering": "Ordered per payment", "delivery": "At least once", "retention": "30 days", "audit": true}],
  "webhooks": {"policy": [{"id": "wh-signing", "label": "Signing", "rule": "..."}],
               "exposed": [{"id": "wh-payment-completed", "event": "ev-payment-completed", "audience": "Business accounts"}]},
  "audit": {"id": "audit-trail", "label": "Audit trail", "what": "...", "fields": [{"name": "actor", "why": "..."}],
            "immutability": "...", "retention": "...", "access": "...",
            "actions": [{"id": "au-ledger-adjustment", "action": "Manual ledger correction", "actor": "Finance", "control": "Two-person approval", "severity": "critical"}]},
  "regimes": [{"id": "reg-aml", "name": "Anti-money-laundering", "area": "Financial crime", "applies": "...", "forces": ["..."], "constraint": "..."}],
  "obligations": [{"id": "ob-sar", "regime": "reg-aml", "label": "Report suspicious activity on time", "forces": "...", "control": "...", "questions": ["M6"]}],
  "telemetry": [{"id": "tl-logs", "kind": "logs", "label": "Structured logs", "what": "...", "rules": ["..."], "retention": "30 days"}],
  "slos": [{"id": "slo-payment-success", "name": "Payment success", "sli": "...", "objective": "99.95%", "window": "28 days", "budget": "..."}],
  "dashboards": [{"id": "db-money-health", "name": "Money health", "audience": "On-call", "panels": ["..."]}],
  "alerts": [{"id": "al-ledger-imbalance", "name": "Ledger out of balance", "condition": "...", "severity": "critical",
              "route": "page", "pages": "Payments on-call", "playbook": "pb-ledger-imbalance", "slo": "slo-ledger-integrity"}],
  "risks": [{"id": "rk-double-spend", "failure": "...", "cause": "...", "blast": "...", "likelihood": "possible",
             "severity": "critical", "detection": "...", "mitigation": "...", "playbook": "pb-ledger-imbalance"}],
  "playbooks": [{"id": "pb-ledger-imbalance", "name": "Ledger out of balance", "trigger": "...", "owner": "...",
                 "steps": ["..."], "escalation": "...", "rollback": "..."}],
  "criticalPaths": [{"id": "cp-ledger", "name": "Ledger posting", "tier": "critical", "why": "...", "code": ["..."],
                     "owners": "Ledger team", "safeguards": [{"kind": "invariant", "text": "..."}]}],
  "ci": [{"id": "ci-migration-lint", "name": "Migration safety lint", "kind": "migration", "rule": "...", "blocking": true, "scope": "..."}],
  "pipeline": {"stages": [{"id": "st-canary", "name": "Canary", "what": "...", "steps": ["..."], "duration": "30 min",
                           "gate": {"id": "gate-canary", "label": "No regression against baseline", "kind": "metric", "detail": "..."}}],
               "migrations": [{"stage": "st-staging", "step": "Expand: add new columns"}],
               "rollback": "..."},
  "questions": [{"id": "OP1", "category": "D", "kind": "fork", "q": "...", "decides": "...", "options": ["..."], "targets": ["operations:audit-trail"]}]
}
```

Every top-level key is optional. Fields marked "yes" are required for the item
to render sensibly; optional fields are left out of the detail when absent.

### events

The domain event catalogue: facts the system publishes that other parts react
to. One entry per event type.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. Convention `ev-<name>`. |
| `name` | yes | The event type as code would name it: `payment.completed`. |
| `what` | no | One sentence: what happened in business terms. |
| `producer` | yes | The one component that emits it. Use the Summary box's label. |
| `consumers` | yes | Components that react to it. |
| `key` | yes | Partition or ordering key (`payment_id`, `account_id`). |
| `payload` | yes | Key payload fields. Ids, amounts, timestamps, reason codes. |
| `ordering` | yes | The ordering promise: "Ordered per account, gap-free sequence", "No order". |
| `delivery` | yes | At most once, at least once with deduplication on what, or effectively once and how. |
| `retention` | yes | How long it can be replayed. |
| `audit` | no | `true` if the event is evidence for audit or a regulator. |
| `pii` | no | `true` if the payload carries personal data. |

Filters: Audit, Personal data, Webhooks, Blocked.

### webhooks

Outbound webhooks: how events leave the system for customers or partners.

`webhooks.policy`: the delivery rules, shown as cards that open in the drawer.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `wh-<topic>`. |
| `label` | yes | Signing, Retries, Replay, Ordering and payload, Endpoint safety, Versioning. |
| `rule` | yes | The rule in one sentence. |
| `detail` | no | Why, and the edge it handles. |

`webhooks.exposed`: which events are offered as webhooks.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `wh-<event name>`. Must differ from the event's id. |
| `event` | yes | Id of an entry in `events`. |
| `audience` | yes | Who can subscribe. |
| `note` | no | What a receiver does with it. |

If the product offers no webhooks, leave `webhooks` out and say why in a
question (scope category) so the decision is visible.

### audit

One object describing the audit trail, plus the catalogue of audited actions.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id, usually `audit-trail`. |
| `label` | no | Default "Audit trail". |
| `what` | yes | What the trail covers, in one sentence. |
| `fields` | yes | The record shape: `{name, why}` for who, what, target, before and after, reason, approval, when, from where. No ids. |
| `immutability` | yes | How the record is made tamper-evident and append-only. |
| `retention` | yes | How long it is kept, and how deletion requests interact with it. |
| `access` | yes | Who can read it, and whether reads are themselves audited. |
| `actions` | yes | Audited actions, below. |

`audit.actions`:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `au-<topic>`. |
| `action` | yes | What was done, as a staff member or user would describe it. |
| `actor` | yes | Who does it. |
| `captures` | no | What the record must hold beyond the standard fields. |
| `control` | no | The control on the action itself: two-person approval, reason codes, step-up. |
| `severity` | yes | `critical`, `high`, `medium`, `low`: how bad an unaudited instance would be. |
| `retention` | no | Only if it differs from the trail's. |

### regimes

The regulations, standards and contractual rule sets that apply, shown as cards.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `reg-<topic>`. |
| `name` | yes | Plain name of the regime. Name the law or standard when it is well known; describe it generically when the jurisdiction is open. |
| `area` | yes | Licensing, Financial crime, Security, Payment rails, Consumer protection, Privacy, Reporting, Accessibility, Safety. |
| `applies` | yes | When and to whom it applies. State the condition, not a conclusion. |
| `forces` | yes | Two to four things it forces on the design. |
| `constraint` / `questions` | one of | A regime that certainly applies is a constraint. One whose applicability or detail depends on jurisdiction, licensing route or partners links the questions that settle it. |

### obligations

Each obligation a regime imposes, mapped to the control that satisfies it.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `ob-<topic>`. |
| `regime` | yes | Id of an entry in `regimes`. |
| `label` | yes | The obligation as an imperative: "Screen every counterparty". |
| `forces` | yes | What it forces on the design, concretely. |
| `control` | yes | The control that satisfies it, naming the mechanism. |
| `constraint` / `questions` | one of | Mark it a constraint, or link the open questions. Never leave an obligation with neither. |
| `refs` | yes | The controls: point at the events, audit actions, alerts, playbooks, CI rules and Summary boxes that implement it. |

Filters: Constraints, Open questions, Blocked.

### telemetry

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `tl-<kind>`. |
| `kind` | yes | `logs`, `metrics`, `traces`, `synthetics`. |
| `label` | yes | |
| `what` | yes | What is emitted and with which identifiers. |
| `rules` | no | Rules that keep it safe and useful: redaction, label cardinality, sampling. |
| `retention` | no | |

### slos

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `slo-<topic>`. |
| `name` | yes | |
| `sli` | yes | The indicator: what is counted, and what is excluded. |
| `objective` | yes | The target: `99.95%`, `99% under 2 s`, `100%`. |
| `window` | yes | `28 days`, `Quarter`, `Continuous`. |
| `budget` | no | What happens when the error budget is spent. |

Alerts that name the objective in `slo` are listed in its detail.

### dashboards

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `db-<topic>`. |
| `name` | yes | |
| `audience` | yes | Who looks at it. |
| `panels` | yes | Three to six panels, each a question the viewer answers at a glance. |

### alerts

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `al-<topic>`. |
| `name` | yes | Short, as it appears in the page. |
| `condition` | yes | The exact condition, with thresholds and durations. |
| `severity` | yes | `critical`, `high`, `medium`, `low`. |
| `route` | yes | `page` (wakes a person) or `ticket`. |
| `pages` | yes | Who receives it, in escalation order. |
| `playbook` | yes | Id of an entry in `playbooks`. An alert without a playbook is a validation smell. |
| `slo` | no | Id of the objective it protects. |

Filters: Pages a person, Critical, High, Blocked.

### risks

The failure-mode register. Sorted on the page by severity times likelihood.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `rk-<topic>`. |
| `failure` | yes | What goes wrong, as an outcome: "A payout is sent twice". |
| `cause` | yes | The mechanism that produces it. |
| `blast` | yes | Who and what is hurt, and how far it spreads. |
| `likelihood` | yes | `likely`, `possible`, `unlikely`, `rare`. |
| `severity` | yes | `critical`, `high`, `medium`, `low`. |
| `detection` | yes | How we find out, ideally an alert. |
| `mitigation` | yes | What prevents or limits it. |
| `playbook` | no | Id of the playbook used when it happens. |

### playbooks

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `pb-<topic>`. |
| `name` | yes | |
| `trigger` | yes | The alert or report that starts it. |
| `owner` | yes | The role that runs it. |
| `steps` | yes | Three to five first steps, in order, each an action. |
| `escalation` | yes | Who is pulled in, and when. |
| `rollback` | yes | How the triggering change is undone, or "Not applicable". |

The detail lists the alerts and risks that point at the playbook.

### criticalPaths

Where the code needs the most protection.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `cp-<topic>`. |
| `name` | yes | |
| `tier` | yes | `critical` or `high`. |
| `why` | yes | What a bug here costs. |
| `code` | no | The code areas it covers, named by responsibility. |
| `owners` | no | The owning team or role. |
| `safeguards` | yes | `{kind, text}` with `kind` one of `owners`, `review`, `invariant`, `property-test`, `reconciliation`, `flag`, `kill-switch`, `test`, `monitor`. |

### ci

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Convention `ci-<topic>`. |
| `name` | yes | |
| `kind` | yes | `check`, `review`, `tests`, `migration`, `secrets`, `dependencies`, `supply-chain`. |
| `rule` | yes | The rule as enforced. |
| `blocking` | yes | `true` if it blocks merge. |
| `scope` | no | What it applies to. |

Kinds with more than one rule get their own filter.

### pipeline

| Field | Required | Meaning |
|---|---|---|
| `stages` | yes | In order, left to right. Typically build, test, staging, canary, production. |
| `migrations` | no | Ordered `{stage, step}` showing how a schema change travels through the stages. |
| `rollback` | no | The rollback rule for code and schema, one or two sentences. |

Stage fields: `id` (convention `st-<name>`), `name`, `what`, `steps` (what
runs), `duration`, `gate`, optional `rollback` (overrides the pipeline's).

Gate fields: `id` (convention `gate-<stage>`), `label` (the condition to exit
the stage), `kind` (`auto`, `approval`, `metric`), `detail`. The last stage
usually has no gate.

### questions

Shared question shape. Prefix every id with `OP` (`OP1`, `OP2`, ...).
Operations questions are almost always `"tier": "assumption"`; give one
`depends` on the decision that makes it moot (whether the stored balance is a
prepaid account depends on `{"question": "S2", "is": ["stored"]}`). Use only
categories in `map.json`; operations questions usually belong to Correctness
and trust, Stack and delivery, Money and regulation, Sneaky unknowns or Design
forks. Target `operations:<id>` elements and the Summary box the item belongs
to. Do not redeclare a question another tab owns; link it from an item's
`questions` instead.

## Element ids

Every object with a string `id` is an element and is registered:

| Ref | Registered node | Jump opens |
|---|---|---|
| `operations:ev-*`, `au-*`, `ob-*`, `slo-*`, `al-*`, `rk-*`, `pb-*`, `cp-*`, `ci-*`, `wh-*` (exposed) | Catalogue row | The section and the row, clearing any filter that hides it |
| `operations:wh-*` (policy), `reg-*`, `tl-*`, `db-*` | Card | The section |
| `operations:audit-trail` | Audit card | The section |
| `operations:st-*`, `gate-*` | Pipeline stage or gate | Always visible |

Ids must be unique across the file. Objects without ids (`audit.fields`,
`safeguards`, `pipeline.migrations`) are not elements.

## Validation

`render_map.py` applies the shared checks (unique ids, question shape, every
`refs` entry and every id in an item's `questions`). `operations_issues`
enforces the rest as errors:

- `alerts[].playbook`, `alerts[].slo`, `risks[].playbook`,
  `webhooks.exposed[].event`, `obligations[].regime` and
  `pipeline.migrations[].stage` resolve;
- every obligation has a `constraint` or at least one linked question, and
  every regime a `constraint` or `questions`;
- every alert has a playbook, and every item has the fields marked "yes"
  above;
- `severity`, `likelihood`, `route`, telemetry and CI `kind`, critical-path
  `tier`, safeguard `kind` and gate `kind` use the listed values.

## Authoring guidance

The tab is a set of registers a reviewer can scan, not an essay. Each entry is
one specific thing with a name, an owner and a mechanism.

**Size.** For a product-sized design: 10 to 18 events, 3 to 6 exposed webhooks,
8 to 12 audited actions, 4 to 9 regimes, 12 to 20 obligations, 3 to 4 telemetry
entries, 5 to 8 objectives, 3 to 5 dashboards, 10 to 15 alerts, 10 to 16 risks,
as many playbooks as there are distinct paging situations, 5 to 9 critical
paths, 10 to 15 CI rules, 4 to 6 stages, and 6 to 12 questions. A small
internal tool needs a third of that.

**Events.** Name past-tense facts, not commands. Include the ones the back
office and compliance depend on (restrictions, policy changes, identity
decisions), not only the happy path. Every event with money or legal weight
has a stated key, ordering and delivery promise; "at least once" always says
what consumers dedupe on.

**Audit.** Cover every staff action that moves money, changes access or reveals
sensitive data, every configuration change on a decision path, and the user
actions a dispute will be argued over. Severity is the cost of the action going
unrecorded.

**Compliance.** Write what each rule forces on the design, not what the law
says. Mark something a constraint only when it applies regardless of the open
answers. When applicability or a number depends on jurisdiction, licensing
route or a contract, link a question instead of asserting a specific: this is
design guidance, not legal advice, and the page says so. Map every obligation
to a control that exists elsewhere in the file, and link it in `refs`.

**Domains with little or no regulation.** Keep the regimes that still apply to
almost everyone: privacy and data protection, security of personal data,
breach notification, accessibility, and the contractual rules of any payment,
app store or cloud provider used. Add sector rules only on a trigger (health
data, children, payments, employment, safety). If nothing beyond privacy
applies, say so with one open question asking where users are and what data is
held, and spend the effort on audit, risks and delivery instead.

**Observability.** Objectives measure what users feel and what the business
must never get wrong; correctness invariants (ledger balance, double sends) get
a 100% objective and a critical alert. Alerts page only for things a person
must act on within the hour; everything else is a ticket. Every alert names a
playbook.

**Risks.** A good risk names a mechanism ("retry after a timeout reuses no
reference"), not a category ("network issues"). Blast radius says who loses
what. Detection names an alert or a check that exists in the file.

**Playbooks.** First steps are actions an on-call person can take cold, in
order, starting with containment. Escalation names roles and times. Rollback
says what is undone and what is never undone (schemas, money).

**Critical paths.** Pick the code where one bug is money, data or trust lost:
the record of truth, idempotency, state machines, external money boundaries,
authentication, configuration that applies to everyone, staff power tools.
Each needs at least one safeguard that is not a review: an invariant, a
property test, a reconciliation or a switch.

**CI and delivery.** Make migration safety explicit: lint, rehearsal, and the
expand-migrate-contract order through the stages. State where people approve
and where metrics decide. The rollback rule must be true for every stage.

**Questions.** Ask what the operations shape depends on and the learner can
decide: on-call model, objective targets, rollout method, approval
requirements, kill-switch authority, replay horizon, what a reconciliation
break stops. Link the Summary's existing questions from items rather than
asking them again.
