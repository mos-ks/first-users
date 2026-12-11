# The kinds of stuck point, and how each shows up in a walk

Read this in step 4, when you are unsure which kind a problem is, or whether it is a problem
at all. The `kind` values are the ones `report.py` accepts.

| kind | what the person experiences | how it shows in `walk.mjs` | not a finding when |
|---|---|---|---|
| `dead-end` | no way to reach the goal, or no way on from here | the control you need is in no view, on any screen you can reach; or a screen with no control that continues | another visible path gets there in a step or two |
| `does-nothing` | pressed it, nothing happened | `NOTHING CHANGED` and a `click changed nothing` line | it is disabled and says why, or it links to the page you are on |
| `misleading-label` | the words promised something else | you chose it for the goal and got a different result; or two controls you could not tell apart | the label is merely plain |
| `lost-input` | typed it, and it is gone | after an error, back, or a reload the field shows `empty` where it had a `value` | the app asked before discarding |
| `error-no-way-forward` | told it failed, not told what to do | an error text with no retry, no reason and no way to change the input | the message says what to change and the control to do it is there |
| `empty-no-next-step` | a blank screen that does not say what belongs here | little text, no control beyond the menu | it says what will appear and offers the first action |
| `cut-off` | cannot see or reach it | `CUT OFF`, `COVERED by`, `content cut off by its own box`, or text ending mid-word in the screenshot | text ends in an ellipsis and the full text is one tap away |
| `no-feedback` | did it, cannot tell whether it worked | the action "changed" the screen, but the before and after text are the same apart from an emptied field | the result is visible somewhere obvious straight away |
| `missing-knowledge` | asked for something the screen never explained | a required field, option or code whose meaning appears in no view, help included | help one tap away explains it |
| `other` | anything else that cost the person something | | |

## First-screen faults that pass every test

These cost a newcomer the most and are the easiest to walk past, because every handler works.
They come from what the screen says and shows. Open each main screen before doing anything,
read it as someone who has never seen the app, and record what you meet in the kinds above:

| what the newcomer meets | kind | how it shows in a walk | not a finding when |
|---|---|---|---|
| the way to add or start is a lone `+` or icon with no words, on a row of its own, and the screen that asks for it ("Log your first run") offers no button | `missing-knowledge`, or `dead-end` if no screen leads there | a control listed as `"+"` or `(no name a person can read)`; the goal's first step is not on the screen that asks for it | the icon has a visible label, or the asking screen links to it |
| coloured dots or circles whose meaning is written nowhere | `missing-knowledge` | `coloured dots with no words or name` in the view; the screenshot shows the colours; nothing on screen or in Help names them | a legend in words or a named icon is on the same screen |
| an empty screen that looks broken: it starts halfway down, leads with zeros ("0 runs · 0 km"), or says nothing about what will appear | `empty-no-next-step` | the screenshot shows the empty band above the content; the text starts with zero counts; no control beyond the menu | it says what will appear and offers the first action |
| loading that never ends: skeleton bars or "Loading…" still there after a wait, with no reason | `no-feedback` | `still loading:` in the view after `wait:5000` and a second look; still there after you complete a goal and come back | it finishes, or says what it waits for and offers a retry |
| copy that contradicts the screen or the moment: a "great week" for a new user with nothing done, "all unlocked" with none earned, a morning greeting in the evening, content the app could not know | `misleading-label` | the line and the numbers or state beside it disagree in the same view | the copy matches the data shown |
| two controls that seem to do the same thing ("+" and "Add item" on one screen) | `misleading-label` | two names for one action in the controls list; the person cannot tell which to use | they lead to different things and say so |
| a row of chips or tabs cut at the edge with nothing that says more exist | `cut-off` | `inside a scrolling area (swipe it to reach)` with no visible sign in the screenshot, or `CUT OFF` | a fade, arrow or visible scrollbar shows there is more |
| a summary that says "Nothing due today" or "All done" over a list that has items, often because it counted only part of the list | `misleading-label` | `says "Nothing ..." while N list row(s) show` under `worth a second look`; the banner and the list disagree in one view, and stay so after you add an item | the summary counts what it says it counts |
| rows of one group that all look the same: each repeats the group's status ("Overdue" on every Overdue row) instead of what tells them apart | `missing-knowledge` | `every row of a list says "overdue"`; the person cannot find the one they want without reading every title | the rows differ in something visible: room, time, picture |
| words for the other pointer: "tap" for someone with a mouse, "click" on a phone | `misleading-label` | `says "tap" to someone with a mouse` | the word fits both ("select", "open") |
| a negative amount "left" ("-605 € left") | `misleading-label` | `a negative amount "left"` | it says how much over |
| something that opens with no chevron or sign, often only on a phone, where the chevron was dropped to make the row fit | `missing-knowledge` | `opens and closes but shows no chevron`; compare the same screen at the other size | a chevron, plus sign or arrow shows at that size |
| a window's own controls (close, minimise) folded into "…" at a narrow width while the app's buttons stay | `missing-knowledge` | close or minimise is missing from the controls list and shows only inside a menu | the app's own buttons fold first |

Severity follows the person: a first screen that made them think the app was broken or empty
is `major` even if they found their way later; it is a `blocker` if they gave up there.

## Telling neighbours apart

- **Does nothing or no feedback?** If nothing at all changed, `does-nothing`. If something
  changed but not in a way that tells the person it worked, `no-feedback`.
- **Dead end or cut off?** If the control exists on that screen but cannot be seen or
  tapped, `cut-off`. If no screen offers it at that size, `dead-end`.
- **Misleading label or missing knowledge?** If they picked wrongly because of the words,
  `misleading-label`. If they could not pick at all, `missing-knowledge`.
- **One problem or two?** Two if fixing one would leave the other. A form that wipes itself
  on an error, and an unexplained field on the same form, are two. So are an empty screen that
  leads with zeros and starts halfway down, and a loader on it that never finishes: a loader
  that works would still leave the empty screen looking broken.

## Confirming before you record

1. Do the step again. Seen twice, or not counted.
2. Read the screenshot. `COVERED` on a control under a cookie bar that has a visible close
   button is friction, not a blocker.
3. Try what a patient person would try next: scroll, the other obvious control, back. If
   that gets them through, it is `major` friction with the detour named, not `blocker`.
4. Check the other screen size when both kinds of user share the goal. Write "phone only"
   or "both" in the finding.

## What is not a stuck point

- Something you dislike but that cost the persona nothing. Leave taste out.
- A missing feature the app never promised.
- A bug you inferred from the code and did not meet.
- Layout nits (a pixel off, slightly uneven spacing, a field a few pixels off-centre, short
  values stacked one per line, a generic "Note" title above the note's own). Those belong to a
  visual check. A fault that cost the persona something is not a nit: they did not see the `+`,
  could not tell what a dot meant, or took an empty screen for a broken one.
- A home-screen or OS widget, notification or tray menu. The walk sees web pages only: say it
  is not tested, and that it needs the platform's own render and a real device.
- A console error with no visible effect. Mention it once in the chat summary, not as a
  finding.

## Writing the `what`

One or two sentences, in the order a person lived it: what they did, what they expected,
what they got. Name the screen and the words on the control. Quote error text exactly, but
never quote personal data, tokens or anything from a real account. Do not write the fix.

Good: "The only button on a booking is a tick labelled Done. It deletes the booking at once,
without asking and without undo."

Not useful: "The loans component has a UX issue with the finish handler."
