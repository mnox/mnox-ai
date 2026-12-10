# Forks

A fork is a decision with real alternatives where choosing wrong is expensive
to undo. This file is a lookup table. The map ranks forks for the specific
problem; it never lists them in this order.

## Catalogue

Most forks here are concerns in the registry vendored with this skill
(`references/registry/index.md`). For those, the registry holds the options
(positions), the signals that tip each one, what each costs, its exit cost and
the hedges between them: read them with `python3 scripts/concerns.py --concern
<id>` instead of restating them. This table keeps the fork names the dependency
chains and ranking below use, and the two forks the registry does not cover.

| # | Fork | Registry concern | Options in brief |
|---|---|---|---|
| 1 | Consistency, per component | `consistency-model`; `conserved-quantities` for money, stock and quotas | Strong, or eventual, per read path |
| 2 | Tenancy | `tenant-isolation` | Silo per tenant, shared pool, or a mix |
| 3 | Service boundaries | `service-boundaries` | One deployable, modules in one, or several services |
| 4 | Datastore | `storage-model` | Relational, or non-relational |
| 5 | Partition key | `data-growth`, `hot-keys` | Hash or range; by tenant, user, time or entity |
| 6 | Sync or async | `response-boundary` | Finish in the request, or acknowledge and finish later |
| 7 | Queue or event stream | none: below | Work queue, or append-only log |
| 8 | Delivery semantics | `delivery-semantics` | At most once, at least once with idempotent handlers, effectively once |
| 9 | Multi-step coordination | `execution-shape` | Central orchestrator, or services reacting to events |
| 10 | Workflow state | `durable-state` | Durable workflow engine, or hand-rolled state and retries |
| 11 | Cross-service invariants | `cross-service-consistency` | One database, two-phase commit, or saga with compensation |
| 12 | Contention | `concurrent-writes`; `conserved-quantities` for scarce quantities | Version check, lock, or reservation |
| 13 | Client updates | `realtime-updates` | Polling, server push, or live collaboration |
| 14 | Fan-out | `fan-out-load` | On write, on read, or hybrid |
| 15 | Caching | `cache-staleness` | No cache, expiry, invalidation, or precompute |
| 16 | Processing | `execution-shape` | Batch, or stream |
| 17 | State model | `history-model`, `read-model-shape` | Current state, separate read models, or event sourcing |
| 18 | Availability topology | `availability-target`, `geo-distribution` | Single region, standby, or active in several |
| 19 | Large payloads | `large-binary-content` | Through the application, or direct to blob storage |
| 20 | Configuration model | `extensibility` | Fixed behaviour, settings, or customer-defined rules |
| 21 | Build or buy | none: below | Own it, or use a managed service or vendor |

The two the registry lacks:

- **Queue or event stream (7).** Commands, routing and priorities lean queue;
  replay, several independent consumers and very high ordered volume lean
  stream. A queue gives no replay and one logical consumer; a stream gives no
  per-message priority and ordering only within a partition. The registry
  touches it in the `execution-shape` hedge between `choreographed` and
  `streaming`.
- **Build or buy (21).** Whether the part is the product's differentiator, and
  team size. Build means operating it forever; buy means cost, limits and
  lock-in. Once bought, the dependency is `third-party-apis`.

Forks 20 and 21 are not drawn from the researched catalogues. They are here
because product-shaped problems reach them early.

Other trade-offs that show up as details more often than as forks: vertical or
horizontal scaling, normalised or denormalised data, REST or GraphQL or RPC,
stateful or stateless services.

## Dependency order

A fork higher in a chain constrains the ones below it. In the map, never rank a
fork above one it depends on.

- **Consistency (1) → datastore (4) → partition key (5).** Transactions do not
  cross partitions, so the key has to keep together whatever must change
  together.
- **Tenancy (2) → partition key (5)** and deployment topology. In a pooled
  model the tenant ID is the natural key.
- **Service boundaries (3) → cross-service invariants (11) → coordination (9,
  10).** A database per service is what makes sagas necessary.
- **Sync or async (6) → queue or stream (7) → delivery semantics (8).**
  At-least-once delivery forces idempotent consumers. Ordering needs a
  partition key, which loops back to 5 and to hot keys.
- **Read to write ratio → caching (15), fan-out (14), state model (17).** All
  three assume eventual consistency is acceptable on that path, so they sit
  below 1.
- **Client updates (13) → a stateful connection tier → publish and subscribe**,
  which reuses the broker chosen in 7.
