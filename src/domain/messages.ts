/**
 * Every sentence a family reads. Voice: plain and warm, written as "we".
 * Bad news names the cause gently and says what happens next.
 */

const listCounts = (counts: Readonly<Record<string, number>>): string =>
  Object.entries(counts)
    .map(([format, n]) => `${n} ${format}`)
    .join(', ')

export const boxText = (counts: Readonly<Record<string, number>> | null): string =>
  counts === null || Object.keys(counts).length === 0
    ? "Your box arrived safely at our Chattanooga facility. We're checking in everything inside now, and we'll let you know as soon as we start on your memories."
    : `Your box arrived safely at our Chattanooga facility, and we've checked in everything inside: ${listCounts(counts)}. We'll let you know as soon as we start on your memories.`

export const startedText = (): string =>
  "Good news: we've started digitizing your memories. We'll send you a short note each day with what's done."

export const readyText = (): string =>
  "Your memories are ready. Everything from your box has been digitized and checked, and it's waiting for you in your online library."

export const shippedText = (): string =>
  'Your originals are on their way home to you. Thank you for trusting us with them.'

/** What families call the item: a film reel, a photo batch, or (default) a tape. */
const itemNoun = (format: string): string =>
  /film/i.test(format) ? 'film reel' : /photo/i.test(format) ? 'photo batch' : 'tape'

const theItem = (label: string, format: string): string =>
  label === '' ? `one of your ${itemNoun(format)}s` : `your ${itemNoun(format)} '${label}'`

/** Bad news about one item: name the cause gently, then say what happens next. */
export const attentionText = (label: string, reason: string, format: string): string =>
  reason === 'cannot_play_mold'
    ? `We found mold on ${theItem(label, format)}, and we weren't able to play it safely. We're so sorry. Your original is coming home with the rest of your box.`
    : `We ran into a problem with ${theItem(label, format)} and couldn't digitize it the usual way. We're so sorry. Our team will reach out with what we found and what we can do, and your original is coming home with the rest of your box.`

// ---- Daily digest ----

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

export const digestTitle = (): string => 'Your daily update'

export const digestIntro = (): string => "Here's today's update on your memories."

export const orderHeading = (orderId: string): string => `Order ${orderId}`

/** "38 of 142 done", or "5 done" when the count never arrived: never "5 of 0". */
export const progressText = (done: number, total: number | null): string =>
  total === null ? `${done} done` : `${done} of ${total} done`

export const newTodayText = (n: number): string => `${n} new ${n === 1 ? 'item' : 'items'} finished today`

export const moreText = (k: number): string => `and ${k} more`

/** A repair, told in the digest: once while it is open, once when it is fixed. */
export const repairText = (label: string, fixed: boolean): string =>
  fixed
    ? `${capitalize(theItem(label, ''))} needed a repair before we could digitize it. It's fixed now, and we've digitized it.`
    : `${capitalize(theItem(label, ''))} needs a small repair before we can digitize it. Our team is working on it, and we'll tell you here when it's done.`
