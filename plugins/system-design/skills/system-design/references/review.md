# Review

How to review a design once its decisions are landed, or once the user stops,
and how to write the decisions summary. The review is of the design, not of
the person who made it.

## When

- `--status` shows no live or waiting decisions (`unanswered` is empty).
- The user stops deliberately, with decisions still open.
- The user brings a design from elsewhere and asks for a review.

For a workbook, the design is the answers, the assumptions still standing, the
reasons written with the answers, and the tabs drawn against them. For a text
map or a pasted design, it is what the user wrote plus the assumptions it rests
on.

## Principles

1. **Review the design, not the decider.** No scores, no grades. Every finding
   points at something in the design: a decision, an assumption, a box, a path.
2. **Specific over general.** "The ledger and the balance cache can disagree
   after a failed write" beats "think about consistency".
3. **Risk before polish.** Lead with what could make the design fail or force
   a rewrite. Naming and layout come last, if at all.
4. **Do not redesign it.** Point at what to reconsider and what would settle
   it. The user revises; a changed answer goes back through Iterate.
5. **Assumptions are not facts.** A standing assumption with no owner is an
   open requirement. Say who is likely to own the answer where it is clear
   (product, legal, finance, the platform team).

## What to check

Work through these in order. Skip a section only when it has nothing to say,
and say that it is empty.

1. **Standing assumptions.** List every assumption still on its default. Mark
   the risky ones: those whose default, if wrong, would reopen a decision or
   break a `core` element. For each risky one, name what it would reopen and
   who can confirm it. Include the facts the user did not know and that were
   written down as assumptions to confirm.
2. **Tensions.** Run `python3 <skill dir>/scripts/concerns.py --tension <id>`
   on the tensions among the concerns the chosen positions touch. For each
   tension the design walks into, say whether it shows a softener, an
   assumption that bounds it, or a reason in the user's free text. A tension
   with none of these is a finding.
3. **Hardest to reverse.** The two or three choices with the highest exit cost
   (the registry's exit cost is a starting estimate): data model and partition
   key, service boundaries, who holds money or state, public contracts. For
   each, what it locks in and what changing it later would take.
4. **Single points of failure and main risks.** Components or dependencies the
   design cannot run without, paths with no failure handling, hot keys, an
   availability target with no stated cost of downtime, a vendor the design
   cannot leave.
5. **Gaps.** `core` areas with nothing drawn against them, and `likely` areas
   that must exist before production.
6. **Validate first.** The one to three things worth testing before building
   on them: a spike, a load test, a measurement, a question to a stakeholder.
   Each names the decision or assumption it would confirm or overturn.

Common findings, worth checking every time:

- Complexity with no requirement behind it.
- Arithmetic that picks nothing.
- A single approach with no alternative recorded.
- Product names in place of reasons.
- No statement of how the design fails.
- Two choices on the two sides of a registry tension with no sign either was
  noticed.

## Review format

1. One line: does the design meet the functional requirements end to end, on
   the assumptions as they stand?
2. Risky assumptions: assumption, what it would reopen, who can confirm.
3. Tensions walked into, and whether each is handled.
4. Hardest to reverse: choice, what it locks in.
5. Single points of failure and main risks.
6. Gaps.
7. Validate first.

Keep each item to a line or two. Then offer the decisions summary.

## Decisions summary

One entry per decision, in the order they were made:

| Decision | Choice | Reason given | What would change it |
|---|---|---|---|

- **Choice** is the user's answer, or the settling option for a settled
  decision (say which decision settled it). Moot decisions are listed once at
  the end as ruled out, with the answer that ruled them out.
- **Reason given** is the user's own reason from the free text or chat. If they
  gave none, write "none recorded"; do not supply one.
- **What would change it** is the requirement change or finding that would
  reopen it, from the option's tipping signals and the review.

After the table, list the assumptions still standing with their defaults, and
the decisions never reached if the user stopped early.

The summary can feed an architecture decision record or a design document. It
is not one: it has no context section, alternatives analysis or consequences
beyond what the workbook holds.
