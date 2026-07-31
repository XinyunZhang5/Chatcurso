import 'fake-indexeddb/auto'
import { beforeEach, vi } from 'vitest'
import { db } from '@/lib/db'

/**
 * Test environment.
 *
 * The data layer is exercised against a real IndexedDB implementation rather
 * than a mock, because the parts most likely to break (multiEntry indexes,
 * compound reads, transaction scope) are exactly the parts a mock would paper
 * over.
 */

const storage = new Map<string, unknown>()

// Only the handful of chrome.* calls the data layer makes.
vi.stubGlobal('chrome', {
  runtime: {
    sendMessage: () => Promise.resolve(),
    onMessage: { addListener: () => {}, removeListener: () => {} },
  },
  storage: {
    local: {
      get: (key: string) =>
        Promise.resolve(storage.has(key) ? { [key]: storage.get(key) } : {}),
      set: (values: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(values)) storage.set(k, v)
        return Promise.resolve()
      },
    },
  },
})

export function setLegacyStorage(key: string, value: unknown): void {
  storage.set(key, value)
}

export function clearLegacyStorage(): void {
  storage.clear()
}

beforeEach(async () => {
  await db.conversations.clear()
  await db.messages.clear()
  await db.clips.clear()
  await db.cards.clear()
  await db.reviews.clear()
  storage.clear()
})
