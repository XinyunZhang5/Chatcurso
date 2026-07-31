import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  ArrowSquareOut,
  CardsThree,
  Copy,
  DownloadSimple,
  NotePencil,
  Selection,
} from '@phosphor-icons/react'
import {
  deleteConversation,
  listMessages,
  renameConversation,
  setArchived,
  setNote,
  setStarred,
  setTags,
} from '@/lib/store'
import { makeCloze } from '@/lib/sm2'
import { conversationToMarkdown, download, slugify } from '@/lib/transfer'
import { SOURCE_LABEL, type Conversation, type Message } from '@/lib/types'
import { useLive } from '../hooks'
import { CardComposer, type CardDraft } from '../components/CardComposer'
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
        <div className="flex flex-col gap-4">
          {messages.map((message) => (
            <Turn key={message.id} message={message} conversationTags={conversation.tags} />
          ))}
        </div>
      )}
    </article>
  )
}

function Turn({
  message,
  conversationTags,
}: {
  message: Message
  conversationTags: string[]
}) {
  const bodyRef = useRef<HTMLParagraphElement>(null)
  const [draft, setDraft] = useState<CardDraft | null>(null)
  const [showMeta, setShowMeta] = useState(false)
  const [copied, setCopied] = useState(false)

  const mine = message.role === 'user'

  /** Selection inside this turn only; anything else is someone else's text. */
  const selectionWithin = (): string => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || !bodyRef.current) return ''
    if (!bodyRef.current.contains(selection.anchorNode)) return ''
    return selection.toString().trim()
  }

  const copy = () => {
    void navigator.clipboard.writeText(message.text).then(() => {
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

      <p ref={bodyRef} className="prose-note px-4 py-2.5 text-ink">
        {message.text}
      </p>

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
              front: mine ? message.text : '',
              back: mine ? '' : message.text,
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
          className="btn btn-ghost ml-auto"
          onClick={() => setShowMeta((v) => !v)}
        >
          <NotePencil size={13} />
          {message.note || message.tags.length ? 'Note added' : 'Note'}
        </button>
      </div>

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
