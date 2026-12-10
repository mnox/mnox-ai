# Users & stories tab

The Users & stories tab covers who uses the system, everything each of them
needs to do, which client platform carries it, and a low-fidelity mock-up of
every view. It reads top to bottom in four parts:

1. **Personas**: a row of cards, internal staff included, each with its
   identity-verification needs.
2. **Capabilities and stories**: capability areas with story counts and how
   many stories are blocked on open questions, then every story grouped by
   area.
3. **Platform**: the client-platform fork (web app, native shell, cross-platform
   or fully native) with a matrix of every platform need against every
   approach.
4. **Views**: a gallery of wireframes grouped by flow. A single toggle switches
   every mock-up between a phone frame and a browser frame.

Shared shapes (questions, options, element refs, answers) are in
`references/map-format.md`. This file specifies `stories.json`.

## What goes in it

- **5 to 8 personas.** Every distinct kind of person who uses the system, with
  operators and internal roles (support, compliance, finance, admin) counted as
  personas. A person who has not signed up yet (an invited guest, a buyer on a
  public page) is a persona if a story starts with them.
- **Identity verification is a persona attribute.** Where the domain has it,
  say what is verified, when, and what stays locked until then: know your
  customer (KYC) for individuals, know your business (KYB) for merchants and
  organisations, staff identity for operators. A domain with none can leave
  `verification` out.
- **25 to 45 stories in 5 to 9 capability areas.** Cover the whole lifecycle:
  account (sign up, log in, verify contact details, recovery, profile),
  the core product actions, notifications, settings, support, and the back
  office. Missing support and admin stories are the most common gap.
- **One platform fork** with 8 to 12 platform needs: push, camera, contacts,
  biometrics, secure storage, device attestation, links that open the app,
  background work, offline, store presence, plus anything specific to the
  domain (tap to pay, location, Bluetooth, files). Always include a large-screen
  need, and say in `desktop` whether a desktop shell is needed. It almost never
  is.
- **12 to 20 views in 5 to 9 flows.** One view per screen a person actually
  lands on. Each view has a mobile layout and a desktop layout. Back-office
  views are desktop first; give them an honest mobile layout (read-only, or a
  "use a computer" empty state) instead of leaving it out.

Be mobile first. Write the mobile layout first, then decide what the desktop
layout adds (a sidebar, a second column, a table instead of a list) or removes
(the keypad, the camera).

## stories.json

```json
{
  "host": "pay.example",
  "personas": [{"id": "sender", "label": "Everyday payer", "as": "an everyday payer", "kind": "customer",
                "verification": {"kind": "kyc", "summary": "...", "gated": ["..."]}}],
  "areas": [{"id": "area-money", "label": "Money", "icon": "send",
             "stories": [{"id": "st-pay", "title": "Pay a friend", "persona": "sender",
                          "want": "to pay a friend from my balance or my bank", "soThat": "we are square without cash",
                          "priority": "must", "views": ["v-pay-amount"], "needs": ["need-biometrics"], "questions": ["C3"]}]}],
  "platform": {"id": "platform", "fork": "US1", "columns": {"pwa": "Web app (PWA)"},
               "needs": [{"id": "need-push", "label": "Push notifications", "icon": "bell", "permission": "Notifications",
                          "support": {"pwa": {"level": "partial", "note": "..."}}}]},
  "flows": [{"id": "flow-pay", "label": "Pay and request"}],
  "views": [{"id": "v-pay-amount", "flow": "flow-pay", "label": "Amount and recipient", "path": "/pay",
             "mobile": [{"t": "appbar", "title": "Pay"}, {"t": "keypad"}],
             "desktop": [{"t": "topnav", "brand": "Pay"}, {"t": "input", "label": "Amount"}]}],
  "questions": []
}
```

### Top level

| Field | Required | Meaning |
|---|---|---|
| `host` | no | Host shown in the browser frame's address bar. Default `app.example`. Use a neutral `.example` host, never a real product's domain. |
| `lede` | no | Replaces the tab's introduction. |
| `personas` | yes | The personas, in the order the cards appear. |
| `areas` | yes | Capability areas, each holding its stories. |
| `platform` | no | The platform decision and the capability matrix. |
| `flows` | yes when there are views | Groups for the view gallery, in order. |
| `views` | no | The wireframes. |
| `questions` | no | Shared question shape. Ids start `US`. |

