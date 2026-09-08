import { useEffect, useMemo, useRef, useState } from 'react'
import { BookmarkSimple, PaperPlaneRight } from '@phosphor-icons/react'
import { domToMarkdown, rangeToMarkdown } from '@/lib/dom-markdown'
import { addClip, ingestConversation } from '@/lib/store'
import { SOURCE_LABEL, type SourceId } from '@/lib/types'
import { Markdown } from '@/ui/components/Markdown'
import { JUMP_EVENT, type JumpDetail } from './chrome-stub'
import { MOCK_SITES, MOCK_THREAD_ID, MOCK_TITLE, SCRIPT, type ScriptedTurn } from './sample-data'

/**
 * A stand-in for an AI chat page.
 *
 * Deliberately not a reproduction of any real product's interface: it borrows no
 * layout, mark, or colour from ChatGPT, Claude, or Gemini, and says on its face
 * that it is a simulation. What is real is everything downstream. Pressing send
 * runs the same `ingestConversation` the extension's service worker runs, so the
 * side panel beside it updates through the production code path rather than a
 * scripted animation.
 *
 * Capture goes through the DOM for the same reason. The turns below are
 * rendered as real Markdown and real KaTeX, then read back out with
 * `domToMarkdown` — so the formula in the last answer survives the same trip
 * here that it takes on a live page, instead of being handed over as a string
 * the demo happened to already have.
 */
