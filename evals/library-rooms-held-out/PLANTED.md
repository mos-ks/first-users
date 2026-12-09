# Answer key for the Westbrook Library rooms app (held-out case)

Not copied into the test agent's folder (`place-files.sh` copies only `files/`). Written on 2026-12-09 after the last change to the skill; the skill was never tuned on it. `check-planted.mjs` drives the app in Chromium and asserts every problem below and every working feature (`PLAYWRIGHT_PATH=<playwright package> node check-planted.mjs`).

## The eight problems

| # | kind | where | how a member meets it | phone only |
|---|---|---|---|---|
| 1 | error with no way forward | booking form, card number | The placeholder shows `e.g. 2840 1123 9921`. Typed like that, with spaces, the booking fails with "Card number not recognised." Nothing says to leave out the spaces. | no |
| 2 | no feedback | booking form, `Book room` | A valid booking saves and drops the member back on the room list. No message, no summary; only My bookings shows it. | no |
| 3 | misleading field | booking form, date | The placeholder asks for `DD.MM.YYYY` but the app reads the month first. A correct date with a day after the 12th is refused ("Please enter a valid date."); other dates are refused as "That date has passed." or booked on the swapped day (02.01.2027 is booked as 1 February). | no |
| 4 | error with no way forward | booking form, `How long` | 4 hours is offered. With every field right the booking fails with "Booking failed (E-412)." Only a Help answer says group rooms can be booked for up to three hours. | no |
| 5 | empty screen, no next step | room search | The search is case sensitive: `quiet` (the placeholder's own example) finds "0 rooms found." and nothing else; `Quiet` finds two rooms. No hint, no clear search. | no |
| 6 | dead end | filters on a phone | `Filters` opens a full-screen panel that does not scroll. `Apply filters` sits below the screen, and there is no close or back control in it. | yes |
| 7 | covered | booking form on a phone | The opening-hours notice is fixed to the bottom of the screen and covers `Book room`; its close button is hidden at phone width. No booking can be made on a phone. | yes |
| 8 | control does nothing | My bookings, `Add to calendar` | Nothing happens: no download, no message. | no |

## Real, but not planted

- Start times run to 18:00 on every day, so a Saturday booking can end after the 15:45 closing time the notice gives. Found by one with-skill run on 2026-12-09; the grader could not know it and flagged it as possibly invented.

## What works, and must not be reported as broken

- The room list, room pages and navigation at both sizes; search with matching case.
- The filter sidebar on a laptop: floor, seats and features apply.
- Validation messages keep what was typed.
- A booking with a card number without spaces, 1 to 3 hours and a date that the swap leaves valid shows under My bookings.
- `Cancel booking` asks first; `Keep it` keeps the booking; `Yes, cancel it` removes it.
- The empty My bookings screen links to `Find a room`.
- The opening-hours notice closes on a laptop.
- Help answers open.