### Persona

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. |
| `label` | yes | Card title: a role, not a name ("Small seller"). |
| `as` | no | Phrase used in "As …, I want …": "a small seller". Default: "a" plus the lowercased label. |
| `kind` | yes | `customer`, `business`, `guest` (not signed up yet) or `operator` (internal staff). |
| `sub` | yes | One line: what they are doing when they use the system. |
| `icon` | no | Glyph name (see Glyphs). Default by kind. |
| `summary` | no | Ref to the matching Summary persona box, such as `summary:sender`. |
| `device` | yes | Where they use it: "Phone at the counter; a laptop for payouts". |
| `context` | no | Two sentences of situation. Shown at the top of the drawer. |
| `goals` | yes | Two to four goals, each a plain sentence. |
| `good` | yes | What "good" looks like to them, in one sentence. |
| `never` | yes | What they will not tolerate: one to three items. |
| `verification` | no | See below. |
| `questions` | no | Ids of questions about this persona, from any tab. Do not redefine questions that already exist. |

`verification`:

| Field | Required | Meaning |
|---|---|---|
| `kind` | yes | `kyc`, `kyb`, `staff` or `none`. |
| `summary` | yes | One short line for the card: "Business check before accepting business payments". |
| `when` | yes | When each check happens: at sign-up, at a threshold, before a payout. |
| `checks` | yes | What is verified, one item per check. |
| `gated` | yes | What stays locked until verification passes. |
| `note` | no | Caveat, usually naming the open question that decides it. |

### Area and story

Area:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. Prefix `area-`. |
| `label` | yes | Capability area: "Account", "Money", "Back office". |
| `icon` | no | Glyph name. |
| `what` | yes | One line on what the area covers. |
| `stories` | yes | The stories, most important first. |

Story:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. Prefix `st-`. |
| `title` | yes | Short imperative: "Cash out to my bank". |
| `persona` | yes | A persona id. |
| `want` | yes | Completes "I want …": "to move my balance to my bank". Starts with "to" or a noun. |
| `soThat` | yes | Completes "so that …". The reason, not a restatement. |
| `priority` | yes | `must`, `should` or `later`. |
| `acceptance` | no | Acceptance notes: one to four testable sentences. Put the hard edge cases here. |
| `views` | yes | View ids this story uses. A view's list of stories is derived from these. |
| `needs` | no | Platform need ids the story relies on. Leave out needs a plain web page meets. |
| `questions` | no | Question ids the story hinges on, from any tab. A story with an open decision among them (live or waiting) counts as blocked; assumptions never block. |
| `refs` | no | Refs to Summary boxes the story touches. |
| `note` | no | One sentence shown at the foot of the drawer. |

Rendered sentence: "As {persona.as}, I want {want} so that {soThat}." Read it
aloud before writing it down.

### Platform

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id, usually `platform`. Questions that land on the platform decision target it. |
| `label` | no | Label for chips that point at it. |
| `fork` | yes | Id of a `kind: "fork"` question in this file. Its options are the matrix columns. |
| `summary` | yes | Two or three sentences: where the system is used, and which needs decide the platform. |
| `desktop` | yes | One sentence on desktop: same web app, or a desktop shell, and why. |
| `columns` | no | Short column headings by option id. Default: the option labels. |
| `needs` | yes | The platform needs, one matrix row each. |

Need:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. Prefix `need-`. |
| `label` | yes | Short name: "Contact book". |
| `icon` | no | Glyph name. |
| `permission` | no | The operating-system permission prompt it triggers ("Camera", "Notifications"). Leave out when there is none. |
| `what` | yes | What the product uses it for. |
| `support` | yes | One entry per fork option id: `{"level": "yes" \| "partial" \| "no", "note": "…"}`. The note says why, in one sentence. |

