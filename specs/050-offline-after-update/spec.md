# Spec 050 — Offline after an update

**Status:** draft (a repair)
**Constitution check:** Art. VII (works offline after one visit); Art. III (tests
in the same PR).

## Why

Folio promises to open without a network after one visit. It did not, twice over:

- **After an update.** A new worker deleted the old cache at once, and nothing
  filled the new one until the next visit. Whoever went offline in between got
  the browser's error page.
- **After the very first visit.** The worker starts when the page has loaded, so
  that page was never stored.

## What

1. A new worker first fetches everything this build needs to open: the page, its
   scripts and styles, the icons, and the two lists of what is in the museum.
   Then it takes over.
2. The notes and exhibits read before come along, fetched anew.
3. If any of it fails, the update is called off. The old build stays, whole, and
   the next visit tries again.
4. One cache holds one build. A page is kept only with the scripts it was built
   with, so offline never shows an old page with new scripts, or the reverse.
5. Only folio's own caches are deleted. Other sites share this address.

## What it costs

- A first visit and each update fetch about ten files beyond the page, some 400 kB
  before compression, and whatever the reader had opened.
- During an update both builds are stored. After it, one is.

## Two tabs on different builds

The new worker takes over an old tab too. That tab goes on with the scripts it
has already loaded (there is one bundle, nothing loads late) and gets notes of
the new build, as it did before. Reloaded, it is on the new build.

## Not in scope

- What was never opened is not there offline, except in the lists.
- Until the new build is stored, content the new page asks for is kept beside
  the old build's scripts, as before.
- Another site at this address may still delete folio's cache. The next online
  visit puts back what it uses, not everything.

## Acceptance criteria — each line names its gate

- [x] After one visit, and after an update, with the network gone and all tabs
      closed, folio opens *(gate: tools/e2e/offline-update.mjs)*
- [x] A note read before the update opens in its new version
      *(gate: tools/e2e/offline-update.mjs)*
- [x] An update that breaks off leaves the old build opening offline
      *(gates: tools/e2e/offline-update.mjs, tests/offline-update.test.ts)*
- [x] Page and scripts are of one build *(gates: the same two)*
- [x] An old tab still works after the update *(gate: tools/e2e/offline-update.mjs)*
- [x] Caches of other sites stay *(gates: the same two)*
- [x] The built worker lists what the page asks for *(gate: tools/verify-build.mjs)*
