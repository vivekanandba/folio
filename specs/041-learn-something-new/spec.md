# Spec 041 — Learn something new

**Status:** approved by the owner on 2026-12-23, with the proposal taken on all
four questions; implemented in the same PR
**Constitution check:** Art. III (the daily queue changes: invariant and tests
in the same PR); Art. VII (existing progress must keep every recall it has
earned); Art. VIII (a recall card asks about something the learner has met).

## Why (the learner's problem)

"Learn something new" on Today opens recall cards for concepts the learner has
never read. They are taken in catalog order, four a day, so it always begins
with the first finance hall, and there is no way to choose another.

Asking first and teaching later is the wrong way round, and it does harm: the
learner grades themselves "Again" on something they were never told, and the
scheduler records a lapse for it.

The right path exists: on a concept page it is Learn, Practice, Review.

## What (user-visible behavior)

**Learned** means: "Mark as learned" was pressed, or a walkthrough of the
concept was finished. Walkthroughs finished before this change count, and so
does a concept that already has a recall history. Nobody is sent back to the
start.

1. When nothing is due, Today offers "Learn something new" as its main action.
   When something is due, "Start the review" stays the main action and "Learn
   something new" is a second, quieter link.
2. "Learn something new" starts on the hall the learner last worked in, and
   another hall can be chosen (question 4 for how). A learner with no history
   starts on the first hall.
3. It opens the hall's next stop, the one the hall page offers. **If that stop
   is an exercise and one of its concepts is not learned yet, the concept page
   opens instead** (question 1). A stop can have several concepts: the first
   unlearned one in the hall's order opens, that page leads on to the next
   unlearned one, and to the stop only when none is left.
   The same rule is behind every "Next": the hall page, the end of a session,
   Today's "Where you stopped". Otherwise the unread exercise would only be one
   tap further away.
4. When every stop is played but a concept is still not learned, that concept's
   page opens. A hall is finished when every stop is played **and** every
   concept is learned. It has nothing new to offer, so "Choose another hall"
   takes the button's place, with a link to revisit the finished hall beside it.
5. A concept enters the recall queue once it is learned, and its first recall
   is due the next day, also when its exercises are played in the same sitting.
   Learning it again, by a second walkthrough or the
   button, never moves a recall date it already has. Progress carried over from
   the very first version of the app has walkthroughs but no recall dates: those
   concepts count as learned and are due on the day after the update.
6. Today's review holds due and overdue concepts only. With none, it says so
   and offers "Learn something new".
7. Every place that says something is due agrees with the queue: Today's
   heading and counts, the hall page, the concept page, the report, the Floor.
8. Nobody loses anything: a concept with a recall history from before this
   change stays in the queue on its present date.

## What the content looks like today (measured on bcb07f4)

| | |
|---|---|
| Halls | 38 |
| Concepts | 172 |
| Concepts with no walkthrough | 14 |
| Concepts whose first stop, wherever on the route, is an exercise | 35 (those 14 among them) |
| Halls whose very first stop is an exercise | 1: `finance-mfi-2026-07`, a detective case |
| Exercises met, in route order, before all their concepts had a walkthrough | 51, of which 23 have several concepts |
| Concepts with no walkthrough and no stop of their own | 1: `flexi-cap-vs-multi-cap` |

The hall that a new learner would be given by default is the one that begins
with a detective case. So "open the next stop" alone would still test an unread
concept.

## Not in scope

- Syncing progress between devices.
- Changing sessions, their mix or any pack content.
- The Floor and the visual design. The hall choice uses parts that exist.
- A daily limit on new concepts. The learner chooses what to open, so there is
  nothing left to ration.

## Acceptance criteria — each line names its gate

- [x] Walkthroughs finished before the change count as learned, and so does a
      recall history *(gate: tests/srs.test.ts and tests/learn.test.ts, old stores)*
- [x] The queue never holds a concept that was not learned and has no recall
      history *(gate: tests/srs.test.ts)*
- [x] Finishing a walkthrough, and marking as learned, each put the first
      recall on the next day, and neither moves a date already set
      *(gate: tests/progress-router.test.ts)*
- [x] A store from before the change keeps the same due concepts on the same
      dates *(gate: tests/srs.test.ts, with a store of the old shape)*
- [x] "Learn something new" starts on the last hall worked in, and a chosen
      hall leads where the hall page's own "Next" leads, or to a concept page
      under rules 3 and 4 *(gate: tests/learn.test.ts, over every shipped hall)*
- [x] Following "Learn something new" again and again finishes every hall: no
      concept is left unlearned, and it never offers the same page twice in a
      row once that page's step is done *(gate: tests/learn.test.ts, walked over
      every shipped hall)*
- [x] With unread concepts in the store and nothing due, the review page offers
      no cards *(gate: tests/learn.test.ts)*
- [x] Today, hall, concept page, report and Floor call a concept due only when
      the queue does *(gate: tests/learn.test.ts, one store, all five)*
- [x] Today and the hall choice read at 390px and 1280px in both themes, with
      no sideways scrolling *(gate: npm run e2e)*

## Questions, as put to the owner

Answered on 2026-12-23: the proposal, for all four.

1. **A next stop that is an exercise on an unread concept.** Proposal: open the
   concept page first, as in rule 3. The alternative is to open the exercise
   anyway: simpler, and for 35 concepts it repeats the problem this spec is
   about.
2. **An exercise finished on a concept that is not learned.** Today every
   finished session puts all its concepts into the queue, a closing quiz all of
   them at once. The brief says only learning does. Proposal: follow the brief.
   The exercise counts as played and moves mastery, but the concept gets no
   recall date until it is learned. The price: whoever only plays exercises
   gets no recalls, until rule 4 leads them to the unlearned pages. The
   alternative is that passing an exercise also counts as learned.
3. **"The hall last worked on."** The brief names `lastPackId`. That field is
   also moved by review cards, so after a mixed review it names whichever hall
   the last card came from. Today's "Where you stopped" card already avoids it
   and takes the hall of the last session played. Proposal: use that same rule
   here, and count "Mark as learned" as working in a hall too, so that someone
   who only reads is also led back to the right one.
4. **How the choice looks.** Proposal: the button goes straight to the last
   hall and names it ("Learn something new in Networking"), with "Choose
   another hall" beside it, leading to the Halls page (to that hall's floor since
   specs/048). That is one tap for the
   usual case. The alternative is that the button always opens a list of halls
   first: 38 of them, long on a phone.
