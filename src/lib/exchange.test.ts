import { describe, expect, it } from 'vitest'
import { exchangeOf, toExchanges } from './exchange'
import type { Message } from './types'

function turn(seq: number, role: Message['role'], text: string): Message {
  return {
    id: `c1#${seq}`,
    conversationId: 'c1',
    source: 'chatgpt',
    role,
    externalId: '',
    text,
    seq,
    createdAt: 0,
    url: '',
    starred: 0,
    tags: [],
    note: '',
    kw: [],
  }
}

describe('toExchanges', () => {
  it('pairs each question with the reply it got', () => {
    const exchanges = toExchanges([
      turn(0, 'user', 'q1'),
      turn(1, 'assistant', 'a1'),
      turn(2, 'user', 'q2'),
      turn(3, 'assistant', 'a2'),
    ])

    expect(exchanges).toHaveLength(2)
    expect(exchanges[0].question?.text).toBe('q1')
    expect(exchanges[0].answers.map((a) => a.text)).toEqual(['a1'])
    expect(exchanges[1].question?.text).toBe('q2')
  })

  it('keeps a reply split across turns in one exchange', () => {
    const exchanges = toExchanges([
      turn(0, 'user', 'q1'),
      turn(1, 'assistant', 'a1'),
      turn(2, 'assistant', 'a1 continued'),
    ])

    expect(exchanges).toHaveLength(1)
    expect(exchanges[0].messages).toHaveLength(3)
  })

  it('does not lose a question that was never answered', () => {
    const exchanges = toExchanges([turn(0, 'user', 'q1'), turn(1, 'user', 'q2')])
    expect(exchanges.map((x) => x.question?.text)).toEqual(['q1', 'q2'])
    expect(exchanges[0].answers).toEqual([])
  })

  it('sorts by seq rather than trusting the order it was handed', () => {
    const exchanges = toExchanges([turn(1, 'assistant', 'a1'), turn(0, 'user', 'q1')])
    expect(exchanges).toHaveLength(1)
    expect(exchanges[0].question?.text).toBe('q1')
  })

  it('opens with an answer when the thread does', () => {
    const exchanges = toExchanges([turn(0, 'assistant', 'a0'), turn(1, 'user', 'q1')])
    expect(exchanges[0].question).toBeNull()
    expect(exchanges[0].answers.map((a) => a.text)).toEqual(['a0'])
  })
})

describe('exchangeOf', () => {
  it('finds the pair a single turn belongs to', () => {
    const messages = [
      turn(0, 'user', 'q1'),
      turn(1, 'assistant', 'a1'),
      turn(2, 'user', 'q2'),
      turn(3, 'assistant', 'a2'),
    ]
    expect(exchangeOf(messages, 'c1#3')?.question?.text).toBe('q2')
    expect(exchangeOf(messages, 'nope')).toBeNull()
  })
})
