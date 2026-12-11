---
name: first-users
description: Usability-test a running web app as simulated first-time users before real people get stuck. Picks 2-4 kinds of user and their goals in their own words, then walks each goal in a headless browser at phone and desktop size, choosing every step only from what is on screen, never from the source. Records each place a person gets stuck (dead end, dead button, misleading label, lost input, error with no way on, empty screen, control cut off on a phone, no feedback), plus first-screen faults tests miss (a lone "+", unexplained dots, a screen that looks broken, contradictory copy, a "nothing due" over a full list, rows that all look the same), with a screenshot, gives a verdict per goal and writes one ranked report with fix batches. Use it for requests like "check it the way real users would", "go through the app as a user", "she couldn't book on her phone, see what happens", "is it ready to show people", "where do users get stuck", a usability test or a persona walkthrough. Not for layout checks of known screens, scripted E2E suites, code review or native mobile apps.
---

# First users

Use the app as a stranger would, write down where they get stuck, and hand back a ranked list.
You are not reviewing code and you are not fixing anything.

The rules:

- **Decide from the screen, never from the source.** While walking, do not open the app's
  HTML, JS, CSS, routes or tests. A person cannot, and knowing that a handler exists is
  exactly what hides a button that does nothing for them. Source is for afterwards, to locate
  a fix.
- **Goals, not features.** "Borrow a ladder for tomorrow evening" finds problems. "Test the
  booking form" finds that the form renders.
- **Every stuck point has a screenshot and the steps that led there.** No screenshot, no
  finding. A plausible guess from the code is not a finding.
- **Nothing appears on the user's screen.** The browser is headless and there is no headed
  switch. Stop only what you started.
- **Report, do not fix**, unless asked. Say what you could not test.
- **A builder's "all good" is not evidence**, and neither are passing tests. Walk it anyway.

Scripts are in `scripts/` next to this file. Call them by absolute path, and use `python3`
where `python` is not Python 3.

## Before you start

1. **The app, running.** Either a URL the user already serves (dev server, staging), or a
   built folder (`dist/`, `build/`, a static site root) that you serve in step 1. Prefer a
   local or staging copy over production.
2. **Permission, if it is not on this machine.** Walk only an app the user owns or may test.
   For anything that is not `localhost`/`127.0.0.1`, ask first, and ask separately before
   submitting forms that create accounts, send messages, pay or delete. `walk.mjs` refuses
   both until you pass `--allow-remote` and `--allow-submit`. Never type real credentials.
   Use test credentials the user gave you for this, or stop at the login wall and say so.
3. **Playwright is present.** `walk.mjs` needs Node 18.3+ and an existing Playwright with
   Chromium. See [references/walking.md](references/walking.md) for where it looks. Never
   install anything. If it is missing, give the user the install commands and stop.
4. **A scratch folder** outside the project's tracked files (the OS temp dir, or a
   git-ignored folder). Sessions, screenshots, `findings.json` and the report go there.
5. **Who the users are.** If the user named them, use theirs. If not, do step 2 first and
   tell the user who you picked. Do not wait for approval unless they asked to choose.

## Procedure

### 1. Get a URL you can trust

Every step runs in a shell. Use whichever shell tool you have (Bash, PowerShell or another); if one is denied, try the other before you stop, and stop only when none is allowed.

For a built folder, start `serve.py` in the background and keep its first stdout line:

```
# any shell, as a background job of your tool (Claude Code: run_in_background)
python scripts/serve.py <build-dir> --pid-file <scratch>/server.json

# PowerShell, hidden, URL written to a file
Start-Process python -WindowStyle Hidden -RedirectStandardOutput <scratch>\url.txt `
  -ArgumentList 'scripts\serve.py','<build-dir>','--pid-file','<scratch>\server.json'

