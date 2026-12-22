# Choosing a store: what are you willing to give up?

> There is no best database. There is the property you cannot lose, and the ones you can.

> [!key] **Relational** databases give you a fixed schema, joins and **ACID** transactions. **Non-relational** ones give those up for flexible records and fast simple reads. Big files belong in neither: use an **object store** (cheap, unlimited, HTTP) or a **distributed file system** (fast, editable).

## ACID, told as a money transfer

Move ₹100 from A to B: two writes that must look like one.

| Letter | Promise | In the transfer |
|---|---|---|
| **Atomicity** | All of it or none of it | A is never debited without B being credited |
| **Consistency** | The rules still hold after commit, and later reads see it | A transfer that breaks a rule is refused |
| **Isolation** | Transactions running together don't see each other half done | A report run midway sees before or after, never between |
| **Durability** | Once committed, it survives a crash | The payment is still there after the power cut |

> [!tip] Easily confused: **isolation** is about *other people at the same time*. **Durability** is about *failure afterwards*.

## The non-relational three

- **Key/value** (Redis, DynamoDB): a giant dictionary. Sessions, counters, and above all a **cache** in front of a slower database.
- **Document** (MongoDB): self-describing records that needn't match each other. Profiles, content.
- **Graph** (Neo4j, Neptune): records plus the links between them. Fraud rings, recommendations.



```viz
{"type": "annotated", "title": "Name the thing you cannot lose", "prompt": "Tap each.", "points": [{"label": "Joins + transactions", "value": 4, "note": "Relational. Billing, orders, anything where two records must agree."}, {"label": "Speed on one key", "value": 4, "note": "Key/value. You know the key, you want the value, nothing else matters."}, {"label": "Records that vary", "value": 3, "note": "Document. Each item has its own fields; forcing one table means a hundred empty columns."}, {"label": "The links themselves", "value": 2, "note": "Graph. The question is \"who is connected to whom, three steps out?\""}]}
```

## Big files

| | Object store (S3) | Distributed file system |
|---|---|---|
| Looks like | Buckets of objects over HTTP | Folders and files |
| Changing a file | Replace it with a new version | Edit or append in place |
| Speed | Lower | Higher |
| Best for | Uploads, web media, backups, archives | Heavy file processing |

Object stores also come in temperatures. Data you read daily sits in the hot, expensive tier; the seven-year legal archive sits in the coldest one, which costs little to keep and is slow or dear to fetch from.

> [!more] One system, several stores
> Real systems mix: accounts and billing in a relational database, sessions in a key/value store, uploads in an object store with only their *address* in a table. Choose per kind of data, not per company.

## Architect's move

- Write down the properties you need and rank them **before** naming a product.
- Then ask how it grows: see [replication, partitioning and CAP](#/pack/sysarch-data-2026/concept/replication-and-cap).


*(Personal study notes paraphrased from M. Pogrebinsky's course, §6. Not affiliated; for personal revision.)*
