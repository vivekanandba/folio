# The night gallery — visual non-negotiables

**Code:** `src/style.css`, `src/shader.ts`, `tools/contrast.py`
**Gates:** `python3 tools/contrast.py` (before any color-token commit),
`npm run smoke` (boot/layout), manual screenshots via `preview:offline`

## Color

1. **Two themes, each proven.** Night, and day (specs/016): the device's
   setting until the learner chooses, remembered. The vitrines — stages, the
   front door's hero, the floor's panel — stay dark in both. A theme switch
   once shipped an unreadable app, so readability is measured, not trusted:
   `tools/contrast.py` checks both palettes, and `npm run e2e` measures the
   visible text of every route, one session per kind, pages with a history
   and the open palette against its real background, in both themes. Canvas
   and SVG drawings are outside that audit: the floor reads its colours from
   its own (vitrine) box, and charts sit on opaque dark panels.
2. Every declared (text, background) token pair passes WCAG: body ≥ 7:1,
   secondary/status ≥ 4.5:1, non-text ≥ 3:1. `tools/contrast.py` computes
   this; its TOKENS dict must stay in sync with `:root`. Run it before any
   color commit — CI green ≠ readable.

## Motion

3. **Dual reduced-motion gate:** the CSS blanket block AND
   `prefersReducedMotion()` in every JS/rAF/WebGL module. Information must
   survive stillness (stamps render, sims step manually, floor draws static).
4. Whatever a page keeps running (frames, observers, page-wide listeners, a GPU
   context) is started with `onPage(node, (signal) => …)` from `src/on-page.ts`:
   when the node comes onto the page, and let go when it leaves. A page's parts are
   built before they are attached (PR #17), and a page left while it loads is never
   attached at all: its loops ran on until the tab was reloaded (PR #127).
   *(tests/on-page.test.ts refuses one started any other way, and leaves every
   route while it loads; e2e counts the real frames, contexts and listeners)*
   They also pause while the page is hidden, and never grow the layout that contains
   them (PR #29; smoke asserts aurora height ≤ 700).

## Layout lessons (paid for)

5. Same-specificity CSS ties are resolved by file order — a later `> *` rule
   silently overrode `.aurora-canvas { position: absolute }` and fed a
   ResizeObserver growth loop. When a rule is load-bearing against a tie,
   repeat the property at higher specificity and say why in a comment.
6. `<main>` is a programmatic focus target: it must never show the global
   focus ring (PR #34) — interactive elements keep theirs.
7. Verify visual changes at BOTH 390px and 1280px. The map's names come
   with zoom (`labelPolicy` in `src/pages/map.ts`, threshold 0.75): a whole
   floor (0.30–0.35 on phones, 0.38–0.63 at 1280px) sits below it, where a hall is
   its number in its colour and the chips are the key (specs/016). It used to
   sit between the two, and desktop fit-all drew every name at once.
