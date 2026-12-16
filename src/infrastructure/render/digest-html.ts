import { digestIntro, digestTitle, moreText, newTodayText, orderHeading, progressText, repairText } from '../../domain/messages'
import type { Digest, DigestOrder } from '../../domain/state'

const SPECIAL: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, c => SPECIAL[c]!)

/** How many labelled items a section lists before "and K more". */
const LISTED = 10

/** "December 3, 2026", read as a UTC date like everything else. */
const longDate = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })

const newItemsHtml = (items: DigestOrder['newItems']): string => {
  if (items.length === 0) return ''
  const listed = items.filter(i => i.label !== '').slice(0, LISTED)
  const rest = items.length - listed.length
  const lis = listed.map(i => `<li>${escapeHtml(i.label)}${i.format ? ` (${escapeHtml(i.format)})` : ''}</li>`)
  const more = listed.length > 0 && rest > 0 ? [`<li>${escapeHtml(moreText(rest))}</li>`] : []
  const list = lis.length > 0 ? `\n      <ul>\n        ${[...lis, ...more].join('\n        ')}\n      </ul>` : ''
  return `\n      <p>${escapeHtml(newTodayText(items.length))}</p>${list}`
}

const repairsHtml = (lines: DigestOrder['attention']): string =>
  lines.map(a => `\n      <p class="repair">${escapeHtml(repairText(a.label, a.fixed))}</p>`).join('')

const sectionHtml = (o: DigestOrder): string => `
    <section>
      <h2>${escapeHtml(orderHeading(o.order_id))}</h2>
      ${o.done === null ? '' : `<p class="progress">${escapeHtml(progressText(o.done, o.total))}</p>`}${newItemsHtml(o.newItems)}${repairsHtml(o.attention)}
    </section>`

/** One customer's daily email as a full HTML document. Every value from the feed is escaped. */
export const renderDigest = (d: Digest): string => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(digestTitle())}: ${escapeHtml(longDate(d.date))}</title>
    <style>
      body { font-family: Georgia, serif; max-width: 36rem; margin: 2rem auto; padding: 0 1rem; color: #2b2b2b; line-height: 1.5; }
      header p { color: #666; margin-top: 0; }
      section { border-top: 1px solid #ddd; padding-top: 0.5rem; }
      h2 { font-size: 1rem; color: #666; font-weight: normal; }
      .progress { font-size: 1.4rem; margin: 0.25rem 0; }
      .repair { background: #f7f3ea; padding: 0.5rem 0.75rem; border-radius: 4px; }
    </style>
  </head>
  <body>
    <header>
      <h1>${escapeHtml(digestTitle())}</h1>
      <p>${escapeHtml(longDate(d.date))} · ${escapeHtml(digestIntro())}</p>
    </header>${d.orders.map(sectionHtml).join('')}
    <!-- customer ${escapeHtml(d.customer_id)} -->
  </body>
</html>
`
