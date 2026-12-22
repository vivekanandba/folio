# Load balancing: one address, many servers

> Clients should know one address. Everything behind it should be free to change.

> [!key] A **load balancer** puts one stable address in front of many servers. That single step buys **scalability** (add servers unseen), **availability** (route only to healthy ones), **throughput**, and **maintainability** (drain a server, upgrade it, put it back). Across data centres, a **global** load balancer (GSLB) picks the building; the local one picks the server.

## Why not just give clients the list?

Because then every client depends on your topology. Add, remove or move a server and every client must change. A load balancer turns "which server?" into your private business.

## Four ways to balance

| Kind | How it routes | Sees server health? |
|---|---|---|
| **DNS** | Hands out a list of server addresses, in rotation | ❌ |
| **Hardware** | A dedicated device forwards each request | ✅ |
| **Software** | A program (HAProxy, NGINX) does the same on ordinary machines | ✅ |
| **GSLB** | Answers DNS queries with the best *region's* address | ✅ |

> [!warn] **DNS alone is a weak balancer.** It rotates blindly, it exposes your servers' real addresses, and clients cache its answer. When a server dies, they keep calling it until the cached entry expires.



```viz
{"type": "annotated", "title": "Which question does each one answer?", "prompt": "Tap each.", "points": [{"label": "DNS", "value": 1, "note": "\"What is the address of this name?\" Simple and cheap, but blind to health and load."}, {"label": "GSLB", "value": 4, "note": "\"Which data centre should this user go to?\" Weighs location, health, traffic and response time."}, {"label": "Load balancer", "value": 3, "note": "\"Which server in this data centre?\" Checks health and spreads work by load or open connections."}]}
```

## Global load balancing

A hardware or software balancer has to sit next to its servers, so roughly one balancer serves one data centre. The GSLB sits above them: it watches every region, sends each user to a good one, and moves everyone off a region that dies. Because it answers through DNS, cached answers still have to expire, so that move takes a little while.

Each data centre runs **several** balancers, all registered with the GSLB. One balancer would be a single point of failure: exactly what you added it to remove. The same reasoning as [availability](#/pack/sysarch-lss-2026/concept/quality-attributes), applied to the front door.

> [!more] Layer 4 or layer 7?
> A **layer 4** balancer forwards TCP or UDP without reading it: fast, works for any protocol. A **layer 7** balancer reads the HTTP request, so it can route `/images` and `/checkout` to different services and end the TLS connection. Use 7 at the edge, 4 where every hop's latency counts.

## Architect's move

- Put one address in front of every group of servers, and at least **two** balancers behind that address.
- Reach for a managed balancer first; run HAProxy or NGINX when you need the control.
- Add a GSLB when you have a second region, not before.


*(Personal study notes paraphrased from M. Pogrebinsky's course, §5. Not affiliated; for personal revision.)*
