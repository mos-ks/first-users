# walk.mjs: actions, the screen view, sessions, and finding Playwright

Read this when an action does not do what you expected, when `walk.mjs` cannot load
Playwright or launch Chromium, or when you need an option that SKILL.md does not show.

## Actions

Each action is one argument. Quote it. Controls are named by the words a person sees.

| action | does |
|---|---|
| `goto:<url or /path>` | opens a page. `http`/`https` only. A `/path` is relative to the current page |
| `click:<name>` | clicks (taps, on a phone) the control with that name |
| `click:<role>=<name>` | the same, limited to a kind: `button`, `link`, `checkbox`, `radio`, `tab`, `select`, `textbox`, `searchbox`, `switch`, `menuitem`, `option`, `slider`, `disclosure`, `clickable` |
| `click:<name> #2` | the second of several controls with the same words |
| `type:<field>=<text>` | clicks the field, selects what is there, types the text with real key presses |
| `select:<field>=<option>` | chooses an option of a native drop-down by its visible label |
| `press:<Key>` | `Enter`, `Tab`, `Escape`, `ArrowDown`, `Control+A` (Playwright key names) |
| `scroll:<down\|up\|top\|bottom\|pixels>` | `down`/`up` move 80% of a screen |
| `back` | the browser's back button |
| `wait:<ms>` | at most 10000 |

Name matching ignores case and extra spaces. An exact name wins over "starts with", which
wins over "contains". A control on screen wins over the same name below the fold. If two
remain, the action stops and lists them.

A name with `=` in it, or text that starts with a role word, cannot be written as a string.
Put those in a file and pass `--actions <file.json>`:

```json
[{"type": {"into": "Formula", "text": "a = b"}},
 {"click": {"role": "button", "name": "Save", "nth": 2}}]
```

What the walker will not do, because a person could not:

- click a control that is **cut off** by a box that does not scroll, or by the screen edge;
- click a control that is **covered** by something else (it tests five points on it);
- click a **disabled** control;
- pick a control by CSS selector, id or test id.

Each of these stops the run with `NOT DONE` and the reason, and the cut-off and covered
cases are added to `felt:`. Controls inside a box that does scroll, or further down the
page, are scrolled to first, as a person would.

A click counts as **changed nothing** when the address, the page's DOM, the form values, the
scroll position and the network all stayed the same and no dialog, tab or download
appeared. Clicking into a text field or a native drop-down is not judged. A link to the
page you are already on is reported as that, not as dead.

Native `alert`/`confirm`/`prompt` dialogs are answered with OK and reported under `felt:`
(`--dismiss-dialogs` answers Cancel). A new tab is followed and reported.

## The screen view

```
== step 10 · phone 390x844 · headless
actions:
  1. click:Tomorrow -> clicked, the screen changed
  2. click:19:00 -> NOT DONE: button "19:00–21:00" is cut off (0% visible) and cannot be scrolled into view
felt (what a person would run into, not see in the source):
  - cut off: button "19:00–21:00" is 0% visible, clipped by <div> "Pickup time", which does not scroll; ...
screen: Borrow Extension ladder · Shedshare
path: /#/borrow/2   scrolled 0px, 0px more below
headings: h1 Borrow the extension ladder · h2 Which day? · h2 What time can you pick it up?
text on screen:
  ...
controls on screen:
  button "Tomorrow"  [pressed]
  button "12:00–14:00"
  select "How long do you need it?"  [value "1 day"; options: 1 day | 2 days | 3 days]
CUT OFF (in the page, but a person cannot see or reach them here):
  button "17:00–19:00"  [0% visible, clipped by <div> "Pickup time", which does not scroll]
content cut off by its own box:
  "08:00–10:00 10:00–12:00 12:00–14:00 17:00–19:00 19:00–21:00"  [244px hidden sideways]
inside a scrolling area (swipe it to reach): button "Thu 12 Nov", ...
below the fold:
  controls: ...
screenshot: <session>/shots/010.png
```

- `text on screen` is what can be read without scrolling. Button labels are listed under
  controls, not repeated here.
