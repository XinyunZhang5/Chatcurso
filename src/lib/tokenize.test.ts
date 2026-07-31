import { describe, expect, it } from 'vitest'
import { makeSnippet, makeTitle, queryTokens, tokenize } from './tokenize'

describe('tokenize', () => {
  it('splits latin text into word runs', () => {
    expect(tokenize('Spaced repetition works')).toEqual(
      expect.arrayContaining(['spaced', 'repetition', 'works']),
    )
  })

  it('keeps identifiers that contain punctuation', () => {
    expect(tokenize('use chrome.storage.local here')).toContain('chrome.storage.local')
  })

  it('indexes CJK as unigrams and bigrams', () => {
    const tokens = tokenize('间隔重复')
    expect(tokens).toEqual(expect.arrayContaining(['间', '隔', '重', '复']))
    expect(tokens).toEqual(expect.arrayContaining(['间隔', '隔重', '重复']))
  })

  it('handles mixed scripts in one string', () => {
    const tokens = tokenize('SM-2 算法')
    expect(tokens).toContain('sm-2')
    expect(tokens).toContain('算法')
  })

  it('returns nothing for empty input', () => {
    expect(tokenize('')).toEqual([])
  })
})

describe('queryTokens', () => {
  it('drops CJK unigrams already covered by a bigram', () => {
    // Intersecting on 复 alone would drag in every document containing it.
    const tokens = queryTokens('重复')
    expect(tokens).toContain('重复')
    expect(tokens).not.toContain('重')
    expect(tokens).not.toContain('复')
  })

  it('keeps a lone CJK character when no bigram covers it', () => {
    expect(queryTokens('复')).toEqual(['复'])
  })

  it('leaves latin queries untouched', () => {
    expect(queryTokens('ease factor')).toEqual(['ease', 'factor'])
  })
})

describe('makeTitle', () => {
  it('collapses whitespace and truncates', () => {
    expect(makeTitle('  hello\n\n  world  ')).toBe('hello world')
    expect(makeTitle('x'.repeat(100), 10)).toBe('xxxxxxxxxx…')
  })

  it('falls back for empty text', () => {
    expect(makeTitle('   ')).toBe('Untitled')
  })
})

describe('makeSnippet', () => {
  it('centres the window on the match', () => {
    const text = `${'a '.repeat(120)}needle${' b'.repeat(120)}`
    const snippet = makeSnippet(text, 'needle', 20)
    expect(snippet).toContain('needle')
    expect(snippet.startsWith('…')).toBe(true)
    expect(snippet.endsWith('…')).toBe(true)
  })

  it('falls back to the head of the text when there is no match', () => {
    expect(makeSnippet('short text', 'zzz', 50)).toBe('short text')
  })
})
