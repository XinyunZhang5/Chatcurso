/**
 * Stands in for the `chrome.*` surface so the real extension UI can run in an
 * ordinary tab.
 *
 * This is what makes the demo honest: the components on the page are the ones
 * that ship, reading and writing the same IndexedDB through the same store. Only
 * the browser APIs underneath are swapped, and only the handful the UI actually
 * calls.
 *
 * Imported for its side effect, and imported first: the modules that follow may
 * touch `chrome` as soon as they mount.
 */

/** Fired when the side panel asks the page to jump to a captured message. */
export const JUMP_EVENT = 'chatcurso-demo:jump'
/** Fired when the side panel asks to open the full notebook. */
export const OPEN_NOTEBOOK_EVENT = 'chatcurso-demo:open-notebook'

export interface JumpDetail {
  messageExternalId: string
  text: string
}

type Listener = (message: unknown) => void

const listeners = new Set<Listener>()
const memory = new Map<string, unknown>([
  // Tell the legacy importer it has already run; there is nothing to import.
  ['chatcurso_migrated_v1', Date.now()],
])

function dispatch<T>(name: string, detail?: T): void {
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

const stub = {
  runtime: {
    getURL: (path: string) => path,
    onMessage: {
      addListener: (fn: Listener) => listeners.add(fn),
      removeListener: (fn: Listener) => listeners.delete(fn),
    },
    sendMessage: async (message: unknown) => {
      const type = (message as { type?: string } | null)?.type
      if (type === 'chatcurso:open-notebook') {
        dispatch(OPEN_NOTEBOOK_EVENT)
        return { ok: true }
      }
      // Everything else is a broadcast; deliver it the way Chrome would, to
      // every listener except the sender.
      for (const fn of listeners) fn(message)
      return undefined
    },
  },

  storage: {
    local: {
      get: async (key: string) => (memory.has(key) ? { [key]: memory.get(key) } : {}),
      set: async (values: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(values)) memory.set(k, v)
      },
    },
  },

  // Card generation is the extension's one opt-in network feature. The demo
  // answers "not granted" and refuses to grant, so the settings page renders
  // its real off state and no visitor can point this page at an API.
  permissions: {
    contains: async () => false,
    request: async () => false,
    remove: async () => {},
  },

  tabs: {
    // A tab that is not on the captured thread, so jumpToMessage takes its
    // navigate-then-retry path and lands on the message a moment later.
    query: async () => [{ id: 1, url: 'https://example.com/', title: 'Demo' }],
    update: async () => {},
    create: async ({ url }: { url: string }) => {
      window.open(url, '_blank', 'noreferrer')
    },
    sendMessage: async (_tabId: number, message: unknown) => {
      const request = message as { type?: string; messageExternalId?: string; text?: string }
      if (request?.type === 'chatcurso:navigate') {
        dispatch<JumpDetail>(JUMP_EVENT, {
          messageExternalId: request.messageExternalId ?? '',
          text: request.text ?? '',
        })
        return { found: true }
      }
      return { ok: true }
    },
  },
}

;(globalThis as unknown as { chrome: typeof stub }).chrome = stub
