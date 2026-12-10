# Design map: {{system}}

## 1. Frame

{{One paragraph restating the system in plain terms.}}

- **Shape**: {{product | infrastructure component | data pipeline | internal platform}}
- **Customer model**: {{consumer | B2B multi-tenant | internal}}
- **Distinctive part**: {{the one thing that makes this problem hard}}
- **In scope**: {{two or three core capabilities}}
- **Out of scope**: {{what a reasonable person might expect and will not get}}

## 2. Questions

| # | Question | What the answer flips | Answer or default |
|---|---|---|---|
| 1 | {{question}} | {{decision}} | {{answer, or "default: ..."}} |

## 3. Assumptions ledger

| Assumption | Value | Source | Confirm with |
|---|---|---|---|
| {{e.g. daily active users}} | {{number}} | {{stated | assumed, to confirm | derived}} | {{owner of the answer, or blank}} |

## 4. Forks, in the order to resolve them

### Fork 1: {{name}}

- **Concern**: {{registry concern id, or "none: specific to this problem"}}
- **Why first**: {{reversibility / blast radius / uncertainty, in a sentence}}
- **Options**: {{A}} | {{B}} | {{C}}
- **Tips toward A when**: {{signal}}
- **Tips toward B when**: {{signal}}
- **Cost of choosing wrong**: {{what it takes to undo}}
- **Constrains**: {{later forks and elements}}
- **Keeping both doors open**: {{yes | partly | no}}: {{the seam one design would need to serve both options, and what it costs now; or why no design serves both}}
- **Pulls against**: {{a registry tension this fork's likely answer walks into, with the other fork; or omit}}
- **Decision**: ______
- **Driven by**: ______
- **Would change if**: ______

{{Repeat for three to five forks.}}

## 5. Element inventory

Mechanisms triggered: {{queue | event stream | background jobs | scheduler | workflow engine | none}}, on {{signal for each}}.
Scale concerns triggered: {{hot keys | fan-out | large payloads | bursts | none}}, on {{signal for each}}.

| Area | Verdict | Why |
|---|---|---|
| A. Framing | {{core}} | {{reason}} |
| B. Product surface | {{core / likely / skip}} | {{reason}} |
| C. Control plane and tenancy | | |
| D. Billing and metering | | |
| E. Data | | |
| F. Interfaces | | |
| G. Async and eventing | | |
| H. Security and compliance | | |
| I. Reliability and scale | | |
| J. Operations | | |
| K. Delivery and rollout | | |
| L. Cost | | |

### {{Area in play}}

| Element | In play because | Open question | Answer |
|---|---|---|---|
| {{element}} | {{trigger that fired}} | {{question}} | ______ |

{{Repeat for each core and likely area.}}

## 6. Reversible defaults

Decide these quickly and move on. Each can be changed later without a
migration.

| Decision | Default | Why it can wait |
|---|---|---|
| {{decision}} | {{default}} | {{reason}} |

## 7. Work order

1. Resolve forks 1 to {{n}}, in order.
2. Name the core entities.
3. Sketch the interface, one call per core capability.
4. Draw the simplest end-to-end design that meets the functional requirements.
5. Fill the `core` elements.
6. Deep dives.
7. Fill the `likely` elements.
8. Wrap up: bottlenecks, failure modes, what you would watch in production.

## 8. Deep-dive candidates

1. {{The distinctive part}}: {{the question to answer}}
2. {{Second}}: {{question}}
3. {{Third}}: {{question}}

## 9. Before review

- Every assumption marked "to confirm" has an owner or is listed for the user.
- Every fork has a decision and the requirement that drove it, or is marked open.
- Every `core` area has elements and answers.
- The tensions the likely answers walk into are named.
- The hardest choice to reverse is named, with what it locks in.
