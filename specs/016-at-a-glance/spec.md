# Spec 016 — The whole museum at a glance

**Status:** agreed (user: "Why can't we do that for all these living apps
itself? So come up with a plan and then show it to me", 2026-11-27; plan shown
as an artifact; then, told that the day theme amends Article IV and needed
their decision: "Continue until you finish the whole thing … I want the whole
thing finished!", 2026-12-05). The plan's recommendations stand as the
decisions: the day theme follows the device with a switch, Today is the front
door, all five parts ship.
**Constitution check:** Article I — no dependency is added; emblems are inline
SVG and colours are tokens. Article IV — behaviours 1–8 stay inside the single
night theme; every new colour token is declared in `tools/contrast.py`.
Behaviour 9 amends Article IV in the same PR that ships it.
CON-DATA-001 — every number shown is read from the progress store; nothing is
estimated (there is no "minutes left": the store records no durations).

## Why (the learner's problem)

The owner's trip pages feel better than folio, and the reasons are measurable.
At phone width (390 × 844) on a fresh build of `main`:

| page | phone screens |
|---|---|
| Halls (15 halls) | 10.0 |
| One hall (Class XII Maths, 20 sessions) | 7.1 |
| One concept (Matrices) | 5.9 |
| Sort bench session | 3.1 |

All fifteen halls wear the same banner, so halls are told apart only by reading
their titles. A hall is twenty cards of the same shape with no "next". The
concept page's three-step strip runs its text together at phone width and its
tables run off the screen. On a phone there is no navigation beyond the Folio
name and search. The front door is a constellation whose lamps are all dark
until there is progress, so a first visit learns nothing from it.

The trip pages show the whole picture and the next step on one screen, give
every item its own face, and put navigation under the thumb. That is the gap.

## What (user-visible behavior)

1. **Every hall has a face.** Each subject (Finance, AI, Software, Mathematics)
   has its own colour and drawn emblem. A hall's card, its page header and its
   progress all carry them. A hall's name is always shown beside its colour, so
   colour never carries meaning alone.
2. **Navigation sits under the thumb.** On a phone a bar at the bottom of the
   screen links Today, Floors and Report (four links, with Halls and Floor
   apart, until specs/048), marks the current one, and
   respects the safe area. On a wide screen the same four links sit in the top
   bar. During a session the bar steps aside so the stage has the screen.
3. **The concept page reads at phone width.** The Learn → Practice → Review
   strip is a stepper whose parts do not run together. A table wider than the
   screen scrolls inside its own box instead of pushing the page sideways. The
   page links to the previous and next concept in the hall.
4. **The front door knows tonight.** Folio opens on Today: how many concepts
   are due and from which floors (specs/048), where the learner stopped, and the nights of
   this week on which they reviewed. One button starts the review. The
   constellation floor moves to its own tab, unchanged.
5. **The halls fit on a screen.** Halls are compact tiles, two to a row on a
   phone, each with its emblem, number, title and a progress bar coloured by
   its subject. *(One floor at a time since specs/048, which replaced the
   filter by subject.)*
6. **A hall is a route.** The hall page groups sessions under the concept they
   belong to, as stations on a line, marks the next unplayed stop, and collapses
   the stations the learner is not on. A session that ties two concepts
   together waits at the station where the later of them is met, and names the
   other; a session that ties three or more is a finale stop. *(Refined before
   PR 3 from the content itself: 16 of 207 sessions tie exactly two concepts —
   six of the vLLM hall's eighteen — so "every multi-concept session is
   finale" would have put half that hall at its last station. The 16 that tie
   three or more are about one capstone per hall.)*
7. **Sorting works with one thumb.** The sort bench shows one card at a time
   with the bins under the thumb on a phone; dragging stays for a mouse. Every
   other session kind is checked at phone width.
8. **The report draws its numbers,** and its empty state shows the outline of
   what will appear. The floor shows hall names when zoomed out and concept
   names when zoomed in, each hall's region in its colour.
9. **The museum by day.** A light palette that follows the device setting,
   with a switch that remembers the learner's choice; night is unchanged.

## Not in scope

- **Content edits.** Every grouping and colour comes from fields packs already
  declare (`category`, session `conceptIds`).
- **Changing the progress store.** No new fields, no version bump.
- **Time estimates.** The store records no durations; showing one would be an
  invention (CON-DATA-001).
- **New animation.** This is about legibility, not motion.

## Acceptance criteria — each line names its gate

PR 1 — foundations
- [ ] Every catalog category resolves to a hall tone, and an unknown category
      falls back to a neutral tone rather than borrowing another subject's
      colour *(gate: tests/halls.test.ts)*
- [ ] Hall cards and the hall page header carry the hall's tone class and an
      emblem, and still show the hall's name *(gate: tests/halls.test.ts)*
- [ ] Each hall colour meets 3:1 against the card as a non-text mark
      *(gate: tools/contrast.py)*
- [ ] The tab bar marks exactly one link current for each top-level route, none
      during a session, and steps aside on session routes *(gate: tests/tabbar.test.ts)*
- [ ] The tab bar is visible and inside the viewport at 390px, and the page
      does not scroll sideways on any screenshot route at 390px
      *(gate: npm run e2e — phone-width checks)*
- [ ] A concept table sits in a scroll container; the stepper's three steps are
      separate blocks; previous/next concept links point at the neighbouring
      concepts and are absent at the ends *(gate: tests/markdown.test.ts and
      tests/pages.test.ts for the box and the links; npm run e2e for the
      stepper, since stacking is layout the DOM stub cannot see)*
- [ ] The four screenshot baselines are recaptured once in the pinned container
      and gate at < 2% drift *(gate: npm run e2e in CI)*

PR 2 — Today and Halls
- [ ] `#/` renders Today; `#/floor` renders the constellation
      *(gate: tests/progress-router.test.ts)*
- [ ] Today's due count and its split (by floor since specs/048) equal what the review queue contains;
      the week strip lights exactly the days with reviews in `daily`; "where you
      stopped" appears only when `lastPackId` names a real hall
      *(gate: tests/today.test.ts)*
- [ ] The halls page shows every hall as a tile, and the subject filter hides
      and shows whole groups *(until specs/048; now tests/floors-page.test.ts)*
- [ ] Halls page ≤ 3 phone screens with all fifteen halls (any floor ≤ 2 since specs/048) *(gate: npm run e2e —
      measured page height at 390px)*

PR 3 — the hall route
- [ ] Every session of every hall appears on its route exactly once
      *(gate: tests/route.test.ts, over all fifteen halls)*
- [ ] A one-concept session is a stop at its concept's station, in the hall's
      session order; a two-concept session is at the later concept's station
      and names the other; three or more is a finale stop *(gate: tests/route.test.ts)*
- [ ] The next stop is the first unplayed one in route order; it is marked
      (`aria-current="step"`) and its station is open; every other station is
      closed; when all are played there is no next stop *(gate: tests/route.test.ts)*
- [ ] Each station says how many of its stops are played and links its concept
      *(gate: tests/route.test.ts)*
- [ ] A hall page is at most 2 phone screens on a first visit
      *(gate: npm run e2e — measured at 390px on the Class XII Maths hall)*

PR 4 — thumb-first sessions
- [ ] The sort bench shows one unsorted card at a time with a button per bin;
      a tap files the card and shows the next; Skip moves to the next card
      without filing; when all are filed the deck says so and Check is
      enabled; scoring is unchanged *(gate: tests/session-play.test.ts)*
- [ ] At 390px the current card and every bin button are on the first screen,
      so sorting needs no scrolling *(gate: npm run e2e)*
- [ ] Every session kind, opened at 390px, does not scroll sideways
      *(gate: npm run e2e — one shipped session of each of the twelve kinds)*

PR 5 — report and floor
- [ ] With nothing recorded, the report draws its outline from real values —
      the forgetting-curve rows with empty bars and "no data yet", every
      hall's bar at 0 — and invents no figure *(gate: tests/pages.test.ts)*
- [ ] Each hall's report bar wears its hall's colour and says sessions played
      and concepts solid *(gate: tests/pages.test.ts)*
- [ ] Zoomed out, the floor names halls by number in their colour and shows no
      concept names; zoomed in (scale ≥ 0.75), it shows hall titles and
      concept names *(gate: tests/floor.test.ts — the label policy is pure)*
- [ ] The floor's hall chips carry their hall's colour, so they are the key to
      the numbers *(gate: tests/floor.test.ts)*
  *(Refined before PR 5: fifteen hall circles overlap at desktop fit-all —
  centres about 63px apart on screen — so no hall NAMES fit there; the
  chips under the floor are where number meets name.)*



PR 6 — the museum by day

*Written with the implementation, not before it (CON-PROC-005 asks that the
order be said, not back-dated).*
- [ ] With no choice made the device's setting decides; a choice made is
      remembered and wins; a stored value that is not a theme is ignored; the
      first paint is already in the right theme *(gate: tests/theme.test.ts,
      which runs index.html's boot script against src/theme.ts case by case)*
- [ ] Every token pair passes in BOTH palettes *(gate: tools/contrast.py)*
- [ ] The visible text of every route and one session of each kind (fresh),
      five pages with a history, and the open ⌘K palette meets its floor
      against what is behind it, in both themes *(gate: npm run e2e — the
      in-page contrast audit)*. Not measured: canvas/SVG drawings, results
      screens, other concept pages, other dialogs
- [ ] Every screenshot baseline exists in both themes and gates
      *(gate: npm run e2e in the pinned container)*

## Open questions

None open. The day theme (behaviour 9) amends Article IV ("one dark theme, no
toggles"), whose incident was a theme that shipped unreadable. The amendment
keeps the article's point and changes its mechanism: both palettes are checked
by `contrast.py` and both are in the screenshot gate before anything merges.
