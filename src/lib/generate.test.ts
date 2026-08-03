import { describe, expect, it } from 'vitest'
import { buildTranscript, GenerationError, parseCards } from './generate'
import type { Message } from './types'

/**
 * The network call itself is not tested here. What is worth testing is the
 * boundary either side of it: a schema constrains the model but does not
 * guarantee the fields are usable, and a long thread must not be sent whole.
 */

function message(overrides: Partial<Message>): Message {
  return {
    id: 'm',
    conversationId: 'c',
    source: 'claude',
    role: 'user',
    externalId: '',
    text: 'text',
    seq: 0,
    createdAt: 0,
    url: '',
    starred: 0,
    tags: [],
    note: '',
    kw: [],
    ...overrides,
  }
}

describe('parseCards', () => {
  it('accepts well-formed cards', () => {
    const cards = parseCards(
      JSON.stringify({
        cards: [
          { kind: 'qa', front: 'Q?', back: 'A.', tags: ['memory'] },
          { kind: 'cloze', front: 'Ease is {{2.5}}.', back: '2.5', tags: [] },
        ],
      }),
    )
    expect(cards).toHaveLength(2)
    expect(cards[1].kind).toBe('cloze')
  })

  it('drops a question card with no answer', () => {
    const cards = parseCards(
      JSON.stringify({
        cards: [
          { kind: 'qa', front: 'Q?', back: '   ', tags: [] },
          { kind: 'qa', front: 'Real?', back: 'Yes.', tags: [] },
        ],
      }),
    )
    expect(cards).toHaveLength(1)
    expect(cards[0].front).toBe('Real?')
  })

  it('drops a cloze card that hides nothing', () => {
    const cards = parseCards(
      JSON.stringify({
        cards: [
          { kind: 'cloze', front: 'No braces here.', back: 'x', tags: [] },
          { kind: 'cloze', front: 'Ease is {{2.5}}.', back: '2.5', tags: [] },
        ],
      }),
    )
    expect(cards).toHaveLength(1)
  })

  it('treats an unknown kind as a question card', () => {
    const [card] = parseCards(
      JSON.stringify({ cards: [{ kind: 'nonsense', front: 'Q?', back: 'A.', tags: [] }] }),
    )
    expect(card.kind).toBe('qa')
  })

  it('survives non-string tags', () => {
    const [card] = parseCards(
      JSON.stringify({ cards: [{ kind: 'qa', front: 'Q?', back: 'A.', tags: ['ok', 7, null] }] }),
    )
    expect(card.tags).toEqual(['ok'])
  })

  it('throws on malformed JSON', () => {
    expect(() => parseCards('not json at all')).toThrow(GenerationError)
  })

  it('throws when every card is unusable rather than saving nothing silently', () => {
    expect(() =>
      parseCards(JSON.stringify({ cards: [{ kind: 'qa', front: '', back: '', tags: [] }] })),
    ).toThrow(GenerationError)
  })

  it('throws on an empty response', () => {
    expect(() => parseCards('   ')).toThrow(GenerationError)
  })
})

describe('buildTranscript', () => {
  it('orders turns by seq and labels each side', () => {
    const { transcript, truncated } = buildTranscript('Title', [
      message({ seq: 1, role: 'assistant', text: 'second' }),
      message({ seq: 0, role: 'user', text: 'first' }),
    ])
    expect(truncated).toBe(false)
    expect(transcript.indexOf('Asked: first')).toBeLessThan(transcript.indexOf('Answered: second'))
  })

  it('keeps the tail of a long thread and says so', () => {
    const long = message({ seq: 0, text: 'x'.repeat(60_000) })
    const { transcript, truncated } = buildTranscript('Title', [long])
    expect(truncated).toBe(true)
    expect(transcript).toContain('[earlier turns omitted]')
    expect(transcript.length).toBeLessThan(45_000)
  })
})
