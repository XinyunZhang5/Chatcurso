import { useEffect, useState } from 'react'
import { Archive, Books, Star } from '@phosphor-icons/react'
import { listConversations } from '@/lib/store'
import type { Conversation } from '@/lib/types'
import { useLive } from '../hooks'
import { EmptyState, SkeletonRows, SourceBadge, TimeAgo } from '../components/primitives'
import { Reader } from './Reader'

/** Threads on the left, the selected thread on the right. */
export function LibraryView({ tagFilter }: { tagFilter: string | null }) {
  const [starredOnly, setStarredOnly] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { data: conversations, loading } = useLive(
    () =>
      listConversations({
        starredOnly,
        includeArchived: showArchived,
        ...(tagFilter ? { tag: tagFilter } : {}),
      }),
    [] as Conversation[],
    [starredOnly, showArchived, tagFilter],
  )

  // Keep a valid selection when filters change the list under it.
  useEffect(() => {
    if (!conversations.length) {
      setSelectedId(null)
      return
    }
    if (!selectedId || !conversations.some((c) => c.id === selectedId)) {
      setSelectedId(conversations[0].id)
    }
  }, [conversations, selectedId])

  const selected = conversations.find((c) => c.id === selectedId) ?? null

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-[336px] flex-none flex-col border-r border-line">
        <div className="flex flex-none gap-1.5 border-b border-line px-3 py-2">
          <button
            type="button"
            className="pill"
            data-active={starredOnly}
            onClick={() => setStarredOnly((v) => !v)}
          >
            <Star size={12} weight={starredOnly ? 'fill' : 'regular'} />
            Starred
          </button>
          <button
            type="button"
            className="pill"
            data-active={showArchived}
            onClick={() => setShowArchived((v) => !v)}
          >
            <Archive size={12} />
            Archived
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <SkeletonRows count={6} />
          ) : conversations.length ? (
            <ul className="flex flex-col divide-y divide-line">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(conversation.id)}
                    className="w-full px-3 py-2.5 text-left transition-colors hover:bg-raised"
                    style={
                      conversation.id === selectedId
                        ? { background: 'var(--color-accent-soft)' }
                        : undefined
                    }
                  >
                    <div className="flex items-start gap-2">
                      <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                        {conversation.title}
                      </p>
                      {conversation.starred === 1 && (
                        <Star size={12} weight="fill" className="mt-1 flex-none text-accent" />
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <SourceBadge source={conversation.source} />
                      <span className="text-[11px] text-faint">
                        {conversation.messageCount} turns
                      </span>
                      <TimeAgo ts={conversation.updatedAt} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<Books size={28} />}
              title={tagFilter ? `Nothing tagged ${tagFilter}` : 'No threads yet'}
              body={
                tagFilter
                  ? 'Tags you add in the reader show up here.'
                  : 'Chat on ChatGPT, Claude, or Gemini with the extension installed and threads land here on their own.'
              }
            />
          )}
        </div>
      </aside>

      <section className="min-w-0 flex-1 overflow-y-auto">
        {selected ? (
          <Reader conversation={selected} />
        ) : (
          <EmptyState
            icon={<Books size={30} />}
            title="Pick a thread"
            body="Choose a conversation on the left to read it, annotate it, and pull cards out of it."
          />
        )}
      </section>
    </div>
  )
}
