import { externalConversationId } from '@/lib/sources'
import { isRuntimeMessage, type RuntimeMessage } from '@/lib/protocol'
import type { CapturedTurn } from '@/lib/store'
import { adapterFor, type SiteAdapter } from './adapters'
import { highlight, hideClipButton, showClipButton, showToast } from './ui'

/**
 * Runs on the supported AI sites. Watches the thread, and once a reply has
 * finished streaming, sends the whole conversation to the service worker —
 * content scripts run on the page's origin and cannot reach the extension's
 * IndexedDB themselves.
 *
 * Capture is whole-thread and idempotent rather than incremental. Re-sending
 * everything is cheap, and it means an edited or regenerated answer corrects
 * itself on the next pass instead of leaving a stale copy behind.
 */

const DEBOUNCE_MS = 900
/** How long to keep waiting for the site to put a thread id in the URL. */
const ID_WAIT_MS = 30_000

const adapter: SiteAdapter | null = adapterFor(location.href)

if (!adapter) {
  console.warn('[Chatcurso] no adapter for', location.host)
} else {
  start(adapter)
}

function start(site: SiteAdapter): void {
  let timer: number | undefined
  let lastFingerprint = ''
  let lastUrl = location.href
  let firstSeenAt = Date.now()
  let warnedEmpty = false

  const schedule = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(capture, DEBOUNCE_MS)
  }

  async function capture(): Promise<void> {
    if (location.href !== lastUrl) {
      // Moving to another thread resets the dedupe state.
      lastUrl = location.href
      lastFingerprint = ''
      firstSeenAt = Date.now()
    }

    // Wait for the reply to finish; the observer will call back when it stops.
    if (site.isStreaming()) return

    const raw = site.readTurns()
    if (!raw.length) {
      if (!warnedEmpty && Date.now() - firstSeenAt > 8000) {
        warnedEmpty = true
        console.warn(
          `[Chatcurso] the ${site.id} adapter matched no messages. The site's markup has ` +
            `probably changed — update the SEL block in src/content/adapters/${site.id}.ts`,
        )
      }
      return
    }
    warnedEmpty = false

    const externalId = externalConversationId(location.href)
    if (!externalId) {
      // A brand-new chat has no id until the site persists the first turn.
      // Skipping is deliberate: inventing a placeholder id would create an
      // orphan thread that duplicates the real one moments later.
      if (Date.now() - firstSeenAt > ID_WAIT_MS) {
        console.info('[Chatcurso] waiting for a conversation id before saving.')
        firstSeenAt = Date.now()
      }
      return
    }

    const turns: CapturedTurn[] = raw.map((t, seq) => ({
      role: t.role,
      text: t.text,
      externalId: t.externalId,
      seq,
    }))

    const fingerprint = `${externalId}|${turns.length}|${turns
      .map((t) => `${t.role}:${t.externalId || t.text.length}`)
      .join(',')}|${turns.at(-1)?.text.length ?? 0}`
    if (fingerprint === lastFingerprint) return
    lastFingerprint = fingerprint

    const message: RuntimeMessage = {
      type: 'chatcurso:ingest',
      payload: {
        source: site.id,
        externalId,
        title: site.title(),
        url: location.href,
        turns,
      },
    }

    try {
      await chrome.runtime.sendMessage(message)
    } catch {
      // The worker restarts freely; retry on the next mutation.
      lastFingerprint = ''
    }
  }

  const observer = new MutationObserver(schedule)
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  })

  // SPA navigations do not fire a load event, so watch history directly.
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method]
    history[method] = function patched(this: History, ...args: Parameters<History['pushState']>) {
      const result = original.apply(this, args)
      schedule()
      return result
    }
  }
  window.addEventListener('popstate', schedule)

  schedule()
  installSelectionClipper()
  installMessageHandler(site)

  console.info(`[Chatcurso] capturing ${site.id}`)
}

// ------------------------------------------------------------ clip on select --

function installSelectionClipper(): void {
  const update = () => {
    const selection = window.getSelection()
    const text = selection?.toString().trim() ?? ''

    if (!selection || selection.isCollapsed || text.length < 2) {
      hideClipButton()
      return
    }

    const rect = selection.getRangeAt(0).getBoundingClientRect()
    if (!rect.width && !rect.height) {
      hideClipButton()
      return
    }

    showClipButton(rect, () => {
      void chrome.runtime
        .sendMessage({
          type: 'chatcurso:clip',
          payload: { text, pageTitle: document.title, url: location.href },
        } satisfies RuntimeMessage)
        .catch(() => showToast('Chatcurso could not save that clip.'))
    })
  }

  // mouseup fires before the selection settles on some pages; defer a frame.
  document.addEventListener('mouseup', () => setTimeout(update, 10), true)
  document.addEventListener('keyup', (e) => {
    if (e.shiftKey || e.key === 'Escape') setTimeout(update, 10)
  })
  document.addEventListener('scroll', hideClipButton, { passive: true, capture: true })
}

// ------------------------------------------------------------ jump to message --

function installMessageHandler(site: SiteAdapter): void {
  chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    if (!isRuntimeMessage(raw)) return false

    if (raw.type === 'chatcurso:navigate') {
      const el = site.findMessage(raw.messageExternalId) ?? findByText(site, raw.text)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        highlight(el)
      }
      sendResponse({ found: Boolean(el) })
      return true
    }

    if (raw.type === 'chatcurso:toast') {
      showToast(raw.text)
      sendResponse({ ok: true })
      return true
    }

    return false
  })
}

/**
 * Fallback for sites with no per-message id: find the turn whose text overlaps
 * the saved copy the most. Answers get edited and regenerated, so an exact
 * match is not something we can rely on.
 */
function findByText(site: SiteAdapter, text: string): HTMLElement | null {
  const target = text.replace(/\s+/g, ' ').trim()
  if (!target) return null

  let best: HTMLElement | null = null
  let bestScore = 0

  for (const turn of site.readTurns()) {
    const candidate = turn.text.replace(/\s+/g, ' ').trim()
    if (!candidate) continue

    const [longer, shorter] =
      candidate.length >= target.length ? [candidate, target] : [target, candidate]
    const score = longer.includes(shorter) ? shorter.length / longer.length : 0

    if (score > bestScore) {
      bestScore = score
      best = turn.el
    }
  }

  return bestScore > 0.6 ? best : null
}
