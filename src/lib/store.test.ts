import { describe, expect, it } from 'vitest'
import { db } from './db'
import { search } from './search'
import {
  addClip,
  ingestConversation,
  listMessages,
  setNote,
  setStarred,
  setTags,
  renameConversation,
  type IngestPayload,
} from './store'

function payload(overrides: Partial<IngestPayload> = {}): IngestPayload {
  return {
    source: 'chatgpt',
    externalId: 'thread-1',
    title: 'Spaced repetition',
    url: 'https://chatgpt.com/c/thread-1',
    turns: [
      { role: 'user', seq: 0, externalId: 'm1', text: 'How does the ease factor work?' },
      {
        role: 'assistant',
        seq: 1,
        externalId: 'm2',
        text: 'The ease factor multiplies the interval after each successful review.',
      },
    ],
    ...overrides,
  }
}

describe('captured markdown', () => {
  it('keeps the markdown and derives the flat copy from it', async () => {
    await ingestConversation(
      payload({
        turns: [
          {
            role: 'user',
            seq: 0,
            externalId: 'm1',
            text: '',
            md: '奇异值：$\\sigma_1 = 5$',
          },
          {
            role: 'assistant',
            seq: 1,
            externalId: 'm2',
            text: '',
            md: '1. **秩**：rank 为 2\n2. **零空间**：$v_3$',
          },
        ],
      }),
    )

    const [question, answer] = await listMessages('chatgpt:thread-1')
    expect(question.md).toBe('奇异值：$\\sigma_1 = 5$')
    // Search and snippets read the flat copy, so no `**` or `$` may reach it.
    expect(question.text).toBe('奇异值：\\sigma_1 = 5')
    expect(answer.text).toBe('1. 秩：rank 为 2\n2. 零空间：v_3')
    expect(answer.kw).toContain('rank')
  })

  it('still stores turns that only ever had flat text', async () => {
    await ingestConversation(payload())
    const [question] = await listMessages('chatgpt:thread-1')
    expect(question.text).toBe('How does the ease factor work?')
    expect(question.md).toBe('')
  })
})

describe('ingestConversation', () => {
  it('stores turns under a namespaced conversation', async () => {
    const result = await ingestConversation(payload())
    expect(result.conversationId).toBe('chatgpt:thread-1')
    expect(result.inserted).toBe(2)

    const conversation = await db.conversations.get('chatgpt:thread-1')
    expect(conversation?.messageCount).toBe(2)
    expect(conversation?.source).toBe('chatgpt')
  })

  it('is idempotent: re-capturing updates instead of duplicating', async () => {
    await ingestConversation(payload())
    const second = await ingestConversation(payload())

    expect(second.inserted).toBe(0)
    expect(second.updated).toBe(2)
    expect(await db.messages.count()).toBe(2)
  })

  it('keeps stars, tags, and notes when a thread is re-captured', async () => {
    await ingestConversation(payload())
    const [first] = await listMessages('chatgpt:thread-1')

    await setStarred('message', first.id, true)
    await setTags('message', first.id, ['memory'])
    await setNote('message', first.id, 'worth remembering')

    await ingestConversation(payload())

    const after = await db.messages.get(first.id)
    expect(after?.starred).toBe(1)
    expect(after?.tags).toEqual(['memory'])
    expect(after?.note).toBe('worth remembering')
  })

  it('picks up an edited answer on the next capture', async () => {
    await ingestConversation(payload())
    await ingestConversation(
      payload({
        turns: [
          { role: 'user', seq: 0, externalId: 'm1', text: 'How does the ease factor work?' },
          { role: 'assistant', seq: 1, externalId: 'm2', text: 'Rewritten answer.' },
        ],
      }),
    )

    const messages = await listMessages('chatgpt:thread-1')
    expect(messages[1].text).toBe('Rewritten answer.')
    expect(messages).toHaveLength(2)
  })

  it('stops overwriting the title once you rename a thread', async () => {
    await ingestConversation(payload())
    await renameConversation('chatgpt:thread-1', 'My own name')
    await ingestConversation(payload({ title: 'Site chose this' }))

    const conversation = await db.conversations.get('chatgpt:thread-1')
    expect(conversation?.title).toBe('My own name')
  })

  it('keeps the same raw id on two sites apart', async () => {
    await ingestConversation(payload())
    await ingestConversation(payload({ source: 'claude' }))

    expect(await db.conversations.count()).toBe(2)
    expect(await db.conversations.get('claude:thread-1')).toBeDefined()
  })

  it('returns turns in order', async () => {
    await ingestConversation(
      payload({
        turns: [
          { role: 'assistant', seq: 2, externalId: 'c', text: 'third' },
          { role: 'user', seq: 0, externalId: 'a', text: 'first' },
          { role: 'assistant', seq: 1, externalId: 'b', text: 'second' },
        ],
      }),
    )
    const messages = await listMessages('chatgpt:thread-1')
    expect(messages.map((m) => m.text)).toEqual(['first', 'second', 'third'])
  })

  it('ignores blank turns', async () => {
    const result = await ingestConversation(
      payload({ turns: [{ role: 'user', seq: 0, externalId: 'x', text: '   ' }] }),
    )
    expect(result.inserted).toBe(0)
    expect(await db.messages.count()).toBe(0)
  })
})

