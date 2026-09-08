import { collectOrdered, firstMatch, readContent, type RawTurn, type SiteAdapter } from './types'

/**
 * ---------------------------------------------------------------------------
 * Selectors — edit here when claude.ai changes its markup.
 *
 * Claude does not tag turns with a role attribute, so the two sides are matched
 * separately and re-interleaved by document order. Each list is tried in order
 * and the first one that matches anything wins, which buys some tolerance for
 * markup churn without needing a release.
 * ---------------------------------------------------------------------------
 */
const SEL = {
  user: ['[data-testid="user-message"]', 'div[data-test-render-count] .font-user-message'],
  assistant: [
    '[data-testid="assistant-message"]',
    '.font-claude-message',
    '.font-claude-response',
  ],
  body: ['.prose', '.whitespace-pre-wrap'],
  streaming: [
    '[data-is-streaming="true"]',
    'button[aria-label="Stop response"]',
    'button[aria-label="Stop generating"]',
  ],
  /** Claude has no per-message id in the DOM, so jump-to-message falls back to text. */
  messageId: ['data-message-id', 'data-uuid'],
} as const

function idOf(el: HTMLElement): string {
  for (const attr of SEL.messageId) {
    const v = el.getAttribute(attr)
    if (v) return v
  }
  return ''
}

export const claudeAdapter: SiteAdapter = {
  id: 'claude',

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
    return document.title.replace(/\s*[|·-]\s*Claude\s*$/i, '').trim()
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
