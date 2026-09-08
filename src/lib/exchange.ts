import type { Message } from './types'

/**
 * One question and the reply it got.
 *
 * A thread is captured whole — that is what keeps a re-capture idempotent — but
 * a thread is not the unit you study, quote, or file away. Splitting it back
 * into exchanges is done on read rather than at capture time, so the grouping
 * costs nothing in storage and stays correct when a thread grows.
 */
export interface Exchange {
  /** Stable within a conversation: the seq of the question, or of the first turn. */
  id: string
  conversationId: string
  question: Message | null
  /** Usually one, but a site can split a long reply across several turns. */
  answers: Message[]
  /** Question and answers in document order. */
  messages: Message[]
}

export function toExchanges(messages: Message[]): Exchange[] {
  const ordered = [...messages].sort((a, b) => a.seq - b.seq)
  const out: Exchange[] = []

  for (const message of ordered) {
    const current = out.at(-1)
    // A question always opens an exchange; a reply joins the one above it. A
    // thread that opens with a reply (a shared link, a system greeting) gets an
    // exchange with no question rather than being dropped.
    if (message.role === 'user' || !current) {
      out.push({
        id: `${message.conversationId}#${message.seq}`,
        conversationId: message.conversationId,
        question: message.role === 'user' ? message : null,
        answers: message.role === 'user' ? [] : [message],
        messages: [message],
      })
    } else {
      current.answers.push(message)
      current.messages.push(message)
    }
  }

  return out
}

/** The exchange a single turn belongs to. */
export function exchangeOf(messages: Message[], messageId: string): Exchange | null {
  return toExchanges(messages).find((x) => x.messages.some((m) => m.id === messageId)) ?? null
}
