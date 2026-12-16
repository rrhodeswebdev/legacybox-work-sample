import { describe, expect, test } from 'vitest'
import { digestIntro, digestTitle, moreText, newTodayText, orderHeading, progressText, repairText } from '../../../src/domain/messages'

describe('digest wording', () => {
  test('progress with a known total', () => {
    expect(progressText(38, 142)).toBe('38 of 142 done')
  })

  test('progress without a total never says "of"', () => {
    expect(progressText(5, null)).toBe('5 done')
  })

  test('new items today, singular and plural', () => {
    expect(newTodayText(1)).toBe('1 new item finished today')
    expect(newTodayText(40)).toBe('40 new items finished today')
  })

  test('the rest of a long list', () => {
    expect(moreText(3)).toBe('and 3 more')
  })

  test('a repair that is done is told as fixed, gently', () => {
    expect(repairText('Wedding', true)).toBe(
      "Your tape 'Wedding' needed a repair before we could digitize it. It's fixed now, and we've digitized it.",
    )
  })

  test('an open repair says what is happening and what comes next', () => {
    expect(repairText('Wedding', false)).toBe(
      "Your tape 'Wedding' needs a small repair before we can digitize it. Our team is working on it, and we'll tell you here when it's done.",
    )
  })

  test('the digest frame: title, intro and order heading', () => {
    expect(digestTitle()).toBe('Your daily update')
    expect(digestIntro()).toBe("Here's today's update on your memories.")
    expect(orderHeading('ord_1043')).toBe('Order ord_1043')
  })

  test('a repair with no label names it as one of your tapes', () => {
    expect(repairText('', false)).toMatch(/^One of your tapes needs a small repair/)
  })
})
