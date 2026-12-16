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
