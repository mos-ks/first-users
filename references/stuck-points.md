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

## Telling neighbours apart

- **Does nothing or no feedback?** If nothing at all changed, `does-nothing`. If something
  changed but not in a way that tells the person it worked, `no-feedback`.
- **Dead end or cut off?** If the control exists on that screen but cannot be seen or
  tapped, `cut-off`. If no screen offers it at that size, `dead-end`.
- **Misleading label or missing knowledge?** If they picked wrongly because of the words,
  `misleading-label`. If they could not pick at all, `missing-knowledge`.
- **One problem or two?** Two if fixing one would leave the other. A form that wipes itself
  on an error, and an unexplained field on the same form, are two.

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
- Layout nits (a pixel off, slightly uneven spacing). Those belong to a visual check.
- A console error with no visible effect. Mention it once in the chat summary, not as a
  finding.

## Writing the `what`

One or two sentences, in the order a person lived it: what they did, what they expected,
what they got. Name the screen and the words on the control. Quote error text exactly, but
never quote personal data, tokens or anything from a real account. Do not write the fix.

Good: "The only button on a booking is a tick labelled Done. It deletes the booking at once,
without asking and without undo."

Not useful: "The loans component has a UX issue with the finish handler."
