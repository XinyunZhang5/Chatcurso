import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  ArrowSquareOut,
  CardsThree,
  Copy,
  DownloadSimple,
  NotePencil,
  Selection,
  Sparkle,
} from '@phosphor-icons/react'
import {
  createCard,
  deleteConversation,
  listMessages,
  renameConversation,
  setArchived,
  setNote,
  setStarred,
  setTags,
} from '@/lib/store'
import { hasApiPermission, loadSettings, type Settings } from '@/lib/settings'
import { clozeCandidates, type Candidate } from '@/lib/candidates'
import { toExchanges, type Exchange } from '@/lib/exchange'
import { makeCloze } from '@/lib/sm2'
import { conversationToMarkdown, download, exchangeToMarkdown, slugify } from '@/lib/transfer'
import { SOURCE_LABEL, type Conversation, type Message } from '@/lib/types'
import { useLive } from '../hooks'
import { CardComposer, type CardDraft } from '../components/CardComposer'
import { Markdown } from '../components/Markdown'
import {
  DeleteButton,
  SkeletonRows,
  StarToggle,
  TagEditor,
  TimeAgo,
} from '../components/primitives'

/**
 * The reading and annotation surface.
 *
 * Everything you add here (notes, tags, cards) lives beside the captured text
 * rather than replacing it, so a re-capture of the same thread never overwrites
 * your own work.
 */
