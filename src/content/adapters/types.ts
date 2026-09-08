import { domToMarkdown } from '@/lib/dom-markdown'
import { markdownToPlain } from '@/lib/markdown'
import type { Role, SourceId } from '@/lib/types'

export interface RawTurn {
  role: Role
  text: string
  /** The same turn as Markdown, formulas included. */
  md: string
  /** The site's own message id, or '' when it does not expose one. */
  externalId: string
  el: HTMLElement
}

/**
 * Per-site DOM knowledge.
 *
 * These sites ship unannounced markup changes, so every adapter keeps its
 * selectors in one labelled block at the top of its file: when capture breaks,
 * the fix is editing that list, not reading the logic. When `readTurns` comes
 * back empty on a page that should have messages, the content script says so in
 * the console rather than silently recording nothing.
 */
export interface SiteAdapter {
  id: SourceId
  /** Ordered turns as currently rendered. */
  readTurns(): RawTurn[]
  /** True while a reply is still being written — capture waits for the end. */
  isStreaming(): boolean
  /** The thread title the site displays, if it exposes one. */
  title(): string
  findMessage(externalId: string): HTMLElement | null
}

/** First selector in the list that matches anything, or null. */
export function firstMatch(root: ParentNode, selectors: readonly string[]): Element | null {
  for (const sel of selectors) {
    const found = root.querySelector(sel)
    if (found) return found
  }
  return null
}

/** All matches from the first selector in the list that matches anything. */
export function firstMatchAll(root: ParentNode, selectors: readonly string[]): Element[] {
  for (const sel of selectors) {
    const found = root.querySelectorAll(sel)
    if (found.length) return [...found]
  }
  return []
}

/** The first selector in the list that matches anything on the page. */
export function pickWorking(root: ParentNode, selectors: readonly string[]): string | null {
  for (const sel of selectors) {
    if (root.querySelector(sel)) return sel
  }
  return null
}

/**
 * Interleaves user and assistant nodes back into conversation order.
 *
 * ChatGPT tags every turn with its role, but Claude and Gemini use different
 * elements for each side, so turns have to be gathered separately and then
 * re-sorted. querySelectorAll on a combined selector already returns document
 * order, which is conversation order on all three sites.
 *
 * Nested hits are collapsed to the outermost node — a selector that matches
 * both a wrapper and its content would otherwise record the same turn twice.
 */
export function collectOrdered(
  userSelectors: readonly string[],
  assistantSelectors: readonly string[],
): { el: HTMLElement; role: Role }[] {
  const userSel = pickWorking(document, userSelectors)
  const assistantSel = pickWorking(document, assistantSelectors)
  const parts = [userSel, assistantSel].filter((s): s is string => Boolean(s))
  if (!parts.length) return []

  const nodes = [...document.querySelectorAll<HTMLElement>(parts.join(','))]
  const set = new Set(nodes)
  const outermost = nodes.filter((n) => {
    for (let p = n.parentElement; p; p = p.parentElement) {
      if (set.has(p)) return false
    }
    return true
  })

  return outermost.map((el) => ({
    el,
    role: userSel && el.matches(userSel) ? ('user' as Role) : ('assistant' as Role),
  }))
}

/**
 * A rendered message, as Markdown plus a flat copy for search.
 *
 * `innerText` alone is what used to come out of here, and it loses precisely
 * the answers worth keeping: a KaTeX subscript is a separately positioned span,
 * so `\sigma_1 = 5` came back as "σ" and "1" on their own lines. Walking the
 * tree instead recovers the original TeX, and the list, table, and code
 * structure around it — see src/lib/dom-markdown.ts.
 */
export function readContent(el: Element | null | undefined): { text: string; md: string } {
  if (!el) return { text: '', md: '' }
  const md = domToMarkdown(el)
  // innerText stays as the safety net: markup the walker does not recognise
  // should degrade to the old behaviour rather than to nothing at all.
  return { md, text: markdownToPlain(md) || readText(el) }
}

/** Visible text of a rendered message, the way the page lays it out. */
export function readText(el: Element | null | undefined): string {
  if (!el) return ''
  const text = (el as HTMLElement).innerText ?? el.textContent ?? ''
  return text.replace(/\u00a0/g, ' ').trim()
}
