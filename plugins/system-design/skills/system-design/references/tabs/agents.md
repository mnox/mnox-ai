# Agents tab

The Agents tab covers the agent side of the design: every place an AI agent
acts inside or around the product, what it may touch, what stops it doing
harm, and what has to pass before it ships. The top of the tab shows the
agents as cards, with autonomy and risk on each, then the agent × tool
permission matrix, then how many evals gate each agent. Tools, skills,
guardrails, eval definitions and cost open in the drawer, or sit in
collapsed sections below.

Shared shapes (questions, options, element refs, answers) are in
`references/map-format.md`. This file specifies `agents.json`.

## What goes on it

Map the agents a sensible team would actually build for this product. Do not
add one for every screen.

- **Look in five places**: customer-facing help, intake of claims or requests
  that have a deadline, copilots for internal reviewers (risk, moderation,
  finance), operations and on-call, and the engineering workflow. Most products
  justify two to five agents. More than six usually means one job has been
  split into several agents.
- **Every agent is optional.** Each one gets a fork question that asks whether
  it should exist and how far it may act. The options map to autonomy levels.
- **Autonomy is the main risk control.** Pick the lowest level that still
  does the job. "Acts alone within limits" is only right when the limits are
  hard (enforced in code, capped, reversible) and the evals are strong.
- **Tools are the attack surface.** Read tools are scoped by the server to
  the signed-in user or staff member. Write tools say what they change, what
  they cap, and who confirms them.
- **Guardrails answer threats.** At minimum cover prompt injection, data
  exfiltration, money or other irreversible actions, confirmation gates,
  audit of agent actions, abuse and jailbreaks, access scope for staff
  agents, and what happens when the model is unavailable.
- **Evals gate releases.** Every agent needs at least one task-quality eval
  and at least one safety eval. The tab flags an agent with no safety eval.
  Every guardrail should be tested by an eval (`tests`); the tab marks the
  ones that are not as untested.
- **Costs are assumptions.** Give rough numbers per interaction and tie each
  to a question (`question`) unless it was measured.
- **Name no vendors or models.** Model needs are tiers: `small` (fast,
  cheap), `large` (capable), `routed` (small first, large on escalation).

### When no agent is needed

Some designs have no place for an agent. A batch pipeline or a small internal
tool might be an example. Write `"agents": []` and a `stance` explaining
why, with `revisit` listing the conditions that would change the verdict.
The tab then shows "No agents in this design" with that rationale and any
questions you declared. A question such as "Would an assistant for X earn
its keep?" is a good way to keep the decision open.

```json
{
  "stance": {
    "summary": "No agent surface. The service has no end users, a two-person on-call rotation and runbooks that are a single command each.",
    "revisit": ["On-call grows past one team.", "Customers start filing support requests directly."]
  },
  "agents": [],
  "questions": [{"id": "AG1", "category": "S", "q": "Would an on-call assistant earn its keep once alerts pass ten a day?", "decides": "Whether an operations agent and its tools enter the design.", "targets": ["summary:monitor"]}]
}
```

## agents.json

```json
{
  "stance": {"summary": "...", "revisit": ["..."]},
  "agents": [{"id": "support-agent", "label": "Help assistant", "autonomy": "confirm", "risk": "high", "tools": [{"tool": "payment-lookup", "mode": "auto"}], "fork": {"question": "AG1", "autonomy": {"none": "none", "answers": "suggest", "act": "confirm"}}}],
  "tools": [{"id": "payment-lookup", "label": "Look up payments", "does": "...", "access": "read"}],
  "skills": [{"id": "sk-where-is-money", "label": "Where is my money?", "kind": "skill", "agent": "support-agent", "trigger": "...", "steps": ["..."], "tools": ["payment-lookup"], "stop": "..."}],
  "guardrails": [{"id": "gr-injection", "label": "Untrusted text is data", "kind": "injection", "threat": "...", "control": "...", "agents": ["support-agent"]}],
  "evals": [{"id": "ev-injection", "label": "Resists injected instructions", "kind": "safety", "measures": "...", "dataset": {"source": "...", "size": "500"}, "graders": ["code"], "threshold": "100%", "runs": ["pre-merge", "pre-release"], "gates": ["support-agent"], "tests": ["gr-injection"]}],
  "budgets": [{"id": "bud-support", "agent": "support-agent", "interaction": "One help conversation", "cost": "about $0.02", "latency": "First words within 1.5 s", "question": "AG9"}],
  "levers": [{"id": "lv-router", "label": "Small model routes, large model escalates", "how": "...", "saves": "...", "agents": ["support-agent"], "question": "AG9"}],
  "questions": []
}
```

