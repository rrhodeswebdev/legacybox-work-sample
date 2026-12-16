import { describe, expect, test } from 'vitest'
import type { Digest, DigestOrder } from '../../../src/domain/state'
import { escapeHtml, renderDigest } from '../../../src/infrastructure/render/digest-html'

const order = (over: Partial<DigestOrder> = {}): DigestOrder => ({ order_id: 'o1', done: 1, total: null, newItems: [], attention: [], ...over })
const digest = (...orders: DigestOrder[]): Digest => ({ customer_id: 'c', date: '2026-12-01', orders })
const item = (n: number, label = `Tape ${n}`) => ({ item_id: `i${n}`, label, format: 'VHS' })

describe('digest HTML', () => {
  test('renders progress per order', () => {
    const html = renderDigest(digest(order({ done: 38, total: 142 })))
    expect(html).toContain('38 of 142')
  })

  test('a section with no progress (order already ready) shows no progress line', () => {
    const html = renderDigest(digest(order({ done: null, total: null, attention: [{ item_id: 'a', label: 'Wedding', reason: 'tape_broken_repairing', fixed: true }] })))
    expect(html).not.toContain('class="progress"')
    expect(html).toContain('needed a repair')
  })

  test('null total renders without "of"', () => {
    const html = renderDigest(digest(order({ done: 5, total: null })))
    expect(html).toContain('5 done')
    expect(html).not.toContain(' of ')
  })

  test('is a complete HTML document with the date in words', () => {
    const html = renderDigest(digest(order()))
    expect(html).toMatch(/^<!DOCTYPE html>/)
    expect(html).toContain('<meta charset="utf-8">')
    expect(html).toContain('December 1, 2026')
  })

  test('a section per order', () => {
    const html = renderDigest(digest(order({ order_id: 'ord_A' }), order({ order_id: 'ord_B' })))
    expect(html.indexOf('ord_A')).toBeGreaterThan(-1)
    expect(html.indexOf('ord_B')).toBeGreaterThan(html.indexOf('ord_A'))
  })

  test('lists the first 10 labelled new items, then "and K more"', () => {
    const items = [...Array.from({ length: 12 }, (_, i) => item(i + 1)), item(13, '')]
    const html = renderDigest(digest(order({ newItems: items })))
    expect(html).toContain('13 new items finished today')
    expect(html).toContain('Tape 10 (VHS)')
    expect(html).not.toContain('Tape 11')
    expect(html).toContain('and 3 more')
  })

  test('unlabelled new items are counted, never listed as blanks', () => {
    const html = renderDigest(digest(order({ newItems: [item(1, ''), item(2, '')] })))
    expect(html).toContain('2 new items finished today')
    expect(html).not.toContain('<li>')
  })

  test('repair lines, fixed and open', () => {
    const html = renderDigest(
      digest(
        order({
          attention: [
            { item_id: 'a', label: 'Wedding', reason: 'tape_broken_repairing', fixed: true },
            { item_id: 'b', label: 'Prom', reason: 'tape_broken_repairing', fixed: false },
          ],
        }),
      ),
    )
    expect(html).toContain('needed a repair before we could digitize it')
    expect(html).toContain('needs a small repair before we can digitize it')
  })

  test('escapes labels', () => {
    const html = renderDigest(digest(order({ newItems: [{ item_id: 'i', label: '<b>Mom & Dad</b>', format: 'VHS' }] })))
    expect(html).toContain('&lt;b&gt;Mom &amp; Dad&lt;/b&gt;')
    expect(html).not.toContain('<b>Mom')
  })

  test('escapes every interpolated field, not just labels', () => {
    const html = renderDigest({
      customer_id: '<c>',
      date: '2026-12-01',
      orders: [order({ order_id: '<o>', newItems: [{ item_id: 'i', label: 'x', format: '<f>' }], attention: [{ item_id: 'a', label: '<r>', reason: 'r', fixed: true }] })],
    })
    expect(html).not.toMatch(/<(c|o|f|r)>/)
  })

  test('escapeHtml covers the five special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
  })
})
