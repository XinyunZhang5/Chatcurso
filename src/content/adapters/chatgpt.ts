import { firstMatch, readContent, type RawTurn, type SiteAdapter } from './types'

/**
 * ---------------------------------------------------------------------------
 * Selectors — edit here when ChatGPT changes its markup.
 * ---------------------------------------------------------------------------
 */
const SEL = {
  /** Each turn carries its role as an attribute; this has been stable for a while. */
  turn: '[data-message-author-role]',
  /** The prose node inside a turn, preferred over the wrapper's chrome. */
  body: ['.whitespace-pre-wrap', '[data-message-content]', '.markdown'],
  /** Present only while a reply is generating. */
  streaming: [
    'button[data-testid="stop-button"]',
    '[data-testid="stop-button"]',
    '.result-streaming',
    'button[aria-label="Stop generating"]',
    'button[aria-label="Stop streaming"]',
  ],
} as const

export const chatgptAdapter: SiteAdapter = {
  id: 'chatgpt',

  readTurns(): RawTurn[] {
    const nodes = [...document.querySelectorAll<HTMLElement>(SEL.turn)]
    const turns: RawTurn[] = []

    for (const el of nodes) {
      const role = el.getAttribute('data-message-author-role')
      if (role !== 'user' && role !== 'assistant') continue

      const body = firstMatch(el, SEL.body)
      const { text, md } = readContent(body ?? el)
      if (!text) continue

      turns.push({
        role,
        text,
        md,
        externalId: el.getAttribute('data-message-id') ?? '',
        el,
      })
    }
    return turns
  },

  isStreaming(): boolean {
    return Boolean(firstMatch(document, SEL.streaming))
  },

  title(): string {
    // ChatGPT puts the thread name in the tab title; strip the product suffix.
    return document.title.replace(/\s*[|·-]\s*ChatGPT\s*$/i, '').trim()
  },

  findMessage(externalId: string): HTMLElement | null {
    if (!externalId) return null
    return document.querySelector<HTMLElement>(
      `${SEL.turn}[data-message-id="${CSS.escape(externalId)}"]`,
    )
  },
}
