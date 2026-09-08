import { collectOrdered, firstMatch, readContent, type RawTurn, type SiteAdapter } from './types'

/**
 * ---------------------------------------------------------------------------
 * Selectors — edit here when Gemini changes its markup.
 *
 * Gemini is an Angular app built from custom elements, so the tag names are the
 * most durable hooks available; the class-based entries below are fallbacks.
 * ---------------------------------------------------------------------------
 */
const SEL = {
  user: ['user-query', '.query-content', '.user-query-container'],
  assistant: ['model-response', 'message-content.model-response-text', '.response-container-content'],
  body: ['.query-text', '.markdown', 'message-content', '.model-response-text'],
  streaming: [
    '.response-container.streaming',
    'button[aria-label="Stop response"]',
    'button[aria-label*="Stop" i]',
  ],
  messageId: ['id', 'data-message-id'],
} as const

function idOf(el: HTMLElement): string {
  for (const attr of SEL.messageId) {
    const v = el.getAttribute(attr)
    if (v) return v
  }
  return ''
}

export const geminiAdapter: SiteAdapter = {
  id: 'gemini',

  readTurns(): RawTurn[] {
    const turns: RawTurn[] = []
    for (const { el, role } of collectOrdered(SEL.user, SEL.assistant)) {
      const { text, md } = readContent(firstMatch(el, SEL.body) ?? el)
      if (!text) continue
      turns.push({ role, text, md, externalId: idOf(el), el })
    }
    return turns
  },

  isStreaming(): boolean {
    return Boolean(firstMatch(document, SEL.streaming))
  },

  title(): string {
    return document.title.replace(/\s*[|·-]\s*Gemini\s*$/i, '').trim()
  },

  findMessage(externalId: string): HTMLElement | null {
    if (!externalId) return null
    for (const attr of SEL.messageId) {
      const found = document.querySelector<HTMLElement>(`[${attr}="${CSS.escape(externalId)}"]`)
      if (found) return found
    }
    return null
  },
}
