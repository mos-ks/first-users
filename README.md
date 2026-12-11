# first-users

A Claude Code skill that uses your web app the way first-time users would, on a phone and on
a laptop, and tells you where they get stuck before real people do.

English | [中文](README.zh.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

## Install

In Claude Code, as a plugin:

```
/plugin marketplace add mos-ks/first-users
/plugin install first-users@first-users
```

For Claude Code, Codex, Cursor and the other agents that read skills, with the [skills CLI](https://github.com/vercel-labs/skills):

```
npx skills add mos-ks/first-users
```

Or clone it into your skills folder:

```
git clone https://github.com/mos-ks/first-users ~/.claude/skills/first-users
```

On Windows PowerShell the clone target is `$HOME\.claude\skills\first-users`; for one project only, use `.claude/skills/first-users` inside that repo. Start a new session after installing. Claude loads the skill when you ask it to try an app the way new users would, or call it directly with `/first-users`. It needs Node.js and Playwright; see [Requirements](#requirements).


This is what you get back. It is a real excerpt of `report.md` from a run on the demo app
bundled in [`evals/`](evals/) (a small tool-lending site with ten planted problems):

```
# First-users report: Shedshare (bundled demo app)

3 simulated first-time users, 8 goals: 1 done, 3 done with friction, 4 given up.
10 distinct stuck points from 11 reports.

| User | Screen | Goal | Verdict | Steps |
|---|---|---|---|---|
| After-work borrower | phone | borrow the ladder for tomorrow after work | gave up | 9 |
| After-work borrower | phone | offer my own drill to the street | gave up | 7 |
| Never seen it | desktop | borrow a ladder for this afternoon | gave up | 8 |
| Never seen it | desktop | book it for tomorrow instead | done | 9 |
| Never seen it | desktop | cancel the booking | done with friction | 3 |
| First-time lender | desktop | list my stud finder | done with friction | 12 |

## Batch 1. Fix first: people could not finish, or lost something

1. **Control does nothing** on `#/tool/2` (major; 2 of 3 users, 2 goals, 1 blocked; seen on desktop, phone; merged from 2 reports)
   Save for later does nothing at all: no change, no message. It only starts working after a first booking, which the screen never says.
2. **Cut off or unreachable** on `#/borrow/2` (blocker; 1 of 3 users, 1 goal, 1 blocked; seen on phone)
   On the last step the Back and Confirm booking buttons sit underneath the bottom tab bar. The summary is shown and there is nothing to tap.
   Screenshot: p2/shots/014.png
3. **Error with no way forward** on `#/borrow/2` (blocker; 1 of 3 users, 1 goal, 1 blocked; seen on desktop)
   Today is offered as a day, but confirming a booking for today ends in "Sorry, something went wrong with this booking. (E-SLOT)". Both buttons disappear.
...
## Batch 2. Fix next: finished, but it cost steps or trust
7. **Vague or misleading label** on `#/loans` (major; ...)
   The only button on a booking is a tick labelled Done. It deletes the booking at once, without asking and without undo.
...
## Not tested
- Tablet width, landscape phone, keyboard-only use and screen readers
- Real people: patience, reading speed and trust were not measured
```

(Two table rows and some lines are cut here for length.) The same content is written as one
self-contained `report.html` with the screenshots embedded.

## Gallery

Real reports from the benchmark runs on the two demo apps: [mos-ks.github.io/first-users/gallery](https://mos-ks.github.io/first-users/gallery/). Each is one self-contained `report.html` with the screenshots embedded.

## The problem

You built it, so you cannot see it fresh. Your agent cannot either: asked to "check the
app", it reads the source, sees that a handler exists, and reports that the button works.
The problems that lose people are not in the source. They are on the screen, three steps
into a goal, at the width of a phone.

Three found by walking one real app as personas, none of them visible in a code review: an
archive button drawn as a tick, which people read as "done", silently deleted the item for
good. A blank first-run screen greeted new users with a message written for someone who had
finished their day, and it read as "nothing here". The onboarding tour taught a layout the
app no longer had. That walk produced 96 findings, which became six fix batches.

## What it does

- Picks **2 to 4 kinds of user** (or uses yours) and writes **3 to 5 goals each in their
  words**: "borrow a ladder for tomorrow evening", not "test the booking form".
- Walks every goal in a **headless browser** at that user's screen size (phone 390x844
  with touch, desktop 1440x900), **one step at a time, deciding only from what is on
  screen**. It does not read your source while walking.
- Refuses to do what a person could not: tap a control that is **cut off**, **covered** by
  another element, or disabled. It reports a **click that changed nothing**, console errors
  and failed requests.
- Records each stuck point with a **screenshot and the steps that led there**: dead end,
  dead button, misleading label, form that loses input, error with no way forward, empty
  screen, no feedback, unexplained field.
- Reads **every first screen as a stranger**, for the faults that pass every functional
  test: a lone `+` nobody notices, colour dots nobody explained, an empty screen that starts
  halfway down or leads with zeros, loading that never ends, copy that contradicts what the
  screen shows, a "Nothing due today" over a list of chores due today, rows that all look the
  same, "tap" for someone with a mouse, "-605 € left", a chevron that vanished on the phone.
- Gives each goal a **verdict** (done, done with friction, gave up) and a step count.
- **Merges duplicates** across users, **ranks** by goals blocked and people affected, and
  sorts into **three fix batches**. Writes `report.html` and `report.md`.
- Opens **nothing on your screen**, stops only the processes it started, and **reports
  instead of fixing** unless you ask.

How it compares with what you may already use:

| | first-users | Anthropic's `webapp-testing` skill | a layout check (e.g. `visual-qa`) |
|---|---|---|---|
| Decides what to try | yes, from personas and goals | no, it tests what you tell it | no, it checks the screens you name |
| Chooses steps from the screen only | yes | reads HTML to find selectors | n/a |
| Finds dead ends and misleading flows | yes | if you script them | no |
| Measures overlap and alignment in pixels | no | no | yes |
| Output | ranked stuck points with verdicts per goal | whatever your script asserts | pass or fail per item |

They fit together: walk first to learn where people fail, then use a layout check on the
screens you changed.

## Results

![With and without the skill](docs/with-and-without.png)

Four tasks as people type them, each run 3 times per side. A fresh Claude Code install, as a new user gets it: a config folder holding only a login, the default model (Claude Opus 5.5), default settings and tools, no CLAUDE.md, no memory, no MCP servers, and no skill other than the one under test. Every run starts in a new folder. Every side had a shell, file writes and an installed Playwright, and each skill was called with its slash command. On the library app Anthropic's [`webapp-testing`](https://github.com/anthropics/skills/tree/main/skills/webapp-testing) skill ran as well. Claude Opus 5.5 graded every answer blind against fixed checks per task. The two demo apps and their answer keys are in [`evals/`](evals/); `check-planted.mjs` proves every planted problem of the library app in a real browser.

| Task (prompt as typed) | first-users | No skill | webapp-testing |
|---|---|---|---|
| can you check toolshed/ the way real first-time users would before I show it to people? phone and laptop (10 planted problems) | **87%** (26/30) | 83% (25/30) | not run |
| my friend says she couldn't borrow the ladder on her phone, she wanted it for an evening a… | **100%** (24/24) | 50% (12/24) | not run |
| three of us walked the studio booking site as first-time users yesterday and dumped our no… | 100% (24/24) | 100% (24/24) | not run |
| our library wants to put roombook/ online … can you try it the way real members would, on a phone and on a laptop? (8 planted problems) | **93%** (28/30) | 87% (26/30) | 77% (23/30) |
| **All checks** | **94%** (102/108) | **81%** (87/108) | |

**Where it helps, and where it doesn't.** Opus without the skill already opens a headless browser and finds most planted problems: on the library app it found 23 of 24 against the skill's 22. What the skill adds is how it reports. It gives a verdict per goal for each kind of user, which no run without it gave on either app. On the single complaint about a phone, Opus alone found the cut-off evening times in all 3 runs but never tried a laptop, so it could not say the fault is phone only, and gave no steps, no screenshots and no word on what it left running. The skill did all four in every run. On the library app it also found a real problem nobody planted: Saturday bookings that run past closing time. `webapp-testing` checks what it is told to check, so it found fewer problems (20 of 24) and gave no verdicts. Sorting notes someone else took comes out the same either way. One skill run on the toolshed walk hit the 80-turn limit and lost points.

**New case, 2026-12-10.** `first-run-looks-broken` (a small running log with five first-screen faults that pass every functional test: a "great week" for an empty week, a lone wordless `+`, unexplained plan dots, an empty History that starts low with zero counts, stats that never load) ran three times with the skill while it was being written, as `/first-users` with `claude-opus-5-5`: 5/7, then 6/7 after an unplanned bug was taken out of the fixture, then 7/7 after the skill's wording on empty screens was sharpened. It has not been run without the skill, so it is not in the table.

**New case, 2026-12-11.** `chores-claims-wrong` (a household app with five faults from a real widget audit, held out from the skill's wording: "Nothing due today" above three chores due today, overdue rows that all carry the same "Overdue" tile, "Tap" for laptop users, "-605 € left", a chevron that vanishes on the phone) ran once per side with `evals/bench/run.py` (`claude-opus-5-5`, `/first-users` on the skill side, blind Opus grader): **7/7 with the skill, 2/7 without**, no wrong claims on either side. Without the skill Opus found the false "Nothing due today" in 62 seconds and stopped; it gave no verdicts and did not flag the other four. The skill run took 5 minutes and 9 times the tokens, and also found gaps nobody planted (lists are not shared between devices, a done chore cannot be put back once the Undo is gone). It is not in the table, which keeps the 3-run results.

**Cost.** 5 to 13 times the tokens of a plain run, and 6 to 37 minutes per browser task against 2 to 10 without.

This is a small sample; treat the numbers as directional. The cases, prompts and checks are in [`evals/`](evals/); the runner and the blind grader are in [`evals/bench/`](evals/bench/) (see below).

## Use

Ask in your own words:

- "can you check the app the way real first-time users would before I show it to people? phone and laptop"
- "go through it as a user and tell me where people get stuck"
- "my friend says she couldn't book a slot on her phone, can you see what happens"
- "walk through signup as someone who has never seen this, then as someone coming back"
- "three of us tested it, here are our notes, what do we fix first"

Or call it directly: `/first-users`.

The scripts also work on their own:

```bash
python scripts/serve.py dist --pid-file /tmp/fu/server.json           # prints the URL
node scripts/walk.mjs --session /tmp/fu/ann --viewport phone "goto:http://127.0.0.1:PORT/"
node scripts/walk.mjs --session /tmp/fu/ann "click:Book a class" "type:Your name=Ann"
python scripts/report.py /tmp/fu/findings.json --out /tmp/fu/report    # exit 1 if a goal was given up
node scripts/walk.mjs --session /tmp/fu/ann --close
python scripts/serve.py --stop /tmp/fu/server.json
```

Each has `--help`. One `walk.mjs` call prints the screen as text, for example:

```
== step 10 · phone 390x844 · headless
actions:
  1. click:19:00 -> NOT DONE: button "19:00–21:00" is cut off (0% visible) and cannot be scrolled into view
controls on screen:
  button "08:00–10:00"
  button "12:00–14:00"
  button "Continue"
CUT OFF (in the page, but a person cannot see or reach them here):
  button "17:00–19:00"  [0% visible, clipped by <div> "Pickup time", which does not scroll]
screenshot: /tmp/fu/ann/shots/010.png
```

## Requirements

- **Node 18.3+** and an existing **Playwright with Chromium** (`playwright` or
  `playwright-core`). `walk.mjs` looks in `--playwright <dir>`, then `PLAYWRIGHT_PATH`, then
  your project. If you have none: `npm i -D playwright && npx playwright install chromium`,
  or use an installed Chrome or Edge with `--channel chrome` / `--channel msedge`.
- **Python 3.9+** (standard library only) for `serve.py` and `report.py`.
- Windows, macOS or Linux.
- A web app that runs: a URL you already serve, or a built folder.

What it will never do:

- install packages or browsers;
- show a browser window (there is no headed switch);
- read your app's source while it is walking;
- open a page that is not on your machine, or submit a form there, without `--allow-remote`
  and `--allow-submit`, which the skill only passes after asking you;
- type credentials you did not give it for the test;
- kill processes by name;
- start fixing things you did not ask it to fix.

## Run the tests yourself

Unit and end-to-end tests. The end-to-end test drives the bundled demo app and asserts all
ten planted problems; it needs Node and Playwright and is skipped otherwise:

```bash
python -m unittest discover -s scripts/tests -v
node --test scripts/tests/walk-lib.test.mjs
```

Set `PLAYWRIGHT_PATH` if Playwright is not in the current project. The end-to-end test takes
about two minutes.

Eval cases (6 cases in `evals/`, each run with and without the skill; add `--compare <skill folder>` to run other skills as extra sides). These are real model runs through `claude -p` and bill your plan or API key. The five browser cases need Node and Playwright on the machine (`PLAYWRIGHT_PATH` if it is not in a default place); without them every side can only read the source. `findings-to-fix-batches` is read-only.

```bash
BENCH_CONFIG_DIR=~/.claude-fresh python evals/bench/run.py . --cases walk-the-demo-app one-goal-on-a-phone findings-to-fix-batches library-rooms-held-out first-run-looks-broken chores-claims-wrong --runs 3 --out bench-runs --invoke --fresh --timeout 3600
python evals/bench/grade.py . bench-runs && python evals/bench/summarize.py bench-runs
```

`--fresh` runs a fresh Claude Code install (log in once with `CLAUDE_CONFIG_DIR=~/.claude-fresh claude`, then `/login`), which is what the results above used; without it the runner uses your own login with Sonnet 5.5 and project settings only. `run.py --shell PowerShell` gives both sides PowerShell instead of Bash. On macOS and Linux, `claude plugin eval . --scaffold --allow-tools Bash Write` runs the same cases too. The answer keys for the four demo apps are
[`evals/walk-the-demo-app/PLANTED.md`](evals/walk-the-demo-app/PLANTED.md), [`evals/library-rooms-held-out/PLANTED.md`](evals/library-rooms-held-out/PLANTED.md) and [`evals/first-run-looks-broken/PLANTED.md`](evals/first-run-looks-broken/PLANTED.md) and [`evals/chores-claims-wrong/PLANTED.md`](evals/chores-claims-wrong/PLANTED.md); `node evals/library-rooms-held-out/check-planted.mjs`, `node evals/first-run-looks-broken/check-planted.mjs` and `node evals/chores-claims-wrong/check-planted.mjs` check those apps' planted problems in a real browser.

## Limits

- **Simulated users are not real users.** No emotion, patience, reading speed, trust or
  accessibility needs are measured. Use this to decide where to look and what to fix first,
  then watch a real person.
- **Login walls need test credentials.** Without them the walk stops at the wall and says so.
- **Native mobile apps are not covered.** The phone is Chromium at 390x844 with touch and a
  phone user agent: no on-screen keyboard, no notch, no Safari.
- **Canvas-only and WebGL interfaces** give little text and few controls to act on by name.
- **Not an accessibility audit.** It notices a control with no readable name, and little else.
- **"Changed nothing" cannot be judged on a page that changes by itself** (a clock, a
  carousel). The walker says so, and the screenshots decide.
- **Hover-only menus** are not opened. `sessionStorage` is not restored if the browser
  process is restarted mid-walk.
- **Duplicates are merged by wording.** Two different problems on one screen described in
  near-identical words can be merged; the skill tells the agent to check and reword.
- Tested on Windows 11 with Node 24 and Playwright 1.64 (as of 2026-11). The scripts use
  only cross-platform APIs, but macOS and Linux runs were not verified.
- The model and its judgement do the walking. Two runs will not find exactly the same list.

## License

MIT. See [LICENSE](LICENSE).
