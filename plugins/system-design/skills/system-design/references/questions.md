# Questions

For a text design map, the aim is three or four questions whose answers change
the architecture, and a written default for everything else. A workbook asks a
short, ordered sequence of decisions within a budget and states everything else
as an assumption (see "Decisions and assumptions"). Only Clarify produces the
full set. The same tests decide which questions are worth writing at all.

## The flip test

For a candidate question, write its two most plausible answers.

- If they lead to **different diagrams** (a different store, an added tier, a
  sync path becoming async), ask it.
- If they lead to the **same diagram with different numbers**, assume it.

Supporting checks:

- **Notional design test.** Picture the plainest design that could work: one
  service, one database. If it is not obvious how that design meets a
  requirement, the requirement is architecturally significant.
- **Trade-off point.** A question that pushes two qualities in opposite
  directions (consistency against availability, latency against cost) is worth
  more than one that touches a single quality.
- **Baseline hygiene does not count.** TLS, authentication and encryption at
  rest are assumed. Only ask about security when a workflow needs special
  design, such as running user-submitted code.
- **Extremes need a reason.** "Six nines" with no stated cost of downtime is
  not a requirement. Ask what an hour of downtime costs instead.
- **Ask for facts, derive the rest.** Ask daily users and actions per user.
  Derive requests per second and storage.

## Ranked categories

Ranked by how often the answer changes the design. The ranking and the "flips"
column are a synthesis; the sources list the questions more than they rank
them.

| # | Question | What the answer flips | Default if unanswered |
|---|---|---|---|
| 1 | Which two or three capabilities are the core, and what is out of scope? | Which components exist at all | The simplest useful version; list exclusions as non-goals |
| 2 | Per feature, if forced: correct or available? | Strongly consistent store and transactions, or replicated and eventually consistent | Strong for money, inventory and bookings; eventual for feeds, counts and search |
| 3 | Order of magnitude of users or data, and over what horizon? | One node, or partitioned from the start | Round up to a power of ten; state it |
| 4 | Read to write ratio, and is access skewed toward a few keys? | Caches and replicas, or a write-optimised log; hot-key handling | Read-heavy for consumer products; write-heavy for telemetry and logging |
| 5 | Which user-facing path has a latency target, and what is it? | Precompute or compute on read; sync or async | Interactive reads in the low hundreds of milliseconds; writes may acknowledge and finish later |
| 6 | How much data loss is tolerable? | Acknowledge after replication or a durable log, or best effort | None for user-created records; some for derived data and metrics |
| 7 | What does an hour of downtime cost? | Redundancy, failover and multi-zone spend | Single region, multi-zone, no cross-region failover |
| 8 | Is traffic steady or spiky? | Queue buffering, autoscaling, backpressure | Daily peaks of a few times the average; note any event-driven spikes |
| 9 | One customer or many, and how isolated must they be? | Shared, siloed or mixed tenancy; the whole control plane | Consumer: none. B2B: pooled, with tenant ID on every row |
| 10 | Does each customer configure behaviour, and who does the configuring? | Settings model, config store, admin surfaces, onboarding flow | B2B: yes, by a customer admin, self-service |
| 11 | One region or global? | CDN, multi-region replication, conflict handling, data residency | One region |
| 12 | Any regulatory or contractual obligations? | Residency, audit trail, deletion paths, isolation | None beyond ordinary privacy practice |
| 13 | What are the payloads: size, mutability, retention? | Blob store or database; immutable caching; tiering and expiry | Small structured records kept indefinitely; media immutable and stored as blobs |
| 14 | Client constraints: mobile, offline, low bandwidth? | Push or poll, sync protocol, payload design | Web and mobile on a reasonable connection, no offline mode |
| 15 | Fixed constraints: existing stack, team size, deadline? | Removes options outright | Greenfield, small team, common managed services available |

Real-time needs fall under 5 and 14. Questions 9 and 10 are the ones general
design frameworks leave out and real B2B systems are built around.

## Choosing the few

Walk the table top to bottom and stop at four that pass the flip test.
Usually:

- Question 1 almost always passes.
- Then take the question that touches the **distinctive part** of the problem
  (contention for booking, fan-out for feeds, ordering for messaging).
- Then take whichever of 2, 3 and 9 the prompt leaves most open.
- Fewer than four is fine. A well-specified prompt may need one.

Other ways to prioritise, usable as cross-checks:

