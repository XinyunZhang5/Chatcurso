import { describe, expect, it } from 'vitest'
import { describeInterval, hasCloze, makeCloze, parseCloze, schedule } from './sm2'
import type { Card } from './types'

const DAY = 86_400_000
const NOW = 1_700_000_000_000

function card(overrides: Partial<Card> = {}): Card {
  return {
    id: 'c1',
    kind: 'qa',
    front: 'front',
    back: 'back',
    originType: 'manual',
    originId: '',
    createdAt: NOW,
    tags: [],
    suspended: 0,
    due: NOW,
    intervalDays: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    lastReviewedAt: 0,
    ...overrides,
  }
}

describe('schedule', () => {
  it('sends a failed card back within the session', () => {
    const next = schedule(card({ reps: 4, intervalDays: 30 }), 0, NOW)
    expect(next.reps).toBe(0)
    expect(next.intervalDays).toBe(0)
    expect(next.lapses).toBe(1)
    expect(next.due! - NOW).toBeLessThan(DAY)
  })

  it('walks a new card out to one day, then six', () => {
    const first = schedule(card(), 2, NOW)
    expect(first.intervalDays).toBe(1)

    const second = schedule(card({ ...first, reps: 1, intervalDays: 1 }) as Card, 2, NOW)
    expect(second.intervalDays).toBe(6)
  })

  it('multiplies by the ease factor once a card is mature', () => {
    const next = schedule(card({ reps: 5, intervalDays: 10, ease: 2.5 }), 2, NOW)
    expect(next.intervalDays).toBe(25)
  })

  it('rewards easy more than good, and hard least', () => {
    const base = card({ reps: 5, intervalDays: 10 })
    const hard = schedule(base, 1, NOW).intervalDays!
    const good = schedule(base, 2, NOW).intervalDays!
    const easy = schedule(base, 3, NOW).intervalDays!
    expect(hard).toBeLessThan(good)
    expect(good).toBeLessThan(easy)
  })

  it('clamps the ease factor to the SM-2 range', () => {
    let current = card({ ease: 1.35 })
    for (let i = 0; i < 10; i++) {
      current = { ...current, ...schedule(current, 0, NOW) }
    }
    expect(current.ease).toBe(1.3)

    let easy = card({ ease: 2.95 })
    for (let i = 0; i < 10; i++) {
      easy = { ...easy, ...schedule(easy, 3, NOW) }
    }
    expect(easy.ease).toBe(3)
  })

  it('caps the interval so a long streak cannot run away', () => {
    const next = schedule(card({ reps: 20, intervalDays: 3000, ease: 3 }), 3, NOW)
    expect(next.intervalDays).toBe(3650)
  })
})

describe('describeInterval', () => {
  it('reads in minutes for a lapse and days for a pass', () => {
    expect(describeInterval(card(), 0, NOW)).toBe('10 min')
    expect(describeInterval(card(), 2, NOW)).toBe('1 d')
  })
})

describe('cloze', () => {
  it('replaces braced spans with a blank and collects the answers', () => {
    const { prompt, answers } = parseCloze('Ease starts at {{2.5}} and floors at {{1.3}}.')
    expect(prompt).toBe('Ease starts at ____ and floors at ____.')
    expect(answers).toEqual(['2.5', '1.3'])
  })

  it('detects whether anything is hidden', () => {
    expect(hasCloze('nothing here')).toBe(false)
    expect(hasCloze('a {{b}} c')).toBe(true)
    // The regex is module-level and global; a stale lastIndex would flip this.
    expect(hasCloze('a {{b}} c')).toBe(true)
  })

  it('wraps a selection in place', () => {
    expect(makeCloze('the ease factor matters', 'ease factor')).toBe(
      'the {{ease factor}} matters',
    )
  })

  it('leaves the text alone when the selection is not found', () => {
    expect(makeCloze('abc', 'xyz')).toBe('abc')
  })
})
