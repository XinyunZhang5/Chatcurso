import { db } from './db'
import { conversationKey, detectSource, externalConversationId } from './sources'
import { makeTitle, normalizeText, tokenize } from './tokenize'
import type { Conversation, Message } from './types'

const LEGACY_KEY = 'captured_prompts_v1'
const DONE_KEY = 'chatcurso_migrated_v1'

/** The shape v0.1 wrote to chrome.storage.local. */
interface LegacyItem {
  id?: string
  title?: string
  content?: string
  ts?: number
  url?: string
  msgId?: string
}

let inFlight: Promise<number> | null = null

/**
 * Moves v0.1 records out of chrome.storage.local and into IndexedDB.
 *
 * v0.1 stored one flat array of prompts with no conversation grouping and no
 * assistant replies, so the best we can do is re-derive the thread from each
 * record's URL and file every prompt under it as a user turn. The legacy array
 * is left untouched — if this goes wrong you can still read your old data.
 *
 * Safe to call from anywhere and as often as you like; the work happens once.
 */
export function migrateLegacyIfNeeded(): Promise<number> {
  inFlight ??= run().finally(() => {
    inFlight = null
  })
  return inFlight
}

async function run(): Promise<number> {
  const flags = await chrome.storage.local.get(DONE_KEY)
  if (flags[DONE_KEY]) return 0

  const data = await chrome.storage.local.get(LEGACY_KEY)
  const legacy = data[LEGACY_KEY]
  if (!Array.isArray(legacy) || legacy.length === 0) {
    await chrome.storage.local.set({ [DONE_KEY]: Date.now() })
    return 0
  }

  // v0.1 unshifted new items, so the array is newest-first.
  const items = (legacy as LegacyItem[])
    .filter((it) => normalizeText(it?.content).length > 0)
    .slice()
    .reverse()

  const byConversation = new Map<string, LegacyItem[]>()
  for (const item of items) {
    const url = item.url || ''
    const source = detectSource(url) ?? 'chatgpt'
    const external = externalConversationId(url) || 'legacy-unfiled'
    const key = conversationKey(source, external)
    const bucket = byConversation.get(key)
    if (bucket) bucket.push(item)
    else byConversation.set(key, [item])
  }

  const messages: Message[] = []
  const conversations: Conversation[] = []

  for (const [conversationId, bucket] of byConversation) {
    const [source, externalId] = splitKey(conversationId)
    const timestamps = bucket.map((b) => b.ts ?? Date.now())

    bucket.forEach((item, seq) => {
      const text = normalizeText(item.content)
      messages.push({
        id: item.msgId ? `${conversationId}#${item.msgId}` : `${conversationId}#user-${seq}`,
        conversationId,
        source,
        role: 'user',
        externalId: item.msgId ?? '',
        text,
        seq,
        createdAt: item.ts ?? Date.now(),
        url: item.url ?? '',
        starred: 0,
        tags: ['imported'],
        note: '',
        kw: tokenize(text),
      })
    })

    conversations.push({
      id: conversationId,
      source,
      externalId,
      title: makeTitle(normalizeText(bucket[0].content)),
      url: bucket[0].url ?? '',
      createdAt: Math.min(...timestamps),
      updatedAt: Math.max(...timestamps),
      messageCount: bucket.length,
      starred: 0,
      archived: 0,
      titleLocked: 0,
      tags: ['imported'],
      note: '',
    })
  }

  await db.transaction('rw', db.conversations, db.messages, async () => {
    // bulkPut, not bulkAdd: re-running after a partial failure must not throw.
    await db.messages.bulkPut(messages)
    await db.conversations.bulkPut(conversations)
  })

  await chrome.storage.local.set({ [DONE_KEY]: Date.now() })
  return messages.length
}

function splitKey(key: string): [Conversation['source'], string] {
  const at = key.indexOf(':')
  return [key.slice(0, at) as Conversation['source'], key.slice(at + 1)]
}
