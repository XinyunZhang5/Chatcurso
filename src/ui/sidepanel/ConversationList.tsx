import { useState } from 'react'
import { CaretRight, CardsThree, CrosshairSimple } from '@phosphor-icons/react'
import { listMessages, setStarred } from '@/lib/store'
import type { Conversation, Message } from '@/lib/types'
import { useLive } from '../hooks'
import { jumpToMessage } from '../jump'
import { CardComposer, type CardDraft } from '../components/CardComposer'
import { SkeletonRows, SourceBadge, StarToggle, TimeAgo } from '../components/primitives'
import { Markdown } from '../components/Markdown'

/**
 * Threads, newest first, each expanding into its turns.
 *
 * The v0.1 panel showed one flat list of every prompt ever sent, which stopped
 * being readable at a few dozen entries because there was no way to tell which
 * conversation a prompt came from.
 */
export function ConversationList({ conversations }: { conversations: Conversation[] }) {
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <ul className="flex flex-col divide-y divide-line">
      {conversations.map((conversation) => {
        const open = openId === conversation.id
        return (
          <li key={conversation.id}>
            <div
              className="flex w-full items-start gap-2 px-3 py-2.5 text-left transition-colors hover:bg-raised"
              onClick={() => setOpenId(open ? null : conversation.id)}
            >
              <button
                type="button"
                className="mt-0.5 text-faint"
                aria-expanded={open}
                aria-label={open ? 'Collapse thread' : 'Expand thread'}
              >
                <CaretRight
                  size={13}
                  weight="bold"
                  className="transition-transform"
                  style={{ transform: open ? 'rotate(90deg)' : 'none' }}
                />
              </button>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink">{conversation.title}</p>
                <div className="mt-0.5 flex items-center gap-2">
                  <SourceBadge source={conversation.source} />
                  <span className="text-[11px] text-faint">
                    {conversation.messageCount} turns
                  </span>
                  <TimeAgo ts={conversation.updatedAt} />
                </div>
              </div>

              <StarToggle
                starred={conversation.starred}
                label="Star thread"
                onToggle={() =>
                  void setStarred('conversation', conversation.id, !conversation.starred)
                }
              />
            </div>

            {open && <Turns conversation={conversation} />}
          </li>
        )
      })}
    </ul>
  )
}

function Turns({ conversation }: { conversation: Conversation }) {
  const { data: messages, loading } = useLive(
    () => listMessages(conversation.id),
    [] as Message[],
    [conversation.id],
  )

  if (loading) return <SkeletonRows count={2} />
  if (!messages.length) {
    return <p className="px-3 pb-3 text-[12px] text-faint">This thread has no saved turns.</p>
  }

  return (
    <div className="flex flex-col gap-1.5 bg-bg px-3 pb-3 pt-1">
      {messages.map((message) => (
        <TurnRow key={message.id} message={message} conversation={conversation} />
      ))}
    </div>
  )
}

function TurnRow({
  message,
  conversation,
}: {
  message: Message
  conversation: Conversation
}) {
  const [expanded, setExpanded] = useState(false)
  const [draft, setDraft] = useState<CardDraft | null>(null)

  const mine = message.role === 'user'

  return (
    <div
      className="rounded-card border border-line bg-surface"
      style={mine ? { borderLeft: '2px solid var(--color-accent)' } : undefined}
    >
      <div className="flex items-start gap-1 p-2">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() => setExpanded((v) => !v)}
        >
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
            {mine ? 'Me' : 'Reply'}
          </span>
          {expanded ? (
            <div className="mt-0.5 text-[12.5px] text-ink">
              <Markdown source={message.md || message.text} />
            </div>
          ) : (
            <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-ink">
              {message.text}
            </p>
          )}
        </button>

        <div className="flex flex-none flex-col items-center">
          <StarToggle
            starred={message.starred}
            label="Star turn"
            onToggle={() => void setStarred('message', message.id, !message.starred)}
          />
        </div>
      </div>

      {expanded && (
        <div className="flex flex-wrap gap-1.5 border-t border-line px-2 py-1.5">
          <button
            type="button"
            className="btn btn-ghost"
            title="Scroll the page to this turn"
            onClick={() => void jumpToMessage(message, conversation)}
          >
            <CrosshairSimple size={13} />
            Find on page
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
                tags: conversation.tags,
              })
            }
          >
            <CardsThree size={13} />
            Make card
          </button>
        </div>
      )}

      {draft && (
        <div className="border-t border-line p-2">
          <CardComposer draft={draft} compact onClose={() => setDraft(null)} />
        </div>
      )}
    </div>
  )
}
