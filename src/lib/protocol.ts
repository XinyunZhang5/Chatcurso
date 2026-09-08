import type { IngestPayload } from './store'

/**
 * Every message that crosses a context boundary. Content scripts cannot touch
 * the extension-origin IndexedDB, so all writes from a page are funnelled
 * through the service worker via these.
 */
export type RuntimeMessage =
  /** content script → worker: a scraped thread. */
  | { type: 'chatcurso:ingest'; payload: IngestPayload }
  /** content script or context menu → worker: save highlighted text. */
  | { type: 'chatcurso:clip'; payload: ClipRequest }
  /** worker → content script: build a clip from the current selection. */
  | { type: 'chatcurso:collect-clip' }
  /** UI → content script: scroll the page to a captured message. */
  | { type: 'chatcurso:navigate'; messageExternalId: string; text: string }
  /** worker → content script: show the in-page confirmation. */
  | { type: 'chatcurso:toast'; text: string }
  /** anyone → everyone: the database changed, re-read. */
  | { type: 'chatcurso:changed' }
  /** UI → worker: open the full-page notebook. */
  | { type: 'chatcurso:open-notebook'; view?: NotebookView }

export interface ClipRequest {
  text: string
  /** Markdown for the clip, when the page had structure worth keeping. */
  md?: string
  /** What was highlighted, when the clip was widened to the exchange around it. */
  excerpt?: string
  pageTitle: string
  url: string
}

export type NotebookView = 'library' | 'clips' | 'review' | 'tags' | 'settings'

export function isRuntimeMessage(value: unknown): value is RuntimeMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { type?: unknown }).type === 'string' &&
    (value as { type: string }).type.startsWith('chatcurso:')
  )
}
