import { ArrowSquareOut, CrosshairSimple, MagnifyingGlass } from '@phosphor-icons/react'
import { db } from '@/lib/db'
import { search } from '@/lib/search'
import { setStarred } from '@/lib/store'
import type { Hit } from '@/lib/types'
import { useLive } from '../hooks'
import { jumpToMessage } from '../jump'
import {
  EmptyState,
  Highlighted,
  SkeletonRows,
  SourceBadge,
  StarToggle,
  TimeAgo,
} from '../components/primitives'

/** Full-width results across threads, answers, and clippings. */
export function SearchView({ query }: { query: string }) {
  const { data: hits, loading } = useLive(() => search(query, {}, 200), [] as Hit[], [query])

  if (loading) return <SkeletonRows count={6} />

  if (!hits.length) {
    return (
      <EmptyState
        icon={<MagnifyingGlass size={30} />}
        title="No matches"
        body={`Nothing you have saved contains "${query.trim()}". Search runs over the full text of every turn and clipping, so a shorter phrase usually helps.`}
      />
    )
  }

  return (
    <div className="mx-auto max-w-[80ch] px-7 py-5">
      <p className="mb-3 text-[11.5px] text-faint">
        {hits.length} {hits.length === 1 ? 'match' : 'matches'}
      </p>
      <ul className="flex flex-col divide-y divide-line">
        {hits.map((hit) => (
          <li key={`${hit.kind}:${hit.id}`} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-ink">
                <Highlighted text={hit.title} query={query} />
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                <Highlighted text={hit.snippet} query={query} />
              </p>
              <div className="mt-1.5 flex items-center gap-2.5">
                <SourceBadge source={hit.source} />
                <TimeAgo ts={hit.createdAt} />
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void reveal(hit)}
                >
                  {hit.kind === 'message' ? (
                    <>
                      <CrosshairSimple size={13} />
                      Find on page
                    </>
                  ) : (
                    <>
                      <ArrowSquareOut size={13} />
                      Open source
                    </>
                  )}
                </button>
              </div>
            </div>
            <StarToggle
              starred={hit.starred}
              onToggle={() => void setStarred(hit.kind, hit.id, !hit.starred)}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

async function reveal(hit: Hit): Promise<void> {
  if (hit.kind === 'clip') {
    const clip = await db.clips.get(hit.id)
    if (clip?.url) window.open(clip.url, '_blank', 'noreferrer')
    return
  }
  const message = await db.messages.get(hit.id)
  if (!message) return
  const conversation = await db.conversations.get(message.conversationId)
  await jumpToMessage(message, conversation)
}