- **Configuration model (20) → tenancy (2) and datastore (4)** when settings
  are read on every request.

A workable default sequence: 1 and 2, then 3, then 4 and 5, then 6 to 8, then 9
to 11, then the rest. The first three links of the list above are stated in the
sources. The remainder is synthesis.

The registry's `raises` are the finer-grained version of these chains, per
position: `python3 scripts/concerns.py --concern <id> <id> ...` lists, under
"Across these concerns", which of the given concerns raises which. Where the
two disagree for a given problem, the problem's own dependencies win.

## Ranking for a specific problem

Score each live fork High, Medium or Low on three things.

- **Reversibility.** One-way doors get decided slowly and first. Two-way doors
  get a default and a note. A change that needs a data migration, a new
  partition key, or a break in a public contract is one-way.
  A registry position's exit cost is a starting estimate: `high` is a one-way
  door, `low` a two-way one.
- **Blast radius.** Count the forks below it in the dependency chains.
- **Uncertainty.** How far the stated requirements are from settling it. A fork
  the prompt already decides is not a fork; it is an assumption.

Defer anything reversible until the moment that not deciding would remove an
option. Surface only the forks whose moment is now.

A fork earns a place in the top five if it is High on reversibility and at
least Medium on one other. If more than five qualify, the scope is too wide:
cut scope before cutting forks.

Order the forks that made the cut the same way a workbook orders its
decisions: never above one it depends on; then the fork whose answer settles,
rules out or unlocks the most below it; then the harder to reverse.

In a workbook each fork that passes the decision test is a question with
`"kind": "fork"` and `"tier": "decision"`, tagged with its registry concern in
`concerns`. The concern's positions become its options, the signals that tip a
position become that option's `when`, and the position's meaning and costs go
into its `impact`; `references/concerns.md` has the full mapping. The dependency chains above become
`depends`, and an option that fixes a lower fork outright gets `settles`. The
reversible defaults become assumptions (`"tier": "assumption"`) with a
`default` and an `assume` line. See "Decisions and assumptions" in
`references/questions.md`.

## Triggers

Use these in Step 4 to say which mechanisms the design needs, and on what
signal. Each names the registry concern whose positions decide its shape.

**Queue** (`backpressure`, `response-boundary`). Work that takes more than a few seconds. Bursty input that needs a
buffer. Producers and consumers that must scale or fail independently. Commands
that must not be lost. Bring retries, a dead-letter path and backpressure with
it. Not for a path with a strict synchronous latency target.

**Event stream** (`execution-shape`). A need to replay or re-read history. Several independent
consumers of the same facts. High-volume ordered data such as telemetry or
change capture. Event sourcing.

**Background jobs** (`response-boundary`). A request whose work outlives the request: encoding,
report generation, bulk import and export. Return a job ID and expose status.

**Scheduler** (`time-triggered-work`). Anything that happens because of time, not a request: reminders,
digests, expiry, billing cycles, retention sweeps, retries with delay. Ask how
many timers exist at once and how precisely they must fire. This trigger is a
practical addition and was not confirmed in the sources.

**Workflow engine** (`durable-state`). Several steps across services that must survive a crash.
Waits of hours or days. Human approval. Compensation on failure. A lot of state
and a lot of failure handling. Not needed for simple fire-and-forget flows.

**Hot key or skew** (`hot-keys`). Keys by date or first letter. One celebrity, one tenant or
one item taking most of the traffic. A per-partition throughput ceiling. The
usual fixes (hashing, key suffixes, splitting the heavy tenant out) trade
simple writes for scatter-gather reads. Shard when the arithmetic says so, not
before.

**Transactional outbox** (`delivery-semantics`). A service that must update its database and publish
an event about it, where losing either is unacceptable.

**Idempotency keys** (`delivery-semantics`). Any client or consumer that retries a call with side
effects.

**Connection tier** (`realtime-updates`). Server-initiated updates to many clients at once.

## Leans

When the user asks which way to go on a fork, answer in chat with:

- **Leans**: which option the known facts and signals point to.
- **Because**: the requirement or assumption doing the pointing.
- **Would flip if**: the change in requirements that reverses it.

Phrase the lean as a reading of the signals. If the lean rests on an
assumption the user has not confirmed, say so. The user makes the choice and
records it in the page.

Never write the lean into the files. The options stay neutral, so the record
shows the user's reasoning, not the agent's.