export function MockChat() {
  const [site, setSite] = useState<SourceId>('chatgpt')
  const [revealed, setRevealed] = useState(0)
  const [selection, setSelection] = useState<{
    text: string
    md: string
    excerpt: string
    top: number
    left: number
  } | null>(null)
  const [clipped, setClipped] = useState(false)

  const paneRef = useRef<HTMLDivElement>(null)
  const turnRefs = useRef(new Map<string, HTMLDivElement>())
  const bodyRefs = useRef(new Map<string, HTMLDivElement>())

  const turns = useMemo(() => SCRIPT.flat(), [])
  const shown = turns.slice(0, revealed)
  const nextPrompt = SCRIPT[Math.floor(revealed / 2)]?.[0]?.text ?? ''
  const finished = revealed >= turns.length

  const send = () => {
    if (!finished) setRevealed(revealed + 2)
  }

  // Capture runs after the turns are on screen, because it reads them off the
  // page: the content script cannot scrape markup the browser has not laid out
  // yet either.
  useEffect(() => {
    if (!revealed) return
    void ingestConversation({
      source: site,
      externalId: MOCK_THREAD_ID,
      title: MOCK_TITLE,
      url: `https://example.com/${MOCK_THREAD_ID}`,
      turns: turns.slice(0, revealed).map((turn, seq) => ({
        role: turn.role,
        text: turn.text,
        md: domToMarkdown(bodyRefs.current.get(turn.externalId)),
        externalId: turn.externalId,
        seq,
      })),
    })
  }, [revealed, site, turns])

  // The side panel's "Find on page" reaches a content script through
  // chrome.tabs.sendMessage. Here the stub turns that into an event, and this
  // pane plays the part of the content script.
  useEffect(() => {
    const onJump = (event: Event) => {
      const { messageExternalId, text } = (event as CustomEvent<JumpDetail>).detail
      const el =
        turnRefs.current.get(messageExternalId) ??
        [...turnRefs.current.values()].find((node) => node.innerText.includes(text.slice(0, 40)))
      if (!el) return

      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.dataset.flash = '1'
      setTimeout(() => delete el.dataset.flash, 1600)
    }
    window.addEventListener(JUMP_EVENT, onJump)
    return () => window.removeEventListener(JUMP_EVENT, onJump)
  }, [])

  // Mirrors the content script: a selection inside the page offers to clip.
  useEffect(() => {
    const onUp = () => {
      setTimeout(() => {
        const sel = window.getSelection()
        const text = sel?.toString().trim() ?? ''
        const pane = paneRef.current
        if (!sel || sel.isCollapsed || text.length < 2 || !pane) return setSelection(null)
        if (!pane.contains(sel.anchorNode)) return setSelection(null)

        const range = sel.getRangeAt(0)
        const rect = range.getBoundingClientRect()
        const paneRect = pane.getBoundingClientRect()
        const excerpt = rangeToMarkdown(range)
        // Same rule as the content script: a highlight inside an answer is a
        // request to keep that answer, so the clip grows to the whole exchange.
        const pair = exchangeAround(range, turns, bodyRefs.current)
        setSelection({
          text,
          md: pair || excerpt,
          excerpt: pair ? excerpt : '',
          top: rect.top - paneRect.top - 36,
          left: Math.max(8, rect.left - paneRect.left),
        })
      }, 10)
    }
    document.addEventListener('mouseup', onUp)
    return () => document.removeEventListener('mouseup', onUp)
  }, [])

  const clip = () => {
    if (!selection) return
    void addClip({
      text: selection.text,
      md: selection.md,
      excerpt: selection.excerpt,
      pageTitle: `${SOURCE_LABEL[site]} thread: ${MOCK_TITLE}`,
      url: `https://example.com/${MOCK_THREAD_ID}`,
      tags: ['clipped in the demo'],
    })
    setSelection(null)
    setClipped(true)
    setTimeout(() => setClipped(false), 2200)
    window.getSelection()?.removeAllRanges()
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-panel border border-line bg-surface">
      <header className="flex flex-none flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
          Simulated page
        </span>
        <span className="text-[11.5px] text-muted">standing in for</span>
        <div className="flex gap-1">
          {MOCK_SITES.map((s) => (
            <button
              key={s.id}
              type="button"
              className="pill"
              data-active={site === s.id}
              onClick={() => {
                setSite(s.id)
                setRevealed(0)
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </header>

      <div ref={paneRef} className="relative min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {shown.length === 0 ? (
          <p className="mx-auto max-w-[38ch] pt-10 text-center text-[12.5px] leading-relaxed text-faint">
            Press send below. The thread appears here, and the panel on the right fills in the way
            it would beside a real tab.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {shown.map((turn) => (
              <div
                key={turn.externalId}
                ref={(node) => {
                  if (node) turnRefs.current.set(turn.externalId, node)
                }}
                className="rounded-card p-2.5 transition-shadow data-[flash]:shadow-[0_0_0_2px_var(--color-accent)]"
                style={
                  turn.role === 'user'
                    ? { background: 'var(--color-raised)' }
                    : { borderLeft: '2px solid var(--color-line)' }
                }
              >
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
                  {turn.role === 'user' ? 'You' : SOURCE_LABEL[site]}
                </span>
                <div
                  ref={(node) => {
                    if (node) bodyRefs.current.set(turn.externalId, node)
                  }}
                  className="mt-1 text-[13px] text-ink"
                >
                  <Markdown source={turn.md ?? turn.text} />
                </div>
              </div>
            ))}
          </div>
        )}

        {selection && (
          <button
            type="button"
            className="btn btn-primary absolute z-10 shadow-lg"
            style={{ top: selection.top, left: selection.left }}
            onMouseDown={(e) => {
              e.preventDefault()
              clip()
            }}
          >
            <BookmarkSimple size={13} weight="fill" />
            Clip
          </button>
        )}
      </div>

      <footer className="flex flex-none items-end gap-2 border-t border-line px-3 py-2.5">
        <p className="min-w-0 flex-1 rounded-card border border-line px-3 py-2 text-[12.5px] leading-snug text-muted">
          {finished ? 'That is the whole scripted thread.' : nextPrompt}
        </p>
        <button type="button" className="btn btn-primary" disabled={finished} onClick={send}>
          <PaperPlaneRight size={14} weight="fill" />
          Send
        </button>
      </footer>

      <p className="flex-none border-t border-line px-3 py-1.5 text-[11px] text-faint">
        {clipped
          ? 'Clipped. It is in the notebook below, under Clippings.'
          : 'Select any text above to clip it, the way the extension does on a real page.'}
      </p>
    </div>
  )
}

/** The question and reply around a highlight, as Markdown. */
function exchangeAround(
  range: Range,
  turns: ScriptedTurn[],
  bodies: Map<string, HTMLElement>,
): string {
  const index = turns.findIndex((turn) =>
    bodies.get(turn.externalId)?.contains(range.commonAncestorContainer),
  )
  if (index < 0) return ''

  const question = turns[index].role === 'user' ? turns[index] : turns[index - 1]
  const answer = turns[index].role === 'assistant' ? turns[index] : turns[index + 1]

  const part = (turn: ScriptedTurn | undefined, label: string) => {
    const body = turn && bodies.get(turn.externalId)
    return body ? `**${label}**\n\n${domToMarkdown(body)}` : ''
  }

  return [part(question, 'Me'), part(answer, 'Reply')].filter(Boolean).join('\n\n')
}