describe('search', () => {
  it('finds a phrase across turns and clippings', async () => {
    await ingestConversation(payload())
    await addClip({
      text: 'The ease factor is the multiplier.',
      pageTitle: 'Notes',
      url: 'https://example.com',
    })

    const hits = await search('ease factor')
    expect(hits.length).toBeGreaterThanOrEqual(3)
    expect(hits.some((h) => h.kind === 'clip')).toBe(true)
    expect(hits.some((h) => h.kind === 'message')).toBe(true)
  })

  it('requires every query token to be present', async () => {
    await ingestConversation(payload())
    expect(await search('ease factor')).not.toHaveLength(0)
    expect(await search('ease unicorn')).toHaveLength(0)
  })

  it('matches Chinese without a word segmenter', async () => {
    await ingestConversation(
      payload({
        externalId: 'cn',
        turns: [
          { role: 'user', seq: 0, externalId: 'cn1', text: '间隔重复到底有没有用?' },
          { role: 'assistant', seq: 1, externalId: 'cn2', text: '有用,前提是你真的按期复习。' },
        ],
      }),
    )

    expect(await search('间隔重复')).not.toHaveLength(0)
    expect(await search('复习')).not.toHaveLength(0)
    // 重 and 复 both appear, but never adjacent in the second turn.
    expect((await search('重复')).every((h) => h.id.includes('cn1'))).toBe(true)
  })

  it('ranks an exact phrase above scattered tokens', async () => {
    await ingestConversation(
      payload({
        externalId: 'rank',
        turns: [
          { role: 'user', seq: 0, externalId: 'r1', text: 'ease is one thing and factor another' },
          { role: 'assistant', seq: 1, externalId: 'r2', text: 'the ease factor, exactly' },
        ],
      }),
    )
    const hits = await search('ease factor')
    expect(hits[0].id).toContain('r2')
  })

  it('honours the starred filter', async () => {
    await ingestConversation(payload())
    const [first] = await listMessages('chatgpt:thread-1')
    await setStarred('message', first.id, true)

    const hits = await search('ease', { starredOnly: true })
    expect(hits).toHaveLength(1)
    expect(hits[0].id).toBe(first.id)
  })

  it('honours the role filter', async () => {
    await ingestConversation(payload())
    const hits = await search('ease', { kinds: ['message'], roles: ['user'] })
    expect(hits).toHaveLength(1)
    expect(hits[0].title).toContain('How does')
  })

  it('falls back to a scan for queries too short to index', async () => {
    await ingestConversation(
      payload({
        externalId: 'short',
        turns: [{ role: 'user', seq: 0, externalId: 's1', text: 'R is a language' }],
      }),
    )
    const hits = await search('R is')
    expect(hits.length).toBeGreaterThan(0)
  })

  it('returns recent items for an empty query', async () => {
    await ingestConversation(payload())
    const hits = await search('   ')
    expect(hits).toHaveLength(2)
  })
})
