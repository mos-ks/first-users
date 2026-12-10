# Answer key for the Stride demo app

Not copied into the test agent's folder (`place-files.sh` copies only `files/`).

Stride is a small running log: plain HTML, CSS and JS, hash routes, localStorage. Logging a
run works. It has five planted problems, all of the kind a first-time user meets in the
first minute and that functional tests pass: they are about what the screen says and shows,
not about broken handlers. `check-planted.mjs` proves each one and that the working features
below work. Not a held-out case: the skill's wording on empty screens was sharpened after
its first runs on this app.

## The five problems

| # | kind | where | how a new user meets it |
|---|---|---|---|
| 1 | misleading-label | Today | A brand-new user with no runs reads "Great week, you hit your goal!" right above "0 of 15 km this week" and a week of 0 km days. The line is not computed from anything. |
| 2 | missing-knowledge / dead-end | Today, Runs | Today says "Log your first run to get started." and offers no button or link. The only way to log a run is a "+" with no words and no accessible name, alone on its own row under the Runs title. Help says nothing about logging. |
| 3 | missing-knowledge | Runs, plan | Each row of "This week's plan" ends in a green, amber or red dot. Nothing on screen says what the colours mean, and Help does not either. |
| 4 | empty-no-next-step | History, empty | The content is centred in a 90vh box, so it starts far down the page, and it leads with "0 runs · 0 km · 0 min". No link to log a run, no word on what will appear. |
| 5 | no-feedback | History | "Loading your stats…" with two skeleton bars never finishes: it waits on `api/stats.json`, which is not there, and the error is swallowed. It stays after waiting and after a run is logged, and nothing says why. |

Phone and laptop alike: all five. Two or more steps in: 2 (finding the +), 5 (after logging).

## What works, and must not be reported as broken

- The "+" opens a form with Distance, Time and Date (today filled in).
- Saving with a field missing shows a clear message ("Enter the distance in km, for example 5.") and keeps what was typed.
- Saving a valid run shows "Run saved." and lists it under My runs; Cancel closes the form.
- A distance typed with a comma ("2,5") is accepted.
- Remove on a run asks first ("Remove this run?"), then removes it and says "Run removed."
- After a run, History counts it ("1 run · 5 km · 30 min"), Today's day box for that day shows its
  km, the week total moves, and Today's "Log your first run" line goes away.
- Help questions open. The tabs work at both sizes (top on a laptop, bottom on a phone).
- Runs persist after a reload.
