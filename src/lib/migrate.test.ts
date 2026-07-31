import { describe, expect, it } from 'vitest'
import { db } from './db'
import { migrateLegacyIfNeeded } from './migrate'
import { listMessages } from './store'
import { setLegacyStorage } from '@/test/setup'

/**
 * v0.1 stored one flat, newest-first array of prompts in chrome.storage.local
 * with no conversation grouping and no assistant replies.
 */
const LEGACY_KEY = 'captured_prompts_v1'

describe('migrateLegacyIfNeeded', () => {
  it('regroups a flat prompt list into threads', async () => {
    setLegacyStorage(LEGACY_KEY, [
      {
        id: '3',
        content: 'third question',
        ts: 3000,
        url: 'https://chatgpt.com/c/aaa',
        msgId: 'm3',
      },
      {
        id: '2',
        content: 'second question',
        ts: 2000,
        url: 'https://chatgpt.com/c/bbb',
        msgId: 'm2',
      },
      {
        id: '1',
        content: 'first question',
        ts: 1000,
        url: 'https://chatgpt.com/c/aaa',
        msgId: 'm1',
      },
    ])

    const imported = await migrateLegacyIfNeeded()
    expect(imported).toBe(3)
    expect(await db.conversations.count()).toBe(2)

    const first = await listMessages('chatgpt:aaa')
    // The legacy array is newest-first; the thread must read oldest-first.
    expect(first.map((m) => m.text)).toEqual(['first question', 'third question'])
    expect(first.every((m) => m.role === 'user')).toBe(true)
  })

  it('runs once, even when called repeatedly', async () => {
    setLegacyStorage(LEGACY_KEY, [
      { id: '1', content: 'only prompt', ts: 1000, url: 'https://chatgpt.com/c/aaa' },
    ])

    expect(await migrateLegacyIfNeeded()).toBe(1)
    expect(await migrateLegacyIfNeeded()).toBe(0)
    expect(await db.messages.count()).toBe(1)
  })

  it('files prompts with no thread id under one bucket rather than dropping them', async () => {
    setLegacyStorage(LEGACY_KEY, [
      { id: '1', content: 'no conversation id here', ts: 1000, url: 'https://chatgpt.com/' },
    ])

    await migrateLegacyIfNeeded()
    const conversation = await db.conversations.get('chatgpt:legacy-unfiled')
    expect(conversation?.messageCount).toBe(1)
  })

  it('tags imported records so they can be told apart later', async () => {
    setLegacyStorage(LEGACY_KEY, [
      { id: '1', content: 'imported prompt', ts: 1000, url: 'https://chatgpt.com/c/aaa' },
    ])
    await migrateLegacyIfNeeded()

    const [message] = await listMessages('chatgpt:aaa')
    expect(message.tags).toContain('imported')
  })

  it('does nothing when there is no legacy data', async () => {
    expect(await migrateLegacyIfNeeded()).toBe(0)
    expect(await db.conversations.count()).toBe(0)
  })

  it('leaves the legacy array in place as a safety net', async () => {
    const legacy = [{ id: '1', content: 'keep me', ts: 1000, url: 'https://chatgpt.com/c/aaa' }]
    setLegacyStorage(LEGACY_KEY, legacy)
    await migrateLegacyIfNeeded()

    const stored = await chrome.storage.local.get(LEGACY_KEY)
    expect(stored[LEGACY_KEY]).toEqual(legacy)
  })
})