# macOS / Linux / Git Bash
python3 scripts/serve.py <build-dir> --pid-file <scratch>/server.json > <scratch>/url.txt &
```

Add `--spa` when the app uses client-side routes without `#`. Why not `file://`: pages
opened from disk cannot `fetch()` their own data in headless Chromium, so you would report
error screens no visitor sees. Why a fresh server: one already on a port may serve an old
build. `Start-Process` without `-WindowStyle Hidden` opens a console window.

**Verify:** the URL answers 200 (`curl -sI <url>`; in Windows PowerShell 5.1 type
`curl.exe`). If the user's own dev server is the target, check that instead and start nothing.

### 2. Pick the people and their goals

Open the first screen once (`node scripts/walk.mjs --session <scratch>/look --viewport
desktop "goto:<url>"`) and read what the app says it is for. Then write down:

- **2 to 4 kinds of user**, each with a screen size and one line of situation: "after-work
  borrower, phone, on the bus", "never seen it, laptop, got the link from a friend". Include
  at least one phone user and one who has never seen the app. A first-time user starts with
  empty storage, which a fresh session gives you.
- **3 to 5 goals per user, in their words**, each with a plain test for "done". Cover the
  first thing the app promises, one way back out (cancel, undo, change), and one thing that
  only comes up later (find what I did, do it again).

Take goals from the first screen's promises, not from a list of features in the code.
[references/personas-and-goals.md](references/personas-and-goals.md) has patterns and the
goals people forget.

**Verify:** every goal is something a person wants, and none names a component, route or
field. Tell the user the list in a few lines before the long part starts.

### 3. Walk each goal, one step at a time

One session per user: `--session <scratch>/<user>` with `--viewport phone` (390x844, touch)
or `--viewport desktop` (1440x900). The browser stays open between calls, so the page, typed
input and storage carry over, the way they do for a person.

```
node scripts/walk.mjs --session <scratch>/evening --viewport phone "goto:<url>"
node scripts/walk.mjs --session <scratch>/evening "click:Extension ladder"
node scripts/walk.mjs --session <scratch>/evening "type:Your name=Dana" "click:Continue"
```

Each call prints the screen as a person meets it: text, the controls they can reach, what is
`CUT OFF` or `COVERED`, what is still loading, unnamed coloured dots, claims worth a second look, what is below the fold, a `felt:` list (a click that changed nothing,
errors, failed requests) and a screenshot path. Actions name controls by their visible
words, never by selector: `click`, `type`, `select`, `press`, `scroll`, `back`, `wait`,
`goto`. Full list: `--help` and [references/walking.md](references/walking.md).

How to walk:

- **Read the view, pick the one action that person would take next, run it, read again.**
  Chain two or three actions only when the screen cannot change in between (filling a form).
  Long chains hide the step where it went wrong.
- **Use `goto` only for the start URL** or an address the person would really have. Jumping
  to a deep link you worked out skips the navigation, and a missing way in is a finding.
- **Look at the screenshot** (the Read tool shows images) at every stuck point, on every new
  kind of screen, and whenever the text view surprises you. The text view cannot show that
  a label looks disabled or that two things overlap.
