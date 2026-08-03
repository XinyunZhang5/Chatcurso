import { describe, expect, it } from 'vitest'
import { clozeCandidates } from './candidates'

const texts = (text: string, options?: Parameters<typeof clozeCandidates>[1]) =>
  clozeCandidates(text, options).map((c) => c.text)

describe('clozeCandidates', () => {
  it('finds numbers with and without units', () => {
    const found = texts('Start the ease at 2.5 and floor it at 1.3 after 10 min.')
    expect(found).toEqual(expect.arrayContaining(['2.5', '1.3']))
    expect(found.some((t) => t.startsWith('10'))).toBe(true)
  })

  it('prefers backticked code, which the author already marked', () => {
    const found = clozeCandidates('Declare it as a `multiEntry` index.')
    const code = found.find((c) => c.text === 'multiEntry')
    expect(code).toBeDefined()
    expect(code!.kind).toBe('code')
  })

  it('finds dotted paths and camelCase identifiers', () => {
    const found = texts('Read it from chrome.storage.local and call ingestConversation.')
    expect(found).toContain('chrome.storage.local')
    expect(found).toContain('ingestConversation')
  })

  it('finds acronyms and hyphenated terms of art', () => {
    const found = texts('SM-2 predates FSRS by decades.')
    expect(found).toEqual(expect.arrayContaining(['SM-2', 'FSRS']))
  })

  it('finds quoted phrases', () => {
    expect(texts('He called it the "spacing effect" in 1885.')).toContain('spacing effect')
  })

  it('returns offsets that point at the span in the source', () => {
    const text = 'The ease factor starts at 2.5 exactly.'
    for (const candidate of clozeCandidates(text)) {
      expect(text.slice(candidate.start, candidate.end)).toBe(candidate.text)
    }
  })

  it('never returns overlapping spans', () => {
    const text = 'chrome.storage.local holds 2.5 and `multiEntry` and "the spacing effect" too.'
    const found = clozeCandidates(text).sort((a, b) => a.start - b.start)
    for (let i = 1; i < found.length; i++) {
      expect(found[i].start).toBeGreaterThanOrEqual(found[i - 1].end)
    }
  })

  it('ranks terms the question also used above the rest', () => {
    const answer = 'The ease factor multiplies the interval. Other things matter less here.'
    const found = clozeCandidates(answer, { context: 'How does the ease factor work?' })
    // Scored highest even though it is not the first match in the text.
    const best = [...found].sort((a, b) => b.score - a.score)[0]
    expect(best.text.toLowerCase()).toContain('ease')
  })

  it('picks up repeated Chinese phrases without a segmenter', () => {
    const found = texts(
      '间隔重复的关键在于间隔。主动回忆比重读有效,主动回忆练的是提取能力。',
    )
    expect(found.some((t) => t.includes('主动回忆'))).toBe(true)
  })

  it('prefers the longest repeated CJK form over its fragments', () => {
    const found = texts('主动回忆有效。主动回忆很有效。主动回忆真的有效。')
    expect(found).toContain('主动回忆')
    expect(found).not.toContain('主动')
  })

  it('skips CJK function words even when repeated', () => {
    const found = texts('因为这个所以那个,因为这个所以那个,因为这个所以那个。')
    expect(found).not.toContain('因为')
    expect(found).not.toContain('这个')
  })

  it('drops English stopwords', () => {
    expect(texts('This is what they said, and that is that.')).not.toContain('that')
  })

  it('honours the limit', () => {
    const text = Array.from({ length: 40 }, (_, i) => `value${i} is ${i}.5 exactly`).join(' ')
    expect(clozeCandidates(text, { limit: 5 })).toHaveLength(5)
  })

  it('returns results in reading order', () => {
    const found = clozeCandidates('SM-2 uses 2.5 then `ease` later on.')
    const starts = found.map((c) => c.start)
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
  })

  it('returns nothing for empty or whitespace input', () => {
    expect(clozeCandidates('')).toEqual([])
    expect(clozeCandidates('   \n  ')).toEqual([])
  })
})