The platform fork follows the shared fork rules: two to four options, each
with `impact`, `when` and `changes`. Point `changes` at the needs each option
gains or loses (`stories:need-contacts`) and at `summary:apps`. Typical options:
an installable web app (PWA), a web app in a thin native shell, a cross-platform
app such as React Native, and fully native apps. Add a desktop shell such as
Electron only when a need really requires it (local files, hardware, tray
presence, offline-first work for hours).

The page counts, for the chosen option or the default while unanswered, how
many needs are unsupported or partial, and marks every story and view that
depends on an unsupported need with a "Gap" badge.

### Flow and view

Flow: `id` (prefix `flow-`), `label`, optional `what`.

View:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Element id. Prefix `v-`. |
| `flow` | yes | A flow id. |
| `label` | yes | Screen name. |
| `path` | no | Path shown in the browser frame: `/pay/confirm`. |
| `what` | yes | One sentence: what the screen is for. |
| `needs` | no | Platform need ids, the permissions this view asks for in particular. |
| `questions` | no | Question ids shown with the view. |
| `mobile` | yes | List of wireframe components. |
| `desktop` | yes | List of wireframe components. |

## Wireframe vocabulary

A layout is a list of components. Each component is an object with `t` (its
type) and the properties below. Every component also takes `note`: a short
annotation drawn as a numbered pin on the component and listed under "Notes on
this layout". Use notes for the decision a reviewer must see ("Ask for push
after the first payment, not at sign-up"), not to describe the drawing.

**Never put an `id` on a component.** Every object with an `id` becomes an
element of the tab, and component ids would collide.

Placement is automatic:

- `appbar` and `topnav` go at the top of the screen.
- `tabbar` goes at the bottom, on mobile only. `sidebar` goes on the left, on
  desktop only. Leave each out of the other layout.
- `sheet`, `modal` and `permission` are drawn over the screen with a scrim.
  A `sheet` is a bottom sheet on mobile and a centred dialog on desktop.
- Everything else stacks in the body in order. Content past the bottom of the
  screen is cut off, as on a real phone. A phone body holds about 450 px (about
  eight list rows); a desktop body about 520 px.

Frames:

| Device | Frame | Size |
|---|---|---|
| Mobile | Phone outline, status bar, home indicator | 300 x 620 |
| Desktop | Browser window with address bar | 1040 x 650 |

### Chrome

| `t` | Properties | Notes |
|---|---|---|
| `appbar` | `title`, `left` (`back`, `close`, `menu`, `avatar` or any glyph), `initials` (with `avatar`), `actions` (glyph names), `large` | Mobile top bar. On desktop use `topnav`. |
| `tabbar` | `items` (`{label, icon}`), `active` (index) | Mobile only. Keep the same items across views. |
| `topnav` | `brand`, `items` (labels), `active`, `search` (placeholder text, or `true`), `actions` (glyphs), `avatar` (initials) | Desktop top bar. |
| `sidebar` | `items` (`{label, icon}`), `active`, `title` | Desktop only. |

### Content

| `t` | Properties | Notes |
|---|---|---|
| `heading` | `text`, `size` (`xl`, `l`, `m`, `s`), `sub`, `align` | `s` is a small uppercase section label. |
| `text` | `text`, `lines` (placeholder bars), `size` (`s`), `muted`, `align` | Use `lines` for filler copy. |
| `list` | `items`, `title`, `inset` | Rows. |
| list item | `title`, `sub`, `body` (two-line clamp), `meta` (small, right), `avatar` (initials or `true`), `icon`, `trailing` | Avatar wins over icon. |
| `avatar` | `label` (initials), `size` (`s`, `m`, `l`, `xl`), `caption`, `align` | Centred by default. |
| `amount` | `value`, `sub`, `size` (`xl`, `l`, `m`, `s`), `align` | Money or a big number. Centred by default. |
| `stat` | `label`, `value`, `sub` | One figure in a box. |
| `stats` | `items` (stat objects) | Equal columns. |
| `table` | `columns`, `rows` (arrays of cells), `highlight` (row index) | Cells take the `trailing` values below. |
| `timeline` | `items` (`{title, meta, done}`) | `done: false` draws a hollow step. |
| `media` | `label`, `ratio` (`square`, `wide`, `tall`, `strip`), `icon` | Crossed placeholder: photos, camera viewfinders, illustrations. |
| `qr` | `label`, `size` (`s`, `l`), `align` | A payment or pairing code. |
| `empty` | `title`, `body`, `action`, `icon` | Empty state, or "not on this device". |
| `banner` | `text`, `tone` (`info`, `warn`, `ok`, `danger`), `action`, `icon` | Dashed for info, solid for the rest. Stays greyscale. |
| `steps` | `count`, `active`, `label` | Progress through a multi-step flow. |
| `divider` | none | Thin rule. |
| `spacer` | `size` (`s`, `m`, `l`, `fill`) | `fill` pushes what follows to the bottom. |