- **Read every first screen as a stranger, before doing anything on it.** What does it say
  is here, and does that match what it shows? Is the first thing it asks for reachable from
  it? Would a newcomer know what each colour, dot and bare icon means? Is anything still
  loading after `wait:5000`? An empty screen is a stuck point of its own when its content
  starts halfway down (look at the screenshot), when it leads with zero counts, or when it
  offers no next step: record it even when a bigger problem, such as a loader that never
  finishes, sits on the same screen. Does every summary line agree with the list under it
  ("Nothing due today" above three chores due today)? Can the rows of one group be told apart?
  Do the words fit the pointer (tap on a phone, click with a mouse), and does every amount read
  right ("-605 € left")? These faults pass every functional test, so only a walk
  finds them. The kinds are in
  [references/stuck-points.md](references/stuck-points.md#first-screen-faults-that-pass-every-test).
- **Make one honest mistake per form.** Leave out a field or type what a hurried person
  would. Then check: is the error clear, and is what you typed still there?
- **After every action that should do something, ask whether the screen said so.** Saved,
  sent, booked, deleted: if you cannot tell, neither can they.
- **Do what the persona would do, including the awkward choice.** The evening user picks
  an evening slot. The user in a hurry picks today. Convenient test data walks around bugs.
- **Stop like a person.** After about 15 steps on one goal, or three tries at the same
  wall, the verdict is gave up. Do not rescue the goal with knowledge the screen never gave.
- **A wall ends the verdict, not the walk.** Once a goal is `gave-up`, record the stuck
  point, then step around it the way the person could after it is fixed (pick an option
  that is reachable, such as a visible time instead of the cut-off one) and carry on to the
  end of the goal. Record what you meet there too, and say in the record that it lies
  behind the first wall. A walk that stops at the first wall hands the user one problem per
  rerun, and the second wall is often the worse one.
- **Do every goal at both sizes** when the user asked for both, or when a problem was
  reported on one. Phone-only problems are invisible from a laptop, and a phone user may
  have no way in to a whole area (no link to it at that size). For each phone finding, run
  the same goal to its end on desktop, so the report can say "phone only: on a laptop the
  booking completes".
- **Try the side doors.** On each screen a goal passes through, some user also uses the
  other controls a curious first-timer would tap: save, ask, share, sort, a second tab.
  Try them when you first meet them, before the main goal is done: a button can do nothing
  for a newcomer and work once they have booked, saved or signed in, so a try afterwards
  proves little. Before you finish, every control you saw on those screens has been tried
  once by someone in a first-visit state.
  "Not tested" is for what you could not reach (a login wall, a payment), not for buttons
  that were on screen.

**Verify after each call:** the first line says `headless`. Exit code 0 means the actions
ran, 1 means one could not be done (the reason is the finding or your typo), 2 means the
harness broke. A harness failure is never a usability verdict.

### 4. Write each stuck point down when it happens

Append to `<scratch>/findings.json` as you go. Memory of step 4 is poor by step 40. One
record per stuck point: persona, goal, screen, kind, what happened in one or two plain
sentences, the steps that led there, the screenshot path, severity, and `blocked: true` if
it is why the goal was given up. Shape and rules:
[references/json-format.md](references/json-format.md).

The kinds, and how each shows up in a walk, are in
[references/stuck-points.md](references/stuck-points.md): dead end, control does nothing,
vague or misleading label, lost input, error with no way forward, empty screen with no next
step, cut off or unreachable, no feedback, missing knowledge.

Before recording, **do the step once more**. If it does not happen twice, note it as seen
once and do not count it. `NOTHING CHANGED`, `CUT OFF` and `COVERED` are leads, not
verdicts: a disabled button with a visible reason is fine, and so is a link to the page you
are on.

Severity is about the person, not the code:

| severity | meaning |
|---|---|
| blocker | the goal was given up, or something of theirs was lost or deleted without asking |
| major | they got there, but with wrong turns, retyping or real doubt |
| minor | noticed, cost a moment |
| cosmetic | looks off, cost nothing |

### 5. Give every goal a verdict

`done`, `friction` (done, but it cost steps or trust) or `gave-up`, with the step count from
the session's `log.jsonl`. Record goals that went well too. The report needs them, and "7 of
9 goals done" is what tells the user how worried to be.

### 6. Only now, open the source, and only if it helps

If the user wants pointers to fixes, read the code for the top findings and add a
`where to look` note. Do not add findings from reading. If the code suggests a problem you
did not meet, go back and walk into it, or list it under not tested.

### 7. Build the report

```
python scripts/report.py <scratch>/findings.json --out <scratch>/report
```

It merges the same stuck point reported by several users (same screen, same kind, similar
words), ranks by goals blocked, then people affected, sorts into three fix batches, flags a
severity the evidence does not support, masks emails and key-like strings, and writes
`report.html` (screenshots embedded, one file) and `report.md`. Exit 1 means at least one
goal was given up, 0 none, 2 bad input.

**Verify:** read `report.md`. Check that merges are right (two different problems on one
screen must stay apart, so reword one if they were merged), that nothing private from the
app is quoted, and that "Not tested" is filled in honestly. Do not open the HTML on the
user's screen unless they ask. Give the absolute path.

### 8. Stop what you started

```
node scripts/walk.mjs --session <scratch>/<user> --close      # each session; prints "browser closed (pid N)"
python scripts/serve.py --stop <scratch>/server.json          # prints "stopped pid N ... (port is free)"
```

Close every session folder you made, including the `look` session from step 2: a forgotten
one keeps a hidden browser alive for 15 minutes and holds the scratch folder open. Both
commands stop exactly the process recorded for them. Never use `pkill`, `killall`,
`taskkill /IM` or anything that matches by name: it can hit the user's own browser. If one
will not stop, end that PID only: `kill <pid>` (macOS, Linux, Git Bash),
`Stop-Process -Id <pid>` (PowerShell), `taskkill /PID <pid> /T /F` (cmd).

**Verify:** each `--close` printed `browser closed` or `no browser running`, and `--stop`
printed `port is free`. A forgotten session closes itself after 15 idle minutes.

## Failure and recovery

| Symptom | Likely cause | Do this |
|---|---|---|
| `could not load Playwright` | not installed where it looks | find one ([walking](references/walking.md)); pass `--playwright`; else give install commands and stop |
| `could not launch headless Chromium` | browser binaries missing | `--channel chrome` or `--channel msedge` if installed; else the user runs `npx playwright install chromium` |
| `nothing on this screen is called ...` | your wording, or it truly is not there | use a name from the printed list. If a person would look for it and it is absent, that is a finding |
| `N controls match` | same words twice | add `#2`, or the role (`click:button=Save`) |
| `not on this machine` / `submits a form` | the safety stop | ask the user, then `--allow-remote` / `--allow-submit` |
| note: `the browser was started again` | idle timeout or a crash | storage and URL are back, in-page state is not. Redo the goal from its start |
| every click "changed" on a ticking page | the page changes by itself | judge from the screenshot before and after |
| blank or near-empty text view | canvas or WebGL UI | say it under not tested. This skill reads text and controls |
| a login wall | no test account | stop there, record what a newcomer sees, ask for test credentials |
| results differ between two runs | animation, slow data | add `wait:` and repeat. Never report a finding you saw once |

## Report back

Short, verdict first, in the chat. The detail is in the report.

```
First-users walk: 3 simulated users, 8 goals, headless (nothing was shown on your screen)

Goals: 1 done, 3 done with friction, 4 given up

| user (screen)                | goal                                   | verdict  | steps |
|------------------------------|----------------------------------------|----------|-------|
| After-work borrower (phone)  | borrow the ladder for tomorrow evening | gave up  | 9     |
| Never seen it (desktop)      | book it for tomorrow instead           | done     | 9     |

Fix first (stopped a goal or lost something):
1. Confirm booking is under the tab bar on a phone: /borrow, step 3. shots/014.png
2. ...
Fix next: ...
Polish: ...

Report: <absolute path>/report.html (not opened)   Screenshots: <absolute path>
Not tested: <what and why: login, payment, tablet, home-screen or OS widgets, real people's patience>
Cleanup: 3 browsers closed (the pids recorded in their sessions), server stopped by its pid file, port free
```

For each "fix first" item, give the taps in order that lead to it ("Home, Extension ladder,
Borrow this, Tomorrow, then the time row"), so the user can meet it themselves in a minute.

Do the cleanup before you write this, and make it your last message. If a notice arrives
afterwards (a background server job ending, say), answer it with the whole report again,
never with "the report above stands": in a headless or CI run only the last message is kept.

Say plainly that simulated users are not real ones: this shows where to look first.

Leave these to the user, and ask instead of guessing:

- whether to fix now, and how many batches;
- whether a flagged label, empty state or missing path is intended;
- whether you may walk a non-local copy, and submit forms there;
- which users matter most, if your picks were wrong;
- whether to open the report on their screen.
