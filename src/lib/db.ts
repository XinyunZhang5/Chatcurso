import Dexie, { type EntityTable } from 'dexie'
import type { Card, Clip, Conversation, Message, ReviewLog } from './types'

/**
 * Everything lives in IndexedDB on the extension's own origin. Nothing is sent
 * anywhere — Chatcurso declares no remote host permissions and makes no fetch
 * calls, which is the whole point of the product.
 *
 * IndexedDB rather than chrome.storage.local because assistant answers are
 * large: storage.local tops out at a few MB without `unlimitedStorage` and, more
 * importantly, has no indexes, so every search would mean deserializing the
 * entire corpus.
 */
class ChatcursoDB extends Dexie {
  conversations!: EntityTable<Conversation, 'id'>
  messages!: EntityTable<Message, 'id'>
  clips!: EntityTable<Clip, 'id'>
  cards!: EntityTable<Card, 'id'>
  reviews!: EntityTable<ReviewLog, 'id'>

  constructor() {
    super('chatcurso')
    this.version(1).stores({
      conversations: 'id, source, updatedAt, createdAt, starred, archived, *tags',
      // [conversationId+seq] backs the ordered read of a single thread.
      messages:
        'id, conversationId, [conversationId+seq], source, role, createdAt, starred, *tags, *kw',
      clips: 'id, createdAt, starred, *tags, *kw',
      cards: 'id, due, originId, originType, suspended, kind, *tags',
      reviews: '++id, cardId, ts',
    })
  }
}

export const db = new ChatcursoDB()

// ------------------------------------------------------------- change events --

export const CHANGE_EVENT = 'chatcurso:changed'

const local = new EventTarget()

/**
 * Announce a write so every open surface re-reads.
 *
 * Two channels are needed: `chrome.runtime.sendMessage` reaches *other* contexts
 * (side panel, notebook tab, worker) but deliberately never echoes back to the
 * sender, so a local EventTarget covers the context that made the edit.
 */
export function notifyChanged(): void {
  local.dispatchEvent(new Event(CHANGE_EVENT))
  try {
    void chrome.runtime.sendMessage({ type: CHANGE_EVENT })?.catch?.(() => {})
  } catch {
    // No receiver is a normal state, not an error.
  }
}

export function onChanged(handler: () => void): () => void {
  const localHandler = () => handler()
  local.addEventListener(CHANGE_EVENT, localHandler)

  const runtimeHandler = (msg: unknown) => {
    if (msg && typeof msg === 'object' && (msg as { type?: string }).type === CHANGE_EVENT) {
      handler()
    }
  }
  chrome.runtime.onMessage.addListener(runtimeHandler)

  return () => {
    local.removeEventListener(CHANGE_EVENT, localHandler)
    chrome.runtime.onMessage.removeListener(runtimeHandler)
  }
}
