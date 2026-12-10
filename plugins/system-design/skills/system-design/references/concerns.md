# Concerns

How to use the design-blocks registry vendored with this skill. A concern is a
higher-order design question ("Does any unit of work have to remember where it
is across a wait or a restart?") with the signals that make it live, its
positions (the distinct answers, each with blocks, costs and an exit cost),
what each answer shapes, the concerns it raises, the hedges between positions
and the tensions with other concerns. The registry's text is neutral: signals,
structure and costs, never a pick.

The registry informs the decision sequence; it does not write it. The decision
test, the budget and the flip test in `references/questions.md` still decide
what is asked. The distinctive part of a problem often has a fork no catalogue
lists, and a business or legal choice (who holds customer money) may have no
concern at all. Keep those.

## Files

| File | What it is | Read |
|---|---|---|
| `references/registry/index.md` | Every concern by area: id, question, the one or two signals that most set it apart. About 5k tokens | Whole, once per design |
| `references/registry/data.json` | The registry data the helper reads | Never directly |
| `scripts/concerns.py` | Lookup helper, Python 3 standard library | Run it |

Both registry files are generated from the design-blocks registry. Never edit
them; they are refreshed by the sync script in the repository that ships this
skill.

```bash
python3 <skill dir>/scripts/concerns.py --signals "<prompt>"
python3 <skill dir>/scripts/concerns.py --concern <id> [<id> ...] --brief
python3 <skill dir>/scripts/concerns.py --concern <id> [<id> ...]
python3 <skill dir>/scripts/concerns.py --raises <id> [--under <position>]
python3 <skill dir>/scripts/concerns.py --tension <id> [<id> ...]
```

`--signals` ranks concerns by the words they share with the text, with the
registry's own scoring, and adds the concerns that the top matches raise. It
finds candidates; it does not judge them. `--brief` gives positions, raises,
hedge fits and tension ids, about 160 tokens a concern. Without `--brief` a
concern costs about 1,200 tokens: its why, stakeholder asks, every position
with its meaning, costs, exit cost, blocks and the signals that tip it, shapes,
raises, hedges with their seams and costs, and tensions. With two or more ids
both end with "Across these concerns": which of them raises which, the
tensions among them, and what they raise outside the set. `--json` gives the
same data as JSON. Without `python3`, use the index alone and the fork
catalogue in `references/forks.md`.

## The registry pass

Run it after classifying the prompt (Map, Step 1) and before choosing
questions or decisions.

1. **Mark the live concerns.** Read the index. A concern is live when the
   prompt, the classification, an answer or a standing assumption states a
   fact like one of its signals, or when a live concern raises it. Write each
   as `id: the fact that fired`, in your notes. Then run `--signals` on the
   prompt and look at what it ranks that you did not mark: take the ones whose
   signal really holds, drop word-overlap noise. Expect ten to twenty.
2. **Read the live concerns briefly.** One `--concern <ids> --brief` call for
   all of them. Read "Across these concerns".
3. **Pick the candidates for decisions.** A live concern is a candidate when
   its plausible positions lead to different designs here and its exit cost is
   `high` or it raises several other live concerns. Read those in full with one
   `--concern <ids>` call. The rest become assumptions or nothing.
4. **Derive the decisions and assumptions,** below.

## From a concern to a question

| Registry | Becomes |
|---|---|
| `question`, `asks` | The question's `q`, asked as the business fact behind it where one exists |
| positions | The options: keep the two to four this prompt leaves plausible, merge the ones that draw the same diagram here, and label them in the stakeholders' terms |
| a position's means and costs | That option's `impact`, in this system's nouns |
| signals that tip a position | That option's `when` |
| `why` | Material for `impact.why`: the structural stakes |
| `shapes` | `impact.shapes`: the areas where the kept options differ most, rewritten for this system |
| `raises`, and the "Across" order | Ask order and `depends`: a concern raised only under one position becomes a question that `depends` on this one with `is` set to that option; an unconditional raise means ask this one first |
| the hedge between the two options most likely to be chosen | `impact.hedge`: keep its `fit`; make the seam specific to this system (name the table, column, function or event) and state its cost here |
| tensions between likely choices | One line in chat, and a clause in the impact of each option that walks into it |
| the position the signals tip, else the cheapest coherent one | An assumption's `default`, stated in `assume` with the condition that would revisit it |

Tag every question that a concern stands behind with `"concerns": ["<id>"]`,
more than one when the decision answers several. Leave it off where none fits.
`render_map.py --check` lists the decisions with no concern as a note: look at
each, and leave it untagged if no concern is the same question.

A concern whose answer the prompt already gives is an assumption, its default
the position the prompt implies. A live concern that fails the decision test is
an assumption too, or nothing when every plausible answer draws the same page.
A registry position that this prompt cannot reach is not an option.

## Ordering with raises

`raises` says which concerns become live once this one is answered, and under
which position. Use it three ways:

- **Order.** If A raises B, ask A before B, unless the prompt already settles A.
- **`depends`.** If A raises B only under one position, B depends on A with
  `is` naming the option that maps to that position; the other answers rule B
  out.
- **`settles`.** If a position of A fixes B's answer (a licensed holder of funds
  must run its own ledger), give A's option `settles`. The registry rarely says
  this; it is your call.

## Tensions

A tension is two concerns, or two positions, that pull against each other:
moving toward one costs the other. When the likely answers to two decisions
sit on the two sides of a tension, say so in chat when presenting the sequence
("S3 and B4 together walk into instant availability vs reversal losses"), and
add a clause to the impact of each option that walks into it. A tension is a
fact about the design space. It is not a reason to pick the other option, and
the softeners `--tension` lists are design moves, not advice.

## After an answer (Iterate)

Map the chosen option back to the concern's position, then run
`--raises <id> --under <position>`. For each concern it raises that is not
already a question, check whether its signals hold for this system. If one
does and it passes the decision test, it is a candidate for promotion, still
subject to `decision_budget`; otherwise it becomes an assumption whose default
is a position, or nothing. Say in the round's report which concerns the answer
made live.

## In review

Run `--tension` on the tensions among the concerns the user's choices touch.
For each tension their positions walk into, check whether the design shows
they saw it: a softener in place, an assumption that bounds it, or a reason in
their free text. Walking into a tension is not a mistake; not noticing it is a
risk to name in the design review (`references/review.md`).

## Neutrality

Registry text states signals, structure and costs. Keep it that way in the
files and in chat:

- A `tips` is a signal ("tips this way when ..."), never "the registry
  suggests".
- A hedge with fit `yes` is a fact that one design serves both answers, and
  what that costs now. It is not advice to build the seam.
- When the user asks which way to go, say in chat only which position the
  known facts and signals favour, why, and what would flip it, as in
  `references/forks.md` (Leans). The choice stays with the user.