export function Reader({ conversation }: { conversation: Conversation }) {
  const [showMeta, setShowMeta] = useState(false)
  const { data: messages, loading } = useLive(
    () => listMessages(conversation.id),
    [] as Message[],
    [conversation.id],
  )

  // Card generation is opt-in and off by default, so the button only exists
  // once there is a key and a granted host permission behind it.
  const [settings, setSettings] = useState<Settings | null>(null)
  const [generating, setGenerating] = useState(false)
  const [generateStatus, setGenerateStatus] = useState<string | null>(null)

  useEffect(() => {
    void Promise.all([loadSettings(), hasApiPermission()]).then(([loaded, granted]) => {
      setSettings(loaded.apiKey.trim() && granted ? loaded : null)
    })
  }, [])

  const generate = () => {
    if (!settings || generating) return
    setGenerating(true)
    setGenerateStatus('Reading the thread…')

    void (async () => {
      try {
        // Dynamic: this is the only import that pulls in network code, and it
        // stays out of the bundle until someone actually asks for it.
        const { generateCards } = await import('@/lib/generate')
        const result = await generateCards(settings, { title: conversation.title, messages })

        for (const card of result.cards) {
          await createCard({
            kind: card.kind,
            front: card.front,
            back: card.back,
            originType: 'message',
            originId: conversation.id,
            tags: [...new Set([...conversation.tags, ...card.tags])],
          })
        }

        const drafted = `Drafted ${result.cards.length} ${result.cards.length === 1 ? 'card' : 'cards'} with ${result.model}.`
        setGenerateStatus(
          result.truncated
            ? `${drafted} The thread was long, so only the later turns were sent.`
            : drafted,
        )
      } catch (err: unknown) {
        setGenerateStatus(err instanceof Error ? err.message : 'Card generation failed.')
      } finally {
        setGenerating(false)
        setTimeout(() => setGenerateStatus(null), 8000)
      }
    })()
  }

  const exportMarkdown = () => {
    download(
      `${slugify(conversation.title)}.md`,
      conversationToMarkdown(conversation, messages),
      'text/markdown',
    )
  }

  return (
    <article className="mx-auto flex max-w-[74ch] flex-col gap-5 px-7 py-6">
      <header className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <input
            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[19px] font-semibold leading-snug tracking-[-0.015em] text-ink outline-none"
            defaultValue={conversation.title}
            key={conversation.id}
            aria-label="Thread title"
            onBlur={(e) => {
              const next = e.target.value.trim()
              if (next && next !== conversation.title) void renameConversation(conversation.id, next)
            }}
          />
          <StarToggle
            starred={conversation.starred}
            label="Star thread"
            onToggle={() => void setStarred('conversation', conversation.id, !conversation.starred)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-faint">
          <span className="font-semibold uppercase tracking-[0.07em]">
            {SOURCE_LABEL[conversation.source]}
          </span>
          <span>{conversation.messageCount} turns</span>
          <TimeAgo ts={conversation.updatedAt} />

          <div className="ml-auto flex flex-wrap gap-1.5">
            <button
              type="button"
              className="btn btn-ghost"
              data-active={showMeta}
              onClick={() => setShowMeta((v) => !v)}
            >
              <NotePencil size={14} />
              Notes and tags
            </button>
            {conversation.url && (
              <a className="btn btn-ghost" href={conversation.url} target="_blank" rel="noreferrer">
                <ArrowSquareOut size={14} />
                Original
              </a>
            )}
            {settings && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={generating || !messages.length}
                title="Send this thread to your own API key and draft cards from it"
                onClick={generate}
              >
                <Sparkle size={14} />
                {generating ? 'Drafting…' : 'Draft cards'}
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={exportMarkdown}>
              <DownloadSimple size={14} />
              Markdown
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void setArchived(conversation.id, !conversation.archived)}
            >
              <Archive size={14} />
              {conversation.archived ? 'Unarchive' : 'Archive'}
            </button>
            <DeleteButton
              label="Delete thread"
              onDelete={() => void deleteConversation(conversation.id)}
            />
          </div>
        </div>

        {generateStatus && (
          <p className="rounded-card border border-line bg-surface px-3 py-2 text-[12.5px] text-muted">
            {generateStatus}
          </p>
        )}

        {showMeta && (
          <div className="panel flex flex-col gap-3 p-3">
            <TagEditor
              tags={conversation.tags}
              onChange={(tags) => void setTags('conversation', conversation.id, tags)}
              placeholder="Tag this thread"
            />
            <NoteField
              value={conversation.note}
              placeholder="What did you take away from this thread?"
              onSave={(note) => void setNote('conversation', conversation.id, note)}
            />
          </div>
        )}
      </header>

      {loading ? (
        <SkeletonRows count={3} />
      ) : (
        <div className="flex flex-col gap-6">
          {toExchanges(messages).map((exchange, i) => (
            <ExchangeBlock
              key={exchange.id}
              exchange={exchange}
              index={i}
              conversation={conversation}
            />
          ))}
        </div>
      )}
    </article>
  )
}

/**
 * One question and the reply it got, with the actions that belong to the pair.
 *
 * The thread is still captured and stored whole, but a pair is the unit you
 * actually work with: copying, exporting, or turning an answer into a card
 * should carry the question that prompted it and nothing else from the thread.
 */
function ExchangeBlock({
  exchange,
  index,
  conversation,
}: {
  exchange: Exchange
  index: number
  conversation: Conversation
}) {
  const [copied, setCopied] = useState(false)
  const [draft, setDraft] = useState<CardDraft | null>(null)

  const question = exchange.question
  const answer = exchange.answers[0] ?? null
  const body = (m: Message) => m.md || m.text

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-1">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
          Q&amp;A {index + 1}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            className="btn btn-ghost"
            title="Copy this question and its answer as Markdown"
            onClick={() => {
              void navigator.clipboard
                .writeText(exchangeToMarkdown(conversation, exchange))
                .then(() => {
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1400)
                })
            }}
          >
            <Copy size={13} />
            {copied ? 'Copied' : 'Copy Q&A'}
          </button>
          {question && answer && (
            <button
              type="button"
              className="btn btn-ghost"
              title="One card: this question on the front, this answer on the back"
              onClick={() =>
                setDraft({
                  kind: 'qa',
                  front: body(question),
                  back: body(answer),
                  originType: 'message',
                  originId: answer.id,
                  tags: conversation.tags,
                })
              }
            >
              <CardsThree size={13} />
              Card from Q&amp;A
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            title="Save just this exchange as a Markdown file"
            onClick={() =>
              download(
                `${slugify(question ? question.text : conversation.title)}.md`,
                exchangeToMarkdown(conversation, exchange),
                'text/markdown',
              )
            }
          >
            <DownloadSimple size={13} />
            Markdown
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {exchange.messages.map((message) => (
          <Turn
            key={message.id}
            message={message}
            conversationTags={conversation.tags}
            // The question is what tells the blank suggester which terms this
            // exchange is about.
            context={question && question.id !== message.id ? question.text : ''}
          />
        ))}
      </div>

      {draft && (
        <div className="panel p-3">
          <CardComposer draft={draft} onClose={() => setDraft(null)} />
        </div>
      )}
    </section>
  )
}

function Turn({
  message,
  conversationTags,
  context,
}: {
  message: Message
  conversationTags: string[]
  context: string
}) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<CardDraft | null>(null)
  const [showMeta, setShowMeta] = useState(false)
  const [copied, setCopied] = useState(false)
  const [suggestions, setSuggestions] = useState<Candidate[] | null>(null)

  const mine = message.role === 'user'

  /** Selection inside this turn only; anything else is someone else's text. */
  const selectionWithin = (): string => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || !bodyRef.current) return ''
    if (!bodyRef.current.contains(selection.anchorNode)) return ''
    return selection.toString().trim()
  }

  const copy = () => {
    // The Markdown, not the flat text: pasting a formula back as `$\sigma_1$`
    // is the difference between a note you can read later and one you cannot.
    void navigator.clipboard.writeText(message.md || message.text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    })
  }

  return (
    <section
      className="rounded-panel border border-line bg-surface"
      style={mine ? { borderLeft: '2px solid var(--color-accent)' } : undefined}
    >
      <div className="flex items-center gap-2 px-4 pt-3">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
          {mine ? 'Me' : SOURCE_LABEL[message.source]}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <StarToggle
            starred={message.starred}
            label="Star turn"
            onToggle={() => void setStarred('message', message.id, !message.starred)}
          />
        </div>
      </div>

      <div ref={bodyRef} className="px-4 py-2.5 text-ink">
        <Markdown source={message.md || message.text} />
      </div>

      <div className="flex flex-wrap items-center gap-1 border-t border-line px-3 py-1.5">
        <button type="button" className="btn btn-ghost" onClick={copy}>
          <Copy size={13} />
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() =>
            setDraft({
              kind: 'qa',
              front: mine ? message.md || message.text : '',
              back: mine ? '' : message.md || message.text,
              originType: 'message',
              originId: message.id,
              tags: [...new Set([...conversationTags, ...message.tags])],
            })
          }
        >
          <CardsThree size={13} />
          Make card
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          title="Select words in this turn first, then hide them"
          onClick={() => {
            const selected = selectionWithin()
            if (!selected) return
            setDraft({
              kind: 'cloze',
              front: makeCloze(message.text, selected),
              back: selected,
              originType: 'message',
              originId: message.id,
              tags: [...new Set([...conversationTags, ...message.tags])],
            })
          }}
        >
          <Selection size={13} />
          Blank out selection
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          data-active={Boolean(suggestions)}
          title="Pick out terms worth hiding, without a model"
          onClick={() =>
            setSuggestions(
              suggestions ? null : clozeCandidates(message.text, { context, limit: 10 }),
            )
          }
        >
          <Sparkle size={13} />
          Suggest blanks
        </button>
        <button
          type="button"
          className="btn btn-ghost ml-auto"
          onClick={() => setShowMeta((v) => !v)}
        >
          <NotePencil size={13} />
          {message.note || message.tags.length ? 'Note added' : 'Note'}
        </button>
      </div>

      {suggestions && (
        <div className="flex flex-col gap-2 border-t border-line px-3 py-2.5">
          {suggestions.length ? (
            <>
              <span className="text-[11px] text-faint">
                Pick one to hide it. Found by matching shapes and repetition, not by a model.
              </span>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((candidate) => (
                  <button
                    key={`${candidate.start}-${candidate.text}`}
                    type="button"
                    className="pill"
                    onClick={() => {
                      setDraft({
                        kind: 'cloze',
                        front: makeCloze(message.text, candidate.text),
                        back: candidate.text,
                        originType: 'message',
                        originId: message.id,
                        tags: [...new Set([...conversationTags, ...message.tags])],
                      })
                      setSuggestions(null)
                    }}
                  >
                    {candidate.text}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <span className="text-[11px] text-faint">
              Nothing here has the shape of a fact worth hiding. Select the words yourself instead.
            </span>
          )}
        </div>
      )}

      {showMeta && (
        <div className="flex flex-col gap-3 border-t border-line p-3">
          <TagEditor
            tags={message.tags}
            onChange={(tags) => void setTags('message', message.id, tags)}
            placeholder="Tag this turn"
          />
          <NoteField
            value={message.note}
            placeholder="Your own words about this turn."
            onSave={(note) => void setNote('message', message.id, note)}
          />
        </div>
      )}

      {draft && (
        <div className="border-t border-line p-3">
          <CardComposer draft={draft} onClose={() => setDraft(null)} />
        </div>
      )}
    </section>
  )
}

/** Autosaving textarea: notes should never need a save button. */
export function NoteField({
  value,
  placeholder,
  onSave,
  rows = 3,
}: {
  value: string
  placeholder: string
  onSave: (value: string) => void
  rows?: number
}) {
  const [draft, setDraft] = useState(value)
  const saved = useRef(value)

  useEffect(() => {
    setDraft(value)
    saved.current = value
  }, [value])

  useEffect(() => {
    if (draft === saved.current) return
    const timer = setTimeout(() => {
      saved.current = draft
      onSave(draft)
    }, 600)
    return () => clearTimeout(timer)
  }, [draft, onSave])

  return (
    <textarea
      className="field resize-y"
      rows={rows}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
    />
  )
}
