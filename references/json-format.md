# findings.json and what report.py does with it

Read this in step 4, before writing the first record, and in step 7, when a merge or a rank
in the report looks wrong. `python scripts/report.py --schema` prints a filled example.

## Shape

```json
{
  "app": "Name shown in the report title",
  "url": "http://127.0.0.1:8000/",
  "personas": [
    {"id": "evening", "name": "After-work borrower", "viewport": "phone", "about": "on the bus home"}
  ],
  "goals": [
    {"persona": "evening", "goal": "borrow the ladder for tomorrow after work",
     "verdict": "gave-up", "steps": 9, "note": "took a morning slot, then found no button"}
  ],
  "findings": [
    {"persona": "evening", "goal": "borrow the ladder for tomorrow after work",
     "screen": "#/borrow/2", "kind": "cut-off", "severity": "blocker", "blocked": true,
     "what": "On the last step the Confirm booking button sits under the bottom tab bar.",
     "step": "Home > Extension ladder > Borrow this > time > details > Continue",
     "screenshot": "evening/shots/014.png"}
  ],
  "not_tested": ["payment (no test card was given)"]
}
```

| field | rule |
|---|---|
| `personas[].id` | short, unique. `viewport` is `phone`, `desktop` or a size |
| `goals[].verdict` | `done`, `friction` or `gave-up` |
| `goals[].steps` | actions taken for this goal, counted from the session's `log.jsonl` |
| `findings[].screen` | the path as printed in the view (`/checkout`, `#/borrow/2`). Numbers are treated as ids, so `/borrow/2` and `/borrow/7` are one screen |
| `findings[].kind` | `dead-end`, `does-nothing`, `misleading-label`, `lost-input`, `error-no-way-forward`, `empty-no-next-step`, `cut-off`, `no-feedback`, `missing-knowledge`, `other` |
| `findings[].severity` | `blocker`, `major`, `minor`, `cosmetic` |
| `findings[].blocked` | `true` only when this stuck point is why that goal was given up |
| `findings[].screenshot` | relative to the findings file, or to `--base`. Absolute paths work too |
| `not_tested` | what the walk could not cover and why. Never leave it empty |

Write one record every time a persona hits a problem, even if another persona already hit
it. The counts come from those repeats. Do not merge by hand.

## What report.py does

- **Merges** records with the same screen, the same kind and similar wording: at least three
  meaningful words shared, and half of the shorter description found in the longer one. Two
  different problems of one kind on one screen stay apart as long as they are described in
  different words. If two were merged wrongly, make the wording more specific.
- **Ranks** by: batch, then goals blocked, then number of users, then number of goals, then
  severity.
- **Batches:** 1 = blocked a goal or is marked blocker. 2 = major. 3 = minor and cosmetic.
- **Flags** a blocker that no goal was given up over, and a minor or cosmetic item that
  did stop a goal. A flag means: look again and correct the severity in `findings.json`.
  A blurry logo marked blocker stays in batch 1 until you correct it, with the flag next to it.
- **Masks** email addresses, values after words like token or password, and long key-like
  strings, in every text field.
- **Writes** `report.md` and `report.html`. The HTML embeds the screenshots as data URIs so
  it is one file to send. With many large screenshots, `--link-images` links to them instead.
- **Exit code:** 0 no goal given up, 1 at least one given up, 2 input rejected (the message
  names the record).

## Before you hand it over

- The top item should be the one that stopped the most people. If a cosmetic item is in
  batch 1, its severity is wrong.
- Every item in batch 1 has a screenshot that shows the problem, not the screen before it.
- Counts say what was seen: "2 of 3 users". Never write that "users" in general fail.
- Nothing from a real account is quoted: names, addresses, order numbers, tokens.
- `Not tested` names real gaps: login, payment, email that leaves the app, tablet width,
  keyboard-only use, screen readers, slow networks, and real people's patience.
