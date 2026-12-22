# The edge: API gateway and CDN

> One door for requests, and copies of the furniture near the guests.

> [!key] An **API gateway** joins many internal services into one public API and handles what every request needs: identity, rate limits, routing, caching, monitoring, protocol translation. A **CDN** keeps copies of **static content** close to users. The gateway hides your structure; the CDN hides your distance.

## Why a gateway

Split a system into services and clients inherit the mess: four calls and four logins to draw one page, and an internal refactor breaks people you have never met. The gateway makes it one call and one login again.

> [!warn] Three rules keep it healthy.
> - **No business logic in it.** Routing and composition only. A clever gateway is the monolith growing back.
> - **Run several, behind a load balancer.** Everything passes through it, so one instance is one point of failure.
> - **Nobody goes round it.** One partner calling an internal service directly is coupled to your internals from that day on.

## Why a CDN

The delay users feel is mostly distance, repeated. Take a page that needs 16 one-way trips in all: 3 to open the connection, 2 for the page, 11 for its assets.



```viz
{"type": "what-if", "title": "Same page, different distance", "compute": "tripTime", "inputs": [{"key": "ms", "label": "One-way trip", "min": 10, "max": 250, "step": 5, "value": 200, "unit": "ms"}, {"key": "trips", "label": "Trips the page needs", "min": 4, "max": 30, "step": 1, "value": 16}], "output": {"label": "Time spent travelling", "unit": "ms", "decimals": 0}, "caption": "At 200 ms each: 3.2 s. From an edge server 50 ms away: 0.8 s. The code did not change."}
```

| | **Pull** | **Push** |
|---|---|---|
| How | The CDN fetches on first request and keeps it until its time-to-live ends | You publish every new version to it |
| Suits | Content that changes often | Content that rarely changes |
| Watch out | The first visitor after expiry waits; your origin must be up | Forget to publish and everyone gets the old version |

> [!more] The trick that gives you both
> Put a fingerprint of the content in the file name (`app.3f9c.js`) and let the CDN keep it for a year. A new version is a new name, so it is never stale and never needs purging. Only the small page that names the files needs a short life.

## Architect's move

- Public traffic enters through the gateway; static files never reach your servers at all.
- The CDN also soaks up denial-of-service traffic and hides short outages of your origin.
- Behind the gateway, [load balancers](#/pack/sysarch-data-2026/concept/load-balancing) spread the work and [brokers](#/pack/sysarch-data-2026/concept/message-brokers) take what need not be answered now.


*(Personal study notes paraphrased from M. Pogrebinsky's course, §5. Not affiliated; for personal revision.)*