### Inputs and actions

All controls are drawings. Nothing in a wireframe is focusable.

| `t` | Properties | Notes |
|---|---|---|
| `input` | `label`, `value`, `placeholder`, `icon`, `trailing`, `hint`, `multiline` | `value` draws filled text, `placeholder` grey text. |
| `select` | Same as `input` | Adds a down chevron. |
| `code` | `length` (default 6), `filled` | One-time-code boxes. |
| `keypad` | none | Numeric keypad. Mobile only. |
| `button` | `label`, `variant` (`primary`, `secondary`, `ghost`, `danger`), `icon`, `full`, `size` (`s`) | One primary button per screen. |
| `buttons` | `items` (button properties), `stack`, `justify` (`start`, `end`, `center`, `between`) | A row of buttons. Without `justify` they share the width. |
| `toggle` | `label`, `sub`, `on` | A setting row with a switch. |
| `checkbox` | `label`, `on` | |
| `segmented` | `items` (labels), `active` | Tabs inside a screen. |
| `chips` | `items`, `active` (index or list of indexes) | Filters, recipients, status tags. |
| `sheet` | `title`, `children` | Overlay. |
| `modal` | `title`, `children` | Overlay, centred. |
| `permission` | `title`, `text`, `allow`, `deny` | The operating-system or browser permission prompt. On desktop it is drawn under the address bar. |

### Layout

| `t` | Properties | Notes |
|---|---|---|
| `card` | `title`, `meta`, `children`, `muted`, `dashed` | A box. |
| `row` | `children`, `justify`, `wrap` | Side by side. Headings, text and inputs in a row share the width. |
| `columns` | `cols`: `[{span, children}]` | Desktop grid; `span` is a relative width. An empty `children` makes a margin column. |

### `trailing` values

Used by list items, inputs and table cells: `chevron`, `toggle`, `toggle-on`,
`radio`, `radio-on`, `check`, `check-on`, `icon:<glyph>` (such as
`icon:heart`), or any other text, which is drawn as bold text ("Pay",
"-$24.00").

### Glyphs

Used by `icon`, `left`, `actions` and `icon:` values:
`back close menu search bell gear plus qr camera chevron down home user users
card bank lock check half more send filter help shield face info alert heart
comment globe clock chart flag doc split phone monitor mail wallet store
headset link offline download tap share key list box`. An unknown name draws
a box.

### Example

```json
{
  "id": "v-claim", "flow": "flow-pay", "label": "Claim page", "path": "/claim/K7Q2",
  "what": "The page a non-user lands on from a text.",
  "needs": ["need-deeplinks"],
  "mobile": [
    {"t": "appbar", "left": "lock", "title": "pay.example"},
    {"t": "avatar", "label": "MR", "size": "l", "caption": "Maya Rao"},
    {"t": "amount", "value": "$40.00", "sub": "For: concert tickets"},
    {"t": "banner", "text": "Claim by Mar 17 or it goes back to Maya.", "tone": "warn", "note": "Unclaimed money returns (U3)."},
    {"t": "spacer", "size": "fill"},
    {"t": "button", "label": "Claim with your phone number", "variant": "primary", "full": true}
  ],
  "desktop": [
    {"t": "topnav", "brand": "Pay"},
    {"t": "columns", "cols": [
      {"span": 1, "children": []},
      {"span": 2, "children": [{"t": "card", "children": [{"t": "amount", "value": "$40.00"}]}]},
      {"span": 1, "children": []}
    ]}
  ]
}
```

