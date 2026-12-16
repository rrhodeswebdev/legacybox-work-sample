# Brief: order progress updates

## Who it's for, and the problem in their words

> "I sent my box three weeks ago and haven't heard anything. Did it even
> arrive? Those are the only tapes we have of my grandmother."

Families who've mailed us things that exist once, then wait weeks for them to
come back. When they don't hear from us, they worry and write to support.

## What I'd build first, and what I'd leave out

**First:** the messages a family needs to stop worrying. Right away: the box
arrived (with what we counted), work has started, the memories are ready, the
originals are on the way home, and any item we can't save. Once a day, only on
days with progress: a digest with "38 of 142 done", the labelled items finished
that day, and repairs, told together with the fix when we can. Sent at a
sensible local hour for the family, not on UTC days.

**Left out for now:** texts and push notifications, a live tracking page,
delivery estimates, settings for how often a family hears from us, and
snapshots of finished items in the digest.

## How it rolls out, and how we turn it off

1. **Internal testing:** staff orders go through the real flow first.
2. **Every new order**, from the start.
3. **Every order not yet completed**, joining at its current stage with no
   burst of missed messages.

**Off switch:** a feature flag that stops messages from sending, without a deploy.

## What support needs to know on day one

| Message | When |
|---|---|
| "Your box arrived safely", with the counts | when we've counted what's inside |
| "We've started digitizing your memories" | when the first item is done |
| Daily digest: progress and repairs | once a day, only on days with something new |
| "We found mold on your tape…" | as soon as we know an item can't be saved |
| "Your memories are ready" / "on their way home" | when the order is in their library / when the box ships |

Never sent: the quality check, repeats, or anything no longer true. When a
family asks about a mold or repair message, support should explain the reason
and why it affects digitizing what they sent. Sometimes media just can't be
digitized. There's nothing wrong with that, but the family deserves a good
explanation, and support can suggest other ways to preserve the original so it
doesn't get destroyed.

## How we'd know it worked

**Move: "where's my order?" contacts per order.** Informed families ask less.
Supporting signs: thumbs up or down in each email, open rate, time spent
reading, and click-throughs to their online library.

**Watch: emails deleted unopened.** If families delete them without reading,
we're sending too much or the wrong things. Behind it: digest unsubscribes, and
complaints right after a mold or repair message.

## What I'd ask before starting

- **The floor:** How often does a repair end with the tape unsaveable, and how
  long does a repair take? Can a ready order be reopened if a missed item turns
  up? Do labels like "Christmas 1994" come from the family or the team, and
  could we capture one for every item?
- **A customer:** What time of day would you want an update? Every day, or only
  when something changes?
- **The business:** Do we know each customer's time zone, or would we infer it
  from their shipping address?
