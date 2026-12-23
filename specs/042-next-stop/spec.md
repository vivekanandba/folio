# Spec 042 — The next stop, at the end of a session

**Status:** agreed (user's brief of 2026-12-23, task 4; 041 is kept for its task 5)
**Constitution check:** Art. III (test in the same PR). No article is strained.

## Why

A finished session offers only "Back to the hall". Every stop on a hall's route
costs a detour through the hall page to find the next one.

## What

1. When a session ends, its closing note offers "Next: <title>" first, leading
   to the hall's next stop, and "Back to the hall" second.
2. The next stop is the one the hall page offers: the first not yet played, in
   route order. After a session opened out of order that is an earlier one.
3. The next page opens at its top, whatever link opened it. Going back keeps
   the place the browser remembers.
4. When every stop is played there is only "Back to the hall". The same holds
   if the rest of the hall cannot be read, offline for example.

## Not in scope

The Today page and how a hall's route is ordered.

## Acceptance criteria — each line names its gate

- [x] Middle stop, last stop, and a session opened directly by URL
      *(gate: tests/next-stop.test.ts)*
- [x] The session and the hall page offer the same stop, from the same code
      *(gate: tests/next-stop.test.ts)*
- [x] The next session's heading is in view after the click, and Back returns
      to the place a page was left at *(gate: npm run e2e)*
- [x] A session never offers itself, even where nothing can be stored
      *(gate: tests/next-stop.test.ts)*