## Questions

Declare only the questions this tab owns: how people sign in and recover
accounts, what is kept from contact uploads, the friend model, which messages
are mandatory, what the web can do, where help lives, what support may see, and
the platform fork. Prefix every id with `US` (`US1`, `US2`, …) and use only
categories from `map.json`.

Personas, scope, growth and configurability questions usually already exist in
`summary.json`. Reference them from `personas[].questions`, `stories[].questions`
and `views[].questions` instead of redefining them. The platform fork is
usually the tab's one `"tier": "decision"`; the rest are assumptions, with
`depends` on the decision that would rule them out and `settles` where a
platform choice fixes them (an installable web app settles what is kept from
contact uploads). The platform matrix follows the effective answer, settled
values included. Refs in a question's `targets`
and `changes` may point at any tab: this one (`stories:st-recovery`,
`stories:platform`), the Summary box, and the services and tables an answer
reshapes (`backend:ext-push`, `data-model:friendships`).

## Elements and ids

Registered elements, each addressable as `stories:<id>`:

| Element | Drawn as | Prefix |
|---|---|---|
| Persona | Persona card | none, a short role (`sender`, `support`) |
| Area | Capability card at the top of the stories section | `area-` |
| Story | Story row | `st-` |
| Platform | Platform fork header | `platform` |
| Need | Row heading of the capability matrix | `need-` |
| Flow | Flow heading above its thumbnails | `flow-` |
| View | Thumbnail | `v-` |

Ids must be unique within the file. Jumping to a story opens its area (and
clears filters that hide it); jumping to a view opens its mock-up.

## What the tab renders

- **At a glance:** counts for personas, stories, the platform choice (chosen,
  or assumed from the default), and views. Each jumps to its section.
- **Personas:** cards with kind, verification badge, device and story count.
  Hovering a card lights its stories. Clicking it opens the drawer: context,
  goals, what they will not tolerate, verification in detail, their stories, and
  their questions, answerable.
- **Capabilities and stories:** area cards with story count, a priority bar and
  the number blocked on open decisions. Filters by persona, priority and
  "blocked on a decision". Each area expands into story rows with priority,
  persona, platform-need icons, a "Gap" badge, and chips for the questions the
  story hinges on (a click opens the question). A story opens in the drawer with
  the full sentence, acceptance notes, its questions, its views and its needs.
- **Platform:** the fork with every option's impact and changes (answerable in
  place), a live summary of what the chosen option cannot do, the desktop note,
  and the capability matrix. The chosen column is shaded; "Show notes" reveals
  every cell's reason, which is otherwise in a tooltip. A need opens in the
  drawer with every approach's support and the stories and views that need it.
- **Views:** thumbnails grouped by flow. The Mobile and Desktop toggle switches
  every mock-up and is remembered in the browser. Clicking a thumbnail opens it
  full size under its flow, with the stories it serves, its permissions and
  their support on the chosen platform, and its numbered notes. Previous and
  next move through every view.
- **Questions on this tab**, by category.

## Checks the page makes

`render_map.py` validates the shared rules (unique ids, question shape, refs
and question ids in `questions`). `stories_issues` adds these as errors, so
the page never renders with them:

- a story naming an unknown persona, view, need or question, or a priority
  other than `must`, `should` or `later`;
- a persona with an unknown `kind` or verification `kind`, or a `summary` ref
  that does not resolve;
- a view naming an unknown flow or need, or missing either layout;
- a wireframe component with an unknown `t`, or carrying an `id`;
- a platform `fork` that is not a fork question in this file, or a need with
  no valid `support` entry (level `yes`, `partial` or `no`) for one of the
  fork's options.

A view that serves no story is a warning.

Then render the page and look at every view in both frames. A layout that runs
off the bottom of the phone is too long for one screen: split it, or move
detail to the desktop layout.
