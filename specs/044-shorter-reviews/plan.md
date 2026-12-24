# Plan 044 — Shorter reviews, and every card gets its turn

**Spec:** ./spec.md  **Status:** executed

`cardsForRound(cards, round, size)` is pure. The round is a new optional field
on the concept's state, `recalls`, counted by the daily review alone.
`reviewCount` was there already but also counts sessions: two exercises between
two reviews would skip cards, and by an even step the same ones every time.
A state without the field starts at the first cards.