- **Importance against difficulty.** Rate each quality scenario High, Medium or
  Low on business importance and on difficulty. High on both drives the design.
  Low on both will not change it.
- **Risk.** Phrase the worry as a failure ("a celebrity post stalls the feed
  for everyone") and ask about the ones with the highest likelihood times
  impact.
- **Fewest characteristics.** Choose the smallest set of quality attributes the
  system must be good at, then try to drop one more.

## Full clarification

The four-question limit is for starting a text map, and a workbook
asks only its budgeted decisions. Produce the whole set only when the user
explicitly asks for it: the complete list to take to a stakeholder, or scope,
constraints and requirements fully clarified. Nothing is asked interactively
and nothing is assumed: the output is the questions.

Organise by category, most consequential category first. Within a category,
order by how much of the design the answer moves. Give each question an ID (a
category letter and a number) and one line saying what it decides. A question
with no "decides" line is not worth asking.

Use these categories. Rename the second to fit the domain, and drop a category
only when it truly has nothing in it.

| Key | Category | What belongs in it |
|---|---|---|
| S | Scope | Which capabilities are the product, which adjacent features are in or out, the explicit non-goals |
| M | Domain rules and regulation | Who is legally responsible for what, jurisdictions, licences, mandated checks, reporting and retention duties. For payments this is money and licensing; for health, patient data; for marketplaces, liability between the sides |
| P | Personas | The launch customer, each distinct user type, internal staff roles, and what "done" means to each |
| C | Correctness and trust | What is final, what can be undone and by whom, behaviour on retries and partial failure, what must be exact and what may lag, disputes, privacy defaults |
| B | Business and scale | Size now and in three years, peaks, the largest single customer or transaction, financial exposure, the cost of downtime |
| G | Growth and PLG | The growth loop, the activation moment and how little is asked before it, where revenue comes from, incentives, what must be testable as an experiment, upgrade paths |
| K | Configurability | Which rules change without a release and along which dimensions, who changes them and with what approval, what end users set, what business customers customise, whether it is one product or a platform others embed |
| T | Stack and delivery | Mandated technology, vendors already contracted, team size and deadline, build-or-buy stance, what auditors or partners require of the stack itself |
| U | Sneaky unknowns | What surfaces months later: reconciliation with outside records, cut-offs and delayed reversals, abandoned or frozen accounts, a partner changing terms or leaving, retention against deletion, how mistakes in the record are corrected |

A workbook adds a tenth category, `D` "Design forks", for hard-to-reverse
choices about the shape of the system that no business question settles
(service boundaries, where balances live, key type). Clarify does not use it:
its questions are all business facts. The tabs' own questions (`BK`, `DM`,
`US`, `OP`, `AG` ids) reuse these same category keys.

Rules for the set:

- Five to seven questions per category. If a category wants more, the lower
  ones are details.
- Every question passes the flip test or exposes a constraint. "What is the
  expected scale?" fails. "Users, transactions per day and volume at launch and
  in three years?" passes.
- Ask about the business fact, not the technical consequence. "Can you pay
  someone who has no account?" not "Do we need a pending-payment state?"
- Personas come with a hypothesis: a short table of each persona and what they
  expect, marked as something to confirm. Include internal staff.
- For the sneaky unknowns, ask what happens at the unhappy edges of the
  domain's real-world process. Every domain has a reconciliation problem, a
  delayed-reversal problem, and a what-if-the-partner-leaves problem.
- Finish with **ask these first**: the five whose answers remove the most
  uncertainty, usually led by scope and by who is responsible for what.

**Feeding a workbook.** The full set is a brainstorm, not a workbook. When it
becomes one, put every question through the decision test below: the few that
pass become decisions (the "ask these first" five usually lead them), most of
the rest become assumptions with a stated default, and the ones whose answer
would change nothing are deleted. Keep the IDs, so the user can trace each
workbook question back to the list.

## Decisions and assumptions

A workbook does not ask everything. It asks a short sequence of **decisions**,
most impactful first, and draws the rest of the design against stated
**assumptions** the user can override. The field list is in
`references/map-format.md`; this section is about choosing and writing them.

### Three outcomes for every candidate

Brainstorm widely first: fifteen to thirty candidates from the live registry
concerns (`references/concerns.md`), the categories above and the fork
catalogue in `references/forks.md`. Then give each one of three outcomes. A
live concern gets the same test as any other candidate; most become
assumptions whose default is one of its positions.