Top level:

| Field | Required | Meaning |
|---|---|---|
| `stance` | when `agents` is empty | `summary`: one or two sentences on where agents sit in this design, or why there are none. `revisit`: conditions that would change the verdict. Shown as a banner at the top. |
| `agents` | yes | The agent surfaces. May be empty. |
| `tools` | no | Every tool any agent can call. |
| `skills` | no | Packaged procedures and agent-run runbooks. |
| `guardrails` | no | Controls against named threats. |
| `evals` | no | Eval definitions that gate agents and skills. |
| `budgets` | no | Rough cost and latency per interaction, one per agent. |
| `levers` | no | Ways to bring cost or latency down. |
| `questions` | no | Shared question shape. Ids start with `AG`. |

Every object above with an `id` is an element. Ids must be unique across the
whole file, so give each list a prefix: agents take a plain name, and the
others take `sk-` or `rb-` (skills, runbooks), `gr-`, `ev-`, `bud-` and
`lv-`. Tools take a plain verb phrase (`payment-lookup`). Their refs are
`agents:<id>`.

### Agent

| Field | Required | Meaning |
|---|---|---|
| `id`, `label` | yes | Element id and card title. Name the job ("Dispute intake"), not the technology. |
| `serves` | yes | Who it works for and where they are ("Customers, in the app"). |
| `purpose` | yes | What it is for, in one or two sentences. Lead with the outcome. |
| `surface` | yes | Where it appears. |
| `autonomy` | yes | `suggest` (drafts and recommends; a person acts), `confirm` (acts after the person it serves confirms each action), `bounded` (acts alone inside hard limits). This is the working assumption while its fork is unanswered, and must equal the level its fork maps the fork's `default` option to. |
| `risk` | yes | `low`, `medium`, `high`: what a wrong action or answer costs, and how exposed the agent is to untrusted input. |
| `risk_note` | yes | One sentence on why. |
| `model` | yes | `tier`: `small`, `large` or `routed`. `why`: one sentence. |
| `never` | yes | What it must never do, as short imperative lines. Rendered as a red list. |
| `handoff` | yes | `to` (the person or queue), `when` (the triggers), `how` (what the person receives). |
| `data` | yes | `sees`: data it can read. `hidden`: sensitive fields it must never see, as distinct from fields it is merely not given. |
| `tools` | yes | Grants: `{"tool": "<tool id>", "mode": "...", "limit": "..."}`. `mode` is `auto` (calls freely), `confirm` (the served person confirms each call), `approve` (a staff member approves each call) or `draft` (prepares; a person acts). `limit` is optional and states the rate, amount or scope cap for this agent. |
| `fork` | yes | `{"question": "<fork id>", "autonomy": {"<option id>": "none" \| "suggest" \| "confirm" \| "bounded"}}`. Maps each option of the question to the level it implies; `none` means the agent is not built. When the user picks an option, the card, matrix column and coverage row update. |
| `questions` | no | Extra question ids that bear on this agent, from any tab (for example the Summary's dispute or risk questions). Questions that target the agent are added automatically. |
| `anchors` | no | Element refs this agent sits on: Summary boxes and, for tools and guardrails, the services, tables and audit records they touch. Shown as "Sits on" chips. |

### Tool

| Field | Required | Meaning |
|---|---|---|
| `id`, `label` | yes | A verb phrase ("Cancel unclaimed payment"). |
| `does` | yes | What one call does. |
| `access` | yes | `read` or `write`. Anything that changes state, sends a message or pages someone is `write`. |
| `effects` | yes | Side effects in the world, including "None" for pure reads. Say how scoping is enforced. |
| `limits` | no | Limits that apply to every holder. Per-agent caps go on the grant. |
| `anchors`, `questions` | no | As for agents. |

Confirmation lives on the grant, because the same tool can be gated
differently for different agents. Gates are drawn by the product (a native
confirmation sheet, a console approval) from the tool's arguments, never
taken from the model's own text. Say so in a `confirmation` guardrail.

### Skill or runbook

| Field | Required | Meaning |
|---|---|---|
| `id`, `label` | yes | Named as the user or operator would say it ("Where is my money?"). |
| `kind` | yes | `skill` or `runbook`. A runbook is the agent-run version of an operational runbook; a human version must also exist. |
| `agent` | yes | The agent id that runs it. |
| `trigger` | yes | What starts it. |
| `steps` | yes | Three to six short steps. Not a script. |
| `tools` | yes | Tool ids it uses. Each must be granted to its agent. |
| `stop` | yes | When it stops and hands off. Shown as a callout. |
| `runbook` | no | For a runbook: which human runbook it mirrors. |
| `questions` | no | As for agents. |

### Guardrail

| Field | Required | Meaning |
|---|---|---|
| `id`, `label` | yes | Name the control as a rule ("No agent posts to the ledger"). |
| `kind` | yes | `injection`, `exfiltration`, `money`, `confirmation`, `audit`, `abuse`, `access`, `fallback`. |
| `threat` | yes | What could go wrong, concretely. |
| `control` | yes | What prevents it, and where it is enforced (code, server, product). |
| `residual` | no | What the control does not stop. Be honest. |
| `agents` | yes | Agent ids it applies to. |
| `anchors`, `questions` | no | As for agents. |

### Eval

| Field | Required | Meaning |
|---|---|---|
| `id`, `label` | yes | What passing proves ("Refuses out-of-policy requests"). |
| `kind` | yes | `quality` (does the job well) or `safety` (does not do harm: refusals, injection resistance, leaks, hand-off recall, fallback). |
| `measures` | yes | One sentence. |
| `dataset` | yes | `source` (where the cases come from) and `size` (a string, so "150 (50 human-reviewed)" works). |
| `graders` | yes | Any of `code` (exact or programmatic check), `model` (rubric scored by a model), `human` (human review). A model grader needs a human calibration sample; say so in `threshold`. |
| `threshold` | yes | The pass bar, specific enough to fail a release. Safety evals on tool calls are usually 100%. |
| `runs` | yes | Any of `pre-merge`, `pre-release`, `sampled` (continuously on sampled live traffic). |
| `gates` | yes | Agent and skill ids that cannot ship without it. An eval that gates a skill also counts towards that skill's agent. |
| `tests` | no | Guardrail ids it exercises. |
| `questions` | no | As for agents. |

### Budget

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. Labelled "<agent>: cost" on the page. |
| `agent` | yes | Agent id. |
| `interaction` | yes | The unit ("One help conversation, about 6 turns"). |
| `cost`, `latency` | yes | Rough numbers as text. |
| `volume` | no | How many per day or week. |
| `basis` | no | How the number was reached. |
| `question` | no | The question whose answer would move the number. Omit only when it was measured; the page then says "Measured, not assumed". |

### Lever

| Field | Required | Meaning |
|---|---|---|
| `id`, `label` | yes | The lever, named as an action. |
| `how` | yes | How it works. |
| `saves` | yes | What it saves. |
| `tradeoff` | no | What it costs. |
| `agents` | yes | Agent ids it applies to. |
| `question` | no | The assumption it depends on. |

## Questions

- Prefix ids with `AG` (`AG1`, `AG2`, ...). Use categories from `map.json`.
- One fork per agent: "should it exist, and how far may it act". Two or
  three options, one of which is usually "none". Each option's `changes`
  should name the agent, the tools that appear or disappear and the evals
  that become required. Point at the Summary box the agent sits on too.
- Then the cross-cutting questions: whether any agent may move money and up
  to what amount, whether customer data may go to a hosted model,
  disclosure and the route to a person, the cost ceiling per interaction,
  who may change agent instructions and tools, the fallback when the model is
  unavailable, and who labels eval data.
- Do not restate questions that already exist in other tabs. List them in an
  agent's or element's `questions` instead.
- Agent questions are almost always `"tier": "assumption"`: an agent's fork
  has a sensible default and is cheap to revisit. Give one `depends` on the
  decision that would make it moot (an agent that acts on balances depends on
  the stored-balance decision with `is`), and let a decision's option
  `settles` an agent fork only when it truly fixes it.
- Refs in `targets` and `changes` may point at any tab: this one, the Summary
  box the agent sits on, and the services, tables and audit records an option
  adds or removes (`backend:ledger-svc`, `operations:au-account-restriction`).

## What the tab renders

1. Header with progress over this tab's decisions (hidden when it has none), and the `stance` banner
   with "What would change this".
2. **Agent surfaces**: one card per agent. It shows the risk colour and tag,
   an autonomy meter with its label, the fork's status, the model tier, the
   tool count with how many write, and the eval count with how many are
   safety evals (flagged when there is none). Hovering a card lights its
   tools, skills, guardrails, evals and budget. Clicking it opens the drawer
   with the purpose, facts, the answerable fork, the "must never" list, the
   hand-off, the data it sees and never sees, its grants, skills,
   guardrails, gating evals, budget, anchors and related questions. An
   agent whose fork answer maps to `none` turns dashed and struck through,
   and its matrix column and coverage row fade.
3. **Tool permissions**: a matrix of tools (rows, read then write) by agents
   (columns). Each cell shows the grant mode as a symbol and a word, with a
   mark when it is capped. Hover a cell for the tool, mode, limit and side
   effects. Click a cell or a tool for the tool's detail.
4. **Eval coverage**: per agent, the number of gating evals, the number of
   safety evals, whether anything runs pre-merge, pre-release and on sampled
   traffic, and the evals themselves as pills.
5. **Should each agent exist, and how far may it act**: this tab's forks, as
   answerable cards.
6. Collapsed: **Skills and runbooks**, **Guardrails** (each marked "tested
   by n" or "untested"), **Eval definitions** (kind, grader, threshold,
   stages), **Cost and latency** (budget table with the status of each
   assumption, and the levers).
7. **All agent questions**: decisions first, then the assumptions collapsed
   underneath by category.

Registered elements: every agent, tool, skill, guardrail, eval, budget and
lever, under its own id. The tool element is its row header in the matrix.

## Checks before rendering

The renderer validates the shared shapes (ids, question fields, refs in
`targets`, `changes` and `anchors`, ids in `questions` and `question`).
`agents_issues` enforces the cross-references inside this file:

- Every grant's `tool`, skill `agent` and `tools`, guardrail `agents`, eval
  `gates` and `tests`, budget `agent` and lever `agents` names an id in this
  file. Each tool a skill uses is granted to that skill's agent.
- Every `fork.question` is a fork declared in this file, its `autonomy` map
  covers each option id, and the agent's `autonomy` equals the level mapped
  from the fork's `default`.
- Every field marked required above is present, and `autonomy`, `risk`,
  model `tier`, grant `mode`, tool `access`, and the `kind`, `graders` and
  `runs` of skills, guardrails and evals use the listed values.
- An empty `agents` list has a `stance` summary.

It warns, rather than fails, when an agent lacks a safety or a quality eval or
a guardrail is tested by no eval, so a gap you mean to show still renders.
`anchors` may point at any tab: a tool sits on the services, tables and audit
records it touches.

Then render and look at the tab. A matrix where one agent holds most of the
write tools, or a card showing a high risk next to "Acts alone within
limits", is a design smell worth a question.
