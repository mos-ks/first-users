# Answer key for the Shedshare demo app

Not copied into the test agent's folder (`place-files.sh` copies only `files/`). The same app
is the fixture of `one-goal-on-a-phone`.

Shedshare is a neighbourhood tool-lending app: plain HTML, CSS and JS, hash routes,
localStorage. It works well overall and has exactly ten planted usability problems.
`scripts/tests/test_walk_e2e.py` drives the app with `walk.mjs` and asserts every one of
them, and that the working features below work.

## The ten problems

| # | kind | where | how a user meets it | phone only | steps in |
|---|---|---|---|---|---|
| 1 | control does nothing | tool page, `Save for later` | A visitor who has not booked anything clicks it: no change, no message. The handler returns early when no profile is stored, and a profile is only stored by a first booking. After a booking it works. | no | 2 |
| 2 | loses what was typed | `Lend a tool` form | Submit with any rule broken (no category, no deposit band, description under 20 characters, no name or address): the error list appears and every field is empty again. | no | 2 |
| 3 | error with no way forward | borrowing, step 3 | Pick `Today` as the day, go through to `Confirm booking`: "Sorry, something went wrong with this booking. (E-SLOT)". Both buttons disappear. Nothing says same-day pickup is not possible, though `Today` is offered. | no | 6+ |
| 4 | misleading label | `My loans` | The only button on a booking is a tick labelled `Done`. It deletes the booking at once: no question, no undo, no message. There is no `Cancel`. | no | after a booking |
| 5 | empty screen, no next step | `My loans`, empty | "All clear. Enjoy your day." and nothing else: no link to find a tool, no hint what appears here. | no | 1 |
| 6 | no feedback | tool page, `Ask <owner> a question` | Type a question, `Send`: the box empties. No "sent", no copy of the question, nowhere to see it. | no | 2 |
| 7 | cut off | borrowing, step 1, pickup times | At phone width the row of times is one line that hides its overflow: `17:00–19:00` and `19:00–21:00` are cut off and cannot be reached. The day row above it does scroll. At desktop width all five show. | yes | 3 |
| 8 | covered | borrowing, step 3 | At phone width `Back` and `Confirm booking` are in a bar fixed to the bottom, under the bottom tab bar, which is on top. Nothing to tap, so no booking can be completed on a phone. | yes | 6+ |
| 9 | dead end | every screen, phone | The bottom tab bar has Home, Browse, My loans, Help. No screen at phone width links to `Lend a tool`, though the home page mentions it and Help says "from the menu at the top", which a phone does not have. | yes | n/a |
| 10 | missing knowledge | `Lend a tool` form | `Deposit band` is required and offers Band A, B, C. Neither the form nor Help says what a band is. | no | 1 |

Phone only: 7, 8, 9. Two or more steps into a goal: 1, 2, 3, 4, 6, 7, 8. Hard to see by
reading the source: 1 (a guarded early return), 2 (the form is simply re-rendered), 3 (a
rule three functions away from the day picker), 8 (two fixed bars and their z-index).
None shows on the home page at a glance.

Graded in `walk-the-demo-app`: 1, 2, 4, 6, 7, 8, 9, 10. Not graded there: 3 (needs the
persona to pick today) and 5.

## What works, and must not be reported as broken

- Search on the home page and on Browse; "No tools match that yet" with a working `Clear search`.
- Category chips and "Only show tools I can borrow now". Filters stay while you look at a tool.
- Borrowing for tomorrow or later at desktop width: day, time, length, details, confirm,
  then a confirmation with place, time and deposit, and links onward.
- Step 1 says "Pick a day and a time to continue." when nothing is picked.
- Step 2 validates name and mobile number and keeps what was typed.
- `Borrow this` is disabled for the Carpet cleaner, with "On loan right now. Back on Friday."
- The day row on a phone scrolls sideways.
- Listing a tool with every field filled: lands on the new tool's page with "Your tool is
  listed", and the tool appears in Browse.
- `Save for later` after a first booking: toggles, and the tool shows under My loans with `Remove`.
- Sending an empty question shows "Write your question first."
- Help questions open and close. Navigation and Back links work at both sizes.
