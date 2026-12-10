# Choosing the users and writing their goals

Read this in step 2, when the user has not named the people, or when your goals read like a
feature list.

## Users: 2 to 4, different in ways that change what they hit

A persona is useful only if it changes the walk. Vary these, not age or job title:

| vary | because it changes |
|---|---|
| screen: phone or laptop | what is cut off, covered or missing from the menu |
| first visit or coming back | empty states and onboarding, or finding earlier work |
| in a hurry or careful | whether they read helper text, whether they pick "today" |
| the side they are on (buyer or seller, guest or host) | which half of the app they need |
| what they already know | whether jargon and unexplained fields stop them |

A workable default when nothing is given:

1. **Never seen it, on a phone.** Arrived from a link. Wants the main thing the first
   screen promises, now.
2. **Never seen it, on a laptop.** Reads more, tries the second-most obvious thing too.
3. **Came back the next day.** Wants to find, change or undo what they did. Use the same
   session folder as an earlier user, after `--close`, so their data is there.
4. Only if the app has two sides: **the other side** (the person who lists, hosts, sells).

Give each one line of situation. It decides the awkward choices later: "on the bus after
work" picks the evening slot, "needs it this afternoon" picks today.

## Goals: 3 to 5 each, in their words

Write what the person would say to a friend, with a test for done that you can see on screen.

| instead of | write | done when |
|---|---|---|
| test the booking flow | "borrow the ladder for tomorrow evening" | a confirmation names the ladder and the time |
| verify the search | "find something to clean the patio with" | a suitable item is open |
| check settings | "stop the reminder emails" | the setting shows off after a reload |
| test the lend form | "offer my own drill to neighbours" | the drill shows up where others would find it |

Take them from what the first screen promises and what a person would naturally want next.
Do not open the code to find features. A feature nobody can find from the screen is itself
the finding, and you will only notice that if you did not know it was there.

The goals people forget, which is where the worst findings sit:

- **The way back out.** Cancel it, undo it, change the time, delete my account. A destructive
  control with a friendly label lives here. In one app an archive action was drawn as a tick,
  read as "done", and silently deleted the item for good.
- **The second visit.** Find what I did yesterday. Do the same thing again.
- **The empty start.** Open each main screen before doing anything. In one app a blank first
  run greeted a new user with a message meant for someone who had finished their day, and it
  read as "there is nothing here". Look for the first-screen faults in
  [stuck-points.md](stuck-points.md): an empty state that starts halfway down or leads with
  zeros, loading that never ends, colour dots nobody explained, a lone `+` nobody notices,
  copy that contradicts what the screen shows.
- **Asking for help.** Follow the app's own help or tour once. In one app the onboarding
  tour described a layout the app no longer had.
- **The honest mistake.** A field left empty, a phone number typed with spaces, the back
  button halfway through a form.
- **The same goal on the other screen size.** Menus differ between phone and laptop more
  often than builders think.

## How many, and when to stop

Three users with three or four goals each is about a dozen walks, and from several dozen to
a couple of hundred calls depending on the app. More users find fewer new problems each. If the
user asked about one thing ("she couldn't book on her phone"), walk that one goal at that
size, then the same goal at the other size to learn whether it is phone-only, and stop.

Do not widen into a polish sweep. A walk that keeps adding "also noticed" items never
ends. Layout nits on screens you already know belong to a visual check, not here.