| Outcome | `tier` | In the page | Counted as open |
|---|---|---|---|
| **Decision** | `"decision"` | Asked in the guided flow, one at a time; counts toward "N of M decisions" | yes, while live or waiting |
| **Assumption** | `"assumption"` | Its default is taken and listed in the assumptions ledger; the user may override it | never |
| **Deleted** | none | Not written. If the fact matters, it is a property of an element (a box's `what`), not a question | never |

### The decision test

A candidate is a decision only if **both** hold:

1. **Its options lead to structurally different designs.** Run the flip test
   across the options: a store appears or disappears, a whole area is in or
   out, a path goes from synchronous to asynchronous, a new party holds
   responsibility. The same diagram with different numbers fails.
2. **It is hard to reverse, or wide in blast radius.** Changing it later
   means a data migration, a new partition key, a broken public contract, a
   new licence or partner; or its answer settles, rules out or reshapes
   several other questions or more than one tab.

A business fact can be a decision ("who legally holds customer money"), and a
technical choice can fail the test ("which language"). The test is about the
design, not about who would answer it.

Fails the first test but a reasonable user might want a different value: an
**assumption**. Passes the first but not the second (a real choice that is
cheap to change later): an **assumption**, a reversible default.

**Delete, do not demote,** a candidate nobody's answer would change:

- it has one sane answer (a payment is never applied twice; TLS everywhere);
- no element depends on it, so any answer leaves the page as it is;
- it asks for a derived number instead of the fact behind it;
- it is below the resolution of the tabs you are building (column types in a
  narrow-scope workbook with no Data model tab).

The assumptions ledger is for defaults a user might really override. Noise
moved there is still noise, and the user still has to read past it.

### Writing a decision

- **`q`** asks the business fact or the choice in words the user can answer in
  under a minute. `decides` says in one line what the answer moves.
- **Options: two to four, mutually exclusive.** If two can both be true, they
  are two questions or one is a note. If the honest answer is "it depends on
  X", ask X instead. If two options lead to the same diagram, merge them.
- **`label`** names the choice in the stakeholders' terms where possible
  ("Stored balance", not "Ledger-backed wallet").
- **`impact`** says what choosing it does, concretely: what appears, what
  disappears, what becomes hard. One or two sentences. It never says
  "recommended", "safer", "best practice" or "usual".
- **`when`** completes "Tips this way when ..." with a signal from the
  requirements. A signal, not advice.
- **`changes`** lists every element the choice alters, on any tab, Summary box
  first. These refs are what the Iterate workflow follows; missing ones are
  edits that will be skipped.
- **`settles`**, where true: a map from a downstream question id to the option
  id this choice fixes for it, `{"D1": "own"}`. Use it only when the
  downstream answer genuinely follows: if a reasonable user could still choose
  otherwise after this answer, it is not settled. A settled question is not
  asked, shows as settled, and the user may still override it.
- **`default`** is the option the design is drawn against while the decision
  is open: the simplest option that keeps the map coherent with the other
  defaults. **`assume`** states it as a sentence. It is a working assumption,
  not the right answer.
- Give every decision options. An open-ended fact (a number, a name, a
  jurisdiction) is an assumption with the value in its `assume` line, unless
  ranges of it lead to different designs, in which case the ranges are the
  options ("under 1 million", "1 to 50 million", "more").
- Mark it `"kind": "fork"` when it splits the shape of the system in a way that
  is expensive to undo; a business-fact decision stays `"question"`.
- Give it an **`impact`** summary, below. Every decision needs one.

### Writing the impact summary

`impact` is the why behind the question: what the answer drives at the
architecture level, why it is asked now, and whether the design can be built
to work under either answer. The page shows it above the options and the agent
reads it out in chat. Field caps and the area list are in
`references/map-format.md`; aim well under the caps.

When a registry concern stands behind the decision, start from it
(`scripts/concerns.py --concern <id>`): its `why` for the stakes, its `shapes`
for `shapes` (the same ten areas), its `raises` for `order`, and its hedge
between the two positions your options map to for `hedge`. Keep the hedge's
`fit`, then make the seam specific to this system: the registry says "one
function taking (account, amount, reason, key)"; the impact names the ledger
service and the postings table it writes. Rewrite in this system's nouns
rather than pasting; the caps here are shorter than the registry's.

- **`why`** names the structural stakes, not the business ones. Ask what the
  answer changes in:
  - the **execution model**: a synchronous call, a serial pipeline of steps
    (a DAG run once per item), an event-driven flow where consumers react to
    published events, or a stream processed while it arrives;
  - the **data model**: tables, keys or whole stores that appear or vanish;
  - **state** the system must now track: per-item progress, balances, tiers,
    sync cursors, retries;
  - **consistency**: what must be correct in one transaction and what may lag.
  One or two sentences. "Shapes the backend" says nothing; "Turns each send
  into a multi-day saga of rail callbacks" does.
- **`order`** says why this question comes at this point: what it settles or
  rules out below it, and what cannot be framed until it is answered. If it
  depends on nothing and nothing depends on it, say what it sets for the rest.
- **`shapes`** lists one to four areas the answer moves, each with how. Pick
  the areas where the options differ most; leave out areas every option
  touches the same way.
- **`hedge`** answers the hedge test: could one design serve both answers?
  Where a concern has a hedge for the two positions, its `fit` is the starting
  point.
  Name the seam it would need (a queue between two steps, an event published
  from day one, an adapter over a provider, a tier field that defaults to
  one value) and what that seam costs now: work built before anything needs
  it, a second record to reconcile, latency, a migration that is still not
  free. `fit` is `yes` when the seam fully covers the other answer, `partly`
  when it covers some of it, `no` when no design serves both; then `how` says
  why and `cost` is left out.

The summary explains stakes and structure. It never says which option to pick,
and the hedge is a fact about the design space, not advice to take it.
"Keeping both doors open is the safe choice" is advice; "a queue seam keeps
streaming possible at the cost of one more hop" is structure.

The list of questions a decision affects is not written here: the page derives
it from `depends` and `settles` and shows it as Unlocks, Can settle and Can
rule out.

Worked example, from a voice-notes app: "Are notes produced after the
recording ends, or live while it is recorded?"

```json
"impact": {
  "why": "After the recording ends, notes come from a serial pipeline run once per file. Live notes need a streaming path that holds partial transcripts and revises them as audio arrives.",
  "order": "Upload, storage and the note editor all follow from it; the transcription vendor cannot be chosen until it is known whether streaming is needed.",
  "shapes": [
    {"area": "execution model", "how": "A per-file DAG of transcode, transcribe, summarise, or a streaming consumer fed by the live session."},
    {"area": "state", "how": "Live adds per-session partial transcripts and revision tracking."},
    {"area": "infrastructure", "how": "Live needs long-lived connections and a streaming-capable vendor."}
  ],
  "hedge": {
    "fit": "partly",
    "how": "Build the file pipeline, but run each step as a consumer of chunk events instead of a whole file, so a live source can publish the same events later.",
    "cost": "A chunked event format and idempotent steps before any live source exists; live revision of earlier text is still new work."
  }
}
```

### Writing an assumption

- **`assume`** is the default as a plain statement, with a number where one
  applies, followed by the condition that would make it worth revisiting:
  "One country, US dollars only. Revisit if launch includes a second
  currency." It is the line the ledger shows, so it must not read as a
  question or as pending work.
- **`q`** still names the question the assumption answers, so the user knows
  what they are overriding.
- Give it options and a `default` when overriding means choosing among real
  alternatives; each option's `changes` shows what an override would move.
  Otherwise leave it free text with just `assume`.
- An assumption may carry `depends` and be the target of `settles`, like a
  decision.
- A fact the user does not know (a volume, a deadline, a legal position) is an
  assumption to confirm. Say so in `assume` and name who owns the answer where
  that is clear. Never present an invented number as a requirement.

| Weak | Usable |
|---|---|
| Highly available | A regional outage may take sending down for up to an hour; a zone outage may not. Revisit if downtime costs more than a day of fees. |
| Large scale | 10 million daily users, about 100 reads per write |
| Fast | Feed loads in under 300 ms at the 95th percentile |
| Consistent | A booking is never confirmed twice; search may lag by up to 30 seconds |

### Ordering decisions and writing `depends`

Live decisions are asked in this order: `map.json` `first`, then by how much
each answer unlocks, settles and rules out, then `importance`. Author to that
rule:

1. **Dependencies first.** A decision never comes before one it depends on.
2. **Then the most uncertainty removed.** For each remaining decision, count
   what its options would settle, rule out or unlock below it. The one whose
   answer collapses the most goes first. Ties go to the harder to reverse.
3. **Pin the opening.** List the first two to four decisions in `first`, in
   that order. Leave the rest to the computed order unless it gets them wrong.

Write the structure on the downstream question:

```json
"depends": [{"question": "S2", "is": ["stored"]}]
```

- Without `is`, the question is **waiting** until `S2` resolves, then in play
  whatever the answer.
- With `is`, it is waiting until `S2` resolves, then **moot** (ruled out, not
  asked, not counted) if the answer falls outside `is`.
- With several entries, it waits until every one resolves, and is moot as soon
  as any one resolves outside its `is`.
- A question resolves only to a choice: the user's, or a settling option's.
  A default resolves nothing, and neither does a free-text-only answer. So an
  assumption that depends on another assumption waits until the user
  overrides that one; depend on decisions wherever you can.
- A decision may depend only on decisions. An assumption may depend on
  either. No cycles, and an option may not settle anything its own question
  depends on.

Use `depends` for "only makes sense after", and `settles` for "follows from".
A question that some answers rule out and other answers fix needs both: a
`depends` with `is`, and `settles` on the option that fixes it.

### Keeping within budget

`decision_budget` in `map.json` caps the decisions (default 12). The page and
`--check` refuse more. To get under it, in this order:

1. **Delete** what fails the test outright.
2. **Merge** decisions that are one choice in two phrasings, or where one
   answer nearly always fixes the other (then keep one and give it `settles`).
3. **Demote** to assumptions the decisions with the narrowest blast radius,
   the ones the prompt nearly settles, and the ones whose moment is not yet
   (no option is lost by deciding later).
4. If more than the budget still qualify, the scope is too wide. Cut scope
   and say so.

### Importance

`importance` (1 to 5, one scale for the whole map) breaks ties in the ask
order and ranks assumptions in the ledger.

| Score | Meaning |
|---|---|
| 5 | Settles a top fork, or decides whether a large part of the design exists |
| 4 | Reshapes several elements on more than one tab |
| 3 | Reshapes one area. The default |
| 2 | Changes a detail within one element |
| 1 | Worth recording; changes little |

A decision below 4 is a candidate for demotion. A question on a tab other than
the Summary is rarely 5; if it is, it probably belongs on the Summary.

### Ids and placement

Declare a question once, in the tab whose elements it is mostly about, and
point at it from elsewhere by id. Decisions and other cross-cutting questions
live on the Summary, because round one builds only the Summary. A question that
lands on a Summary box targets it.

### Worked example: Venmo

A narrow-scope cut. The ids, `depends` and `settles` follow the shipped
Venmo example (`templates/examples/venmo/`); the six-decision cut and the
deleted rows are illustrative, since the shipped example is sized for a real
design exploration and keeps more decisions.

Brainstorm for "build me Venmo", twenty candidates, and the outcome of each:

| Id | Candidate | Outcome | Why |
|---|---|---|---|
| S2 | Do users hold a balance, or does every payment go bank to bank? | Decision | Wallet and ledger exist or not; a licence question follows |
| M1 | Who legally holds customer money: a partner bank or us? | Decision | Partner integration or licences; fixes whose ledger counts |
| D1 | Is our ledger the record of truth, or the partner's? | Decision | Reconciliation direction and the ledger's role |
| S1 | Person-to-person only, or businesses too? | Decision | Merchant onboarding, fees, tax reporting in or out |
| M3 | What can an unverified user do? | Decision | Verification up front or progressive limits; shapes onboarding and risk |
| S4 | Is the social feed in the first version? | Decision | A whole read path, privacy model and fan-out in or out |
| S3 | Which ways in and out at launch? | Assumption | Bank transfer and debit card; instant payout later. Revisit if instant cash-out is the revenue line |
| S5 | Requests, splits, scheduled payments? | Assumption | Send and request only. Revisit if the launch customer splits bills |
| P2 | Can you pay someone with no account? | Assumption | Only existing accounts; non-users get an invite link |
| C1 | Is a sent payment final? | Assumption | Final once sent; support can reverse within 24 hours |
| B1 | How many users and payments? | Assumption | 10 million users, 2 million payments a day at launch; to confirm with product |
| BK7 | What happens when a region fails? | Assumption | Single region, multi-zone; sends may stop up to an hour, no committed money lost |
| DM3 | Where does a balance live? | Assumption | A cached row kept in step with the ledger. Depends on D1 being `own` |
| BK11 | How is the feed built? | Assumption | Written to friends' timelines on completion. Depends on S4 offering a feed |
| C6 | Default visibility of a payment? | Assumption | Friends only. Depends on S4; settled by S4 `private` |
| G2 | What is the activation moment? | Assumption | Send before verifying, within limits. Settled by M3 `upfront` |
| C3 | What happens on a double tap or retry? | Deleted | One sane answer: never applied twice. It is a property of the payments box |
| BK2 | Which language and runtime? | Deleted | No answer changes the diagram |
| DM1 | UUIDs or integer keys? | Deleted | Below this workbook's resolution and cheap to change |
| DM5 | Enum types or lookup tables? | Deleted | A detail no element depends on |

The six decisions, in ask order:

1. **S2** stored balance or pass-through. `passthrough` rules out M1 (which
   depends on S2 `is: ["stored"]`) and settles D1 to `partner_mirror`, which in
   turn rules out DM3; `stored` unlocks M1. Nothing else removes as much, so it
   goes first.
2. **M1** partner bank or own licences. Waits on S2. `own` settles D1 to
   `own`, since a licensed holder's ledger must be the record.
3. **S4** feed in the first version. `no_feed` rules out BK11 and C6 (both
   depend on S4 `is: ["private", "public"]`); `private` settles C6 to
   `friends`.
4. **S1** person-to-person or businesses. The widest blast radius of what
   remains; `p2p` settles the seller-profile assumption (P3) to `none`.
5. **M3** verification up front or progressive. `upfront` settles G2 to
   `verify_first`.
6. **D1** whose ledger is the record. Depends on S2 and M1; asked only after
   `stored` and `sponsor`, since `passthrough` and `own` each settle it.

`map.json` gets `"first": ["S2", "M1"]` and `"decision_budget": 6` for this
cut, or the default for a full system. The decision M1, as written:

```json
{
  "id": "M1", "category": "M", "kind": "fork", "tier": "decision", "importance": 5,
  "q": "Who legally holds customer money: a partner bank on our behalf, or us under our own licences?",
  "decides": "Whether we integrate a sponsor bank or obtain licences, and whose ledger counts.",
  "impact": {
    "why": "Sets whose records are legally authoritative, and how much of onboarding, limits and reporting a partner's API and programme rules dictate.",
    "order": "Only open once balances exist (S2). It can settle D1: holding money under our own licences means running our own ledger.",
    "shapes": [
      {"area": "compliance", "how": "Own licences mean licensing, audits and reporting in every jurisdiction; a partner bank moves much of that into programme rules."},
      {"area": "interfaces", "how": "A partner puts its API in the money path: account opening, transfers and limits go through it."}
    ],
    "hedge": {"fit": "partly",
              "how": "Put a provider adapter between our ledger and the bank, and keep our own ledger either way, so the holder of funds can change.",
              "cost": "An abstraction over a single provider. Moving funds and accounts later is still a regulated migration, not a code change."}
  },
  "depends": [{"question": "S2", "is": ["stored"]}],
  "default": "sponsor",
  "assume": "A partner bank holds customer funds in an account for our users.",
  "options": [
    {"id": "sponsor", "label": "Partner bank", "when": "launch in months, not years",
     "impact": "The partner's API and programme rules shape onboarding, limits and reporting.",
     "changes": ["summary:bank", "summary:ledger"]},
    {"id": "own", "label": "Our own licences", "when": "money movement is the business long-term",
     "impact": "Licensing in every jurisdiction; our ledger is the legal record.",
     "changes": ["summary:bank", "summary:ledger", "summary:regulators"],
     "settles": {"D1": "own"}}
  ],
  "targets": ["summary:ledger", "summary:bank"]
}
```

Before the cut, the first version of this workbook asked over a hundred
questions. After it, the user makes six decisions at most, fewer when an early
answer settles or rules out later ones, and every other answer is a stated
assumption or not asked at all. The shipped example, sized for a real design
exploration, keeps 11 decisions within the default budget of 12; read its
`summary.json` decisions to see the full structure.

## Estimation

Do a calculation only when its result chooses between two designs, and name
both. Examples that qualify: whether the data fits on one node, whether a
ranking structure fits in memory, whether write volume exceeds one partition.
Use powers of ten and round up. If no calculation would change the design, say
so in one line and skip it.
