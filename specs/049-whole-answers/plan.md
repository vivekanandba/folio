# Plan 049 — The worker answers whole

**Spec:** ./spec.md  **Status:** executed

`whole()` in `public/sw.js` rebuilds a response from its blob. A blob is handed
to the browser by name, so nothing in the worker is left to collect.

Found by tracing Chrome while real pages loaded in a loop: the worker answered,
a major collection ran in its thread 14 ms later, and both bodies still open
ended in that collection with `ERR_ABORTED`. To see it often, start Chrome with
`--js-flags=--stress-incremental-marking` and load session pages one after another.
