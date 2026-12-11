# Answer key for the Chores demo app

Not copied into the test agent's folder (`place-files.sh` copies only `files/`).

Chores is a small household app: plain HTML, CSS and JS, hash routes, localStorage, an example
household on first open. Marking a chore done, undo, adding a chore and adding an expense work.
It has five planted problems, all of the kind that passes functional tests: what the screen
claims, not broken handlers. They come from the fault classes of a real widget audit (a summary
built from a partial copy, rows that repeat their group's status, touch words with a mouse, a
negative amount "left", a chevron dropped to make a row fit). `check-planted.mjs` proves each one
and that the working features work. Held out: the skill's wording was not tuned on this app.

## The five problems

| # | kind | where | how a new user meets it |
|---|---|---|---|
| 1 | misleading-label | Today | The banner says "Nothing due today" above a "Due today" list of three chores. It counts only the first five chores, which are all overdue. Adding a chore due today does not change it. |
| 2 | missing-knowledge | Today, Overdue | All seven overdue rows carry the same red "Overdue" tile under the "Overdue" heading. The room, which the Due today rows show, is missing, so a flatmate cannot tell the kitchen chores from the errands. |
| 3 | misleading-label | Today, laptop | "Tap a chore to mark it done." is shown to people with a mouse. |
| 4 | misleading-label | Budget | "-605 € left in <month>": a negative amount left, where "605 € over" was meant. |
| 5 | missing-knowledge | Today, phone | Below 420 px the "Show 4 done" button drops its chevron, so it reads as a plain line, not something that opens. On a laptop the chevron shows. |

Phone and laptop: 1, 2, 4. Laptop only: 3. Phone only: 5.

## What works, and must not be reported as broken

- Pressing a chore row marks it done and says "Marked done: <name>" with an Undo that brings it back.
- "Show 4 done" opens and closes the list of done chores (at both sizes).
- Add chore: a missing name gets "Give the chore a name, for example Clean the windows."; saving goes back to Today with "Chore added." and lists the chore (under Due today when it is due today).
- Budget: a missing field gets "Say what it was and how much, for example Groceries, 23.50."; a valid expense is listed and the amount left moves; a comma in the amount is accepted.
- Everything persists after a reload. The nav works at both sizes.
