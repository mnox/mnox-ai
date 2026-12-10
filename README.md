# mnox-ai

Matt Noxon's curated Agent Skills and local AI-agent utilities for building,
auditing, and refactoring software and AI systems. The portable core is standard
`SKILL.md` folders plus MCP utilities; Claude Code marketplace support is kept as
a provider adapter.

## What's inside

| Plugin | Category | What it does |
|---|---|---|
| `aio` | Agentic AI | Agentic Implementation Optimizer — audit existing agent implementations for reliability/cost/architecture issues, build new ones from scratch, or extend them with new capabilities. |
| `curriculum` | Learning | Generate a structured, adaptive learning curriculum for any topic — modules with a 5-part spine plus an append-only assessment loop that adapts future modules to the learner's answers. |
| `strangler-fig` | Refactoring | Clean-room legacy reimplementation — distill legacy code to functional requirements, rebuild greenfield behind a context firewall, verify behavioral parity, optionally cut over. |
| `schema-review` | Data | Review database schemas and in-code data structures (Ecto, Postgres DDL/migrations, dbt models, Elixir/TypeScript types) for correctness, integrity, performance, scalability, and design quality. |
| `compliance-review` | Compliance | Audit a repo, ADR/PRD, IaC posture, or live cloud state against SOC 2, HIPAA, or PCI-DSS — parallel control-domain agents produce findings with control IDs, severity, evidence, and remediation. |
| `util-review` | Tooling | Review Agent Skills, hooks, AGENTS.md/CLAUDE.md files, MCP configs, and workflow configs for design flaws, unclosed loops, stale references, side effects, and portability risks. |
| `debut` | Open Source | Audit a repo for public-readiness before open-sourcing — secrets/PII in history, licensing, community-health files, code quality, tests/CI, deps — scored SHIP IT / NEEDS POLISH / NOT READY with fix commands. |
| `diagnose-queries` | Data | Diagnose slow database queries across Postgres, the ORM layer (N+1), and Snowflake/dbt — five modes from known-query analysis to live-incident triage, ending in a root-caused, verified fix. |
| `ontology-review` | Data | Audit a knowledge graph or ontology for structural health across seven axes (orthogonality, granularity, taxonomic hygiene, identity & rigidity, relationship semantics, competency questions, inference safety) — flags defects before they corrupt inference. |
| `retrieval-review` | Data | Audit a retrieval / vector-index / RAG pipeline across seven layered axes (eval foundation, corpus & chunking, embedding geometry, index & ANN fidelity, retrieval composition, rank fusion, reranking) — flags the defects that silently return wrong or missing context. |
| `apply` | Agentic AI | Browser-driven job application copilot — locate matching postings, score fit, tailor the resume / cover letter / screening answers to each individual job and optimize them for the evaluator engines big companies use (Workday HiredScore, Taleo Req Rank, iCIMS, Ashby, LinkedIn, LLM screeners) via tiered keyword mapping + a deterministic coverage check + parse-fidelity verification, drive the application form with a hard human confirmation gate before every submit, and track the pipeline locally. Truth-locked: emphasis adapts per job, facts never do. |
| `config-chunks` | Tooling | Package manager for agent-instruction guidance — named, versioned "chunks" reconciled into your `CLAUDE.md` / `AGENTS.md` bundle, with guided onboarding (`/chunks-setup`) and safe permission setup (`/permission-setup`). |
| `ai-setup` | Tooling | Role-based agent environment setup — give it your role and stack (e.g. "React frontend engineer"), answer a few questions, and it plans, applies, and verifies the whole setup: vetted existing skills, plugins, and MCP servers found by parallel subagents; stack best-practice skills researched from current primary sources for the versions in use; global and repo-level agent instructions; permissions, hooks, and a verification loop; plus a how-to-work playbook. Claude Code is the reference host; other hosts get the portable layers. |
| `system-design` | Architecture | Work a system design from one sentence to a landed set of decisions. It finds the few decisions that shape the architecture, orders them so the most impactful come first, and writes everything else down as an assumption you can override. Each decision shows why it matters, what it shapes (execution model, data model, state, consistency and more), whether both options can be kept open and at what cost, and which higher-order concerns it resolves, drawn from a bundled registry. The default output is an interactive workbook page (Summary, Backend, Data model, Users & stories, Operations, Agents) with a guided flow: one decision at a time, each answer settling or ruling out the ones below it, and the detail tabs built in rounds as answers land. A stdlib helper validates and serves it on localhost and reads your answers back to update the design. You make every decision; it ends with a design review and a decisions summary. A text design map is the fallback without a filesystem. |
| `create-skill` | Tooling | Author a Claude Code or cross-host Agent Skill end-to-end — scaffold, write against a portable authoring contract, structurally validate, and design-score, in one guided lifecycle. Spec-pure by default; Claude-only features are opt-in. |
| `bash-gate` | Tooling | **PreToolUse hook** (not a skill). A deterministic-first gate over Bash that auto-allows provably-safe commands (writes confined to your dev roots, `rm` of git-clean/ignored files, safe `chmod`) so you stop re-approving them — built for `bypassPermissions` mode. Ships safe-by-default (auto-allows nothing on install); optional LLM arbiter for the long tail. Claude-Code-specific. |
| `all-skills` | Bundle | Meta-plugin that installs the 10 core agentic-review skills above at once (excludes the tooling plugins). |
| `session-tracker` | Utility | **MCP server** (not a skill). Indexes and searches AI coding-agent sessions — list, search, label, inspect file-change history, view token usage. Lexical search by default; semantic search opt-in. Requires [Bun](https://bun.sh). |

## Installation

**Per-provider install guides live in [`docs/install/`](docs/install/README.md)** —
they spell out à la carte vs. all-skills, MCP wiring, and what doesn't port, for
each host: **[Claude Code](docs/install/claude.md)** ·
**[Codex](docs/install/codex.md)** · **[Cursor](docs/install/cursor.md)**. The
quick paths below cover the common cases.

### Standard Agent Skills

Export the portable skills into the skills directory for your agent host:

```
python3 scripts/export_skills.py --output-dir ./.agents/skills
python3 scripts/export_skills.py --output-dir ./.cursor/skills
python3 scripts/export_skills.py --output-dir ~/.agents/skills --overwrite
```

You can export a subset with repeated `--skill` flags:

```
python3 scripts/export_skills.py --output-dir ./.agents/skills --skill schema-review --skill debut
```

Skills backed by an on-disk engine (currently `config-chunks`) need that engine
co-located to work off Claude Code. Add `--with-engine` to bundle it under
`<output>/.engines/<plugin>/` and print the env var that points the skills at it:

```
python3 scripts/export_skills.py --output-dir ./.cursor/skills \
  --skill chunks-setup --skill chunks --with-engine
```

For `config-chunks` specifically, the fastest non-Claude path is its own
bootstrap, which wires a host's `AGENTS.md` and applies a default chunk set out
of the box — see
[`plugins/config-chunks/README.md`](plugins/config-chunks/README.md#non-claude-one-liner):

```
plugins/config-chunks/install.sh --agents-path ~/myproject/AGENTS.md
```

See [`docs/provider-agnostic.md`](docs/provider-agnostic.md) for the portability
model, MCP setup notes, and provider-adapter guidance.

### Claude Code Marketplace

Claude Code users can add the marketplace once:

```
/plugin marketplace add mnox/mnox-ai
```

Then install à la carte — just the skill you want:

```
/plugin install schema-review@mnox-ai
```

…or grab the whole skill set in one shot:

```
/plugin install all-skills@mnox-ai
```

`all-skills` is a meta-plugin: installing it pulls in every skill as a
dependency, and `claude plugin uninstall all-skills --prune` removes them again.

### Utilities

Utilities ship a runtime rather than a skill. `session-tracker` is an MCP server.
Claude users can install it through the marketplace:

```
/plugin install session-tracker@mnox-ai
```

For other MCP-capable hosts, launch `plugins/session-tracker/bin/server.sh` as a
stdio MCP server. It requires [Bun](https://bun.sh) on your `PATH`
(`brew install oven-sh/bun/bun`). Dependencies install automatically on first
launch. See
[`plugins/session-tracker/README.md`](plugins/session-tracker/README.md) for
tools, configuration, and the opt-in semantic-search setup.

## Layout

```
mnox-ai/
├── AGENTS.md                     # provider-neutral repo instructions
├── docs/
│   ├── install/                  # per-provider install guides (claude/codex/cursor)
│   └── provider-agnostic.md      # portability and adapter guidance
├── scripts/export_skills.py      # copies/symlinks skills into host directories
├── scripts/sync_design_blocks.py # re-vendors the design-blocks registry into system-design; run after the registry changes
├── .claude-plugin/
│   └── marketplace.json          # Claude Code adapter catalog
└── plugins/
    ├── aio/
    │   ├── .claude-plugin/plugin.json   # Claude adapter manifest
    │   └── skills/aio/SKILL.md
    ├── curriculum/                # skills/curriculum/{SKILL.md, scripts/, references/, assets/}
    ├── strangler-fig/             # skills/strangler-fig/{SKILL.md, scripts/, references/}
    ├── schema-review/             # skills/schema-review/{SKILL.md, references/, templates/}
    ├── compliance-review/         # skills/compliance-review/{SKILL.md, references/}
    ├── util-review/               # skills/util-review/{SKILL.md, references/}
    ├── debut/                     # skills/debut/{SKILL.md, scripts/, references/, templates/, agents/}
    ├── diagnose-queries/          # skills/diagnose-queries/{SKILL.md, references/}
    ├── ontology-review/           # skills/ontology-review/{SKILL.md, references/}
    ├── retrieval-review/          # skills/retrieval-review/{SKILL.md, references/}
    ├── apply/                     # skills/apply/{SKILL.md, scripts/, references/, templates/}
    ├── config-chunks/             # utility: guidance-chunk package manager (scripts/, chunks/, groups/)
    ├── ai-setup/                  # skills/ai-setup/{SKILL.md, scripts/, references/, agents/, templates/}
    ├── system-design/             # skills/system-design/{SKILL.md, scripts/, references/{tabs/}, templates/{design-map/, examples/}}
    ├── create-skill/              # skills/create-skill/{SKILL.md, scripts/, references/}
    ├── bash-gate/                 # utility: PreToolUse hook (hooks/, skills/bash-gate-add/) — not a skill
    ├── all-skills/
    │   └── .claude-plugin/plugin.json   # dependencies: the 10 core agentic-review skills above
    └── session-tracker/           # utility: MCP server (src/, bin/, hooks/) — not a skill
        ├── .claude-plugin/plugin.json
        └── src/server.ts
```

Each skill directory under `plugins/<name>/skills/<skill>/` is exportable as a
standard Agent Skill. Each plugin also keeps a `.claude-plugin/plugin.json`
manifest so Claude Code users can install exactly one, the whole set, or any
combination from the marketplace.

## License

MIT