- Control notes: `disabled`, `checked`, `pressed`, `current`, `open`/`closed`, `required`,
  `marked invalid`, `leaves this site`, `value`, `options`, `small target` (under 24 px),
  `COVERED by ...`, `(no name a person can read)` for an icon with no label.
- `content cut off by its own box` lists text wider or taller than a box that hides overflow.
  Text that ends in an ellipsis is listed too, and is often intended.
- `still loading:` lists skeletons, spinners and `aria-busy` regions on screen. Wait and look
  again; one that stays is a lead for loading that never ends.
- `coloured dots with no words or name` counts small filled circles with no text and no
  accessible name. The text view cannot show their colours: read the screenshot and check
  whether anything on screen says what they mean.
- `worth a second look` lists what the words and marks claim that a person may trip on: a
  touch word with a mouse (or a mouse word on a phone), a negative amount "left", a "nothing"
  while list rows show, rows of one list that all say the same word, something that opens with
  no chevron. Each is a lead: read the screenshot and decide whether it cost the persona.
- Password values are shown as dots. Query strings are cut from every printed URL.
- `--json` prints the same data as JSON. `--text-limit` changes how much text is printed.

## Sessions

`--session <dir>` is one person at one screen size. The folder holds:

| file | what |
|---|---|
| `daemon.json` | pid, port and a key for the running browser process. Removed when it closes |
| `state.json` | viewport, last URL, step number |
| `storage.json` | cookies and localStorage, saved after every call |
| `shots/NNN.png` | one screenshot per call, of the visible screen |
| `log.jsonl` | every call: actions, outcomes, what was felt. Count the actions here for a goal's steps |
| `daemon.log` | errors from the browser process |

The first call starts a hidden background process that owns a headless Chromium. Later calls
talk to it over a local port, so the page stays as the person left it. It closes after
`--idle` seconds unused (default 900), or on `--close`. `--status` says whether it runs.

If it has closed, the next call starts a new one, restores `storage.json` and reopens the
last URL. The view then starts with a note. Anything that lived only in the page is gone:
a half-filled form, an open dialog, step 2 of a wizard. `sessionStorage` is not restored.
Start the goal again.

For a goal that needs a first-time user again, use a new session folder. For "comes back
the next day", close the session and continue in the same folder.

## Finding (not installing) Playwright

`walk.mjs` looks, in order, at `--playwright <dir>` (a project folder, its `node_modules`,
or the package folder), the `PLAYWRIGHT_PATH` environment variable, `playwright` then
`playwright-core` resolved from the current directory, and the same from the skill's folder.

Look for an existing install before asking for one:

| Shell | Command |
|---|---|
| any | `npm ls playwright playwright-core` (in the project) |
| any | `npm ls -g --depth=0` (global packages) |
| PowerShell | `Get-ChildItem -Recurse -Depth 4 -Filter playwright-core -Directory ~\projects` (adjust the root) |
| macOS / Linux / Git Bash | `find ~/projects -maxdepth 4 -type d -name playwright-core` |

Browser binaries live in the Playwright cache: `%LOCALAPPDATA%\ms-playwright` on Windows,
`~/Library/Caches/ms-playwright` on macOS, `~/.cache/ms-playwright` on Linux. If that is
empty but Chrome or Edge is installed, `--channel chrome` or `--channel msedge` uses the
installed browser, still headless.

Install commands, for the user to run, never run by the skill:

```
npm i -D playwright            # in the project, or: npm i -D playwright-core
npx playwright install chromium
```

They download a browser and may need admin rights, so ask first.

## Things that mislead

- **A phone session is an emulation**: 390x844, touch events, a phone user agent. It is not
  a real phone's browser chrome, keyboard or notch. A control hidden by the on-screen
  keyboard will not be caught.
- **Hover-only menus** do not open on a phone session, which is correct, and are not opened
  by the walker on desktop either. If a person would hover, say so under not tested.
- **Canvas and WebGL screens** give almost no text or controls. Read the screenshot, and
  list the screen as not tested if you cannot act on it by name.
- **Text behind a fixed bar** still counts as on screen. The screenshot shows the truth.
- **Pages that change by themselves** (clocks, carousels) make "changed nothing" undecidable.
  The outcome says so. Compare screenshots.
