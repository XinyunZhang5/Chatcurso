import type { SourceId } from './types'

/**
 * URL-level knowledge about each supported site. Kept separate from the DOM
 * adapters in src/content/adapters so that page contexts (side panel, notebook,
 * migration) can reason about conversations without pulling in scraping code.
 */

export function detectSource(url: string): SourceId | null {
  let host: string
  try {
    host = new URL(url).hostname
  } catch {
    return null
  }
  if (host === 'chatgpt.com' || host === 'chat.openai.com') return 'chatgpt'
  if (host === 'claude.ai') return 'claude'
  if (host === 'gemini.google.com') return 'gemini'
  return null
}

/**
 * The site's own thread id, or '' before the site has assigned one (a brand-new
 * chat has no id in the URL until the first turn is persisted).
 */
export function externalConversationId(url: string): string {
  let path: string
  try {
    path = new URL(url).pathname
  } catch {
    return ''
  }

  // ChatGPT: /c/<id>, /g/<gpt-slug>/c/<id>, /share/<id>
  let m = path.match(/\/(?:c|share)\/([\w-]+)/)
  if (m) return m[1]
  // Claude: /chat/<id>
  m = path.match(/\/chat\/([\w-]+)/)
  if (m) return m[1]
  // Gemini: /app/<id>
  m = path.match(/\/app\/([\w-]+)/)
  if (m) return m[1]

  return ''
}

/** Namespaced primary key, so two sites can never collide on the same raw id. */
export function conversationKey(source: SourceId, externalId: string): string {
  return `${source}:${externalId}`
}

/** A best-effort permalink back to a thread on the originating site. */
export function conversationUrl(source: SourceId, externalId: string): string {
  if (!externalId) return ''
  switch (source) {
    case 'chatgpt':
      return `https://chatgpt.com/c/${externalId}`
    case 'claude':
      return `https://claude.ai/chat/${externalId}`
    case 'gemini':
      return `https://gemini.google.com/app/${externalId}`
    default:
      return ''
  }
}
