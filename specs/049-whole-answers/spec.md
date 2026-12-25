# Spec 049 — The worker answers whole

**Status:** draft (a repair; found while chasing a flaky browser check)
**Constitution check:** Art. III (tests in the same PR).

## Why

Now and then the page stayed blank in the browser suite: one or more of the
app's own modules never loaded, though the server had sent them and the cache
held them. It was put down to the machine (specs/015, task 18d). It is not.

The service worker answered with the stream the cache gave it. Chrome can
collect that stream as garbage after the worker has answered and before the
body has gone out. The page then gets `net::ERR_ABORTED`. The live site uses
the same worker, so a reader can meet it too, on a visit after the first.

## What

1. The worker reads a file to its end and answers with the whole of it.
2. A redirect or an error goes back as it came.
3. What is cached, and when the network is asked, does not change.

## What it costs

A file is handed over when it has all arrived, not as it arrives. Chrome also
keeps compiled scripts beside cached ones and cannot do so for a rebuilt answer.

Measured by the reviewer of the PR on the built site, a fresh tab with the cache
warm, medians in ms, old worker / new worker:

| | loads each | bundle fetched | first paint | last content file |
|---|---|---|---|---|
| this machine | 40 | 17 / 24 | 240 / 272 | 621 / 673 |
| processor slowed 4× | 30 | 26 / 22 | 572 / 544 | 1083 / 1023 |

The differences go both ways and lie within the spread.

## Acceptance criteria — each line names its gate

- [x] Files and pages, from cache or network, are answered whole, with their type
      and status *(gate: tests/service-worker.test.ts)*
- [x] A redirect and an error are untouched, and an error is not cached
      *(gate: tests/service-worker.test.ts)*
- [x] A page that breaks off halfway falls back to the cached one
      *(gate: tests/service-worker.test.ts)*
- [x] With collections forced often, no module is lost: counted by hand, before
      and after, in the PR *(no gate: it takes minutes and a special browser flag)*
