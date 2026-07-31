import { ArrowSquareOut, CrosshairSimple } from '@phosphor-icons/react'
import { db } from '@/lib/db'
import { setStarred } from '@/lib/store'
import type { Hit } from '@/lib/types'
import { jumpToMessage } from '../jump'
import { Highlighted, SourceBadge, StarToggle, TimeAgo } from '../components/primitives'

/** Flat results: messages and clips together, ranked by relevance. */
export function HitList({ hits, query }: { hits: Hit[]; query: string }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {hits.map((hit) => (
        <li key={`${hit.kind}:${hit.id}`} className="px-3 py-2.5 transition-colors hover:bg-raised">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium text-ink">
                <Highlighted text={hit.title} query={query} />
              </p>
              <p className="mt-1 line-clamp-3 text-[12px] leading-snug text-muted">
                <Highlighted text={hit.snippet} query={query} />
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <SourceBadge source={hit.source} />
                <TimeAgo ts={hit.createdAt} />
                <button
                  type="button"
                  className="btn btn-ghost ml-auto"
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
          </div>
        </li>
      ))}
    </ul>
  )
}

async function reveal(hit: Hit): Promise<void> {
  if (hit.kind === 'clip') {
    const clip = await db.clips.get(hit.id)
    if (clip?.url) await chrome.tabs.create({ url: clip.url })
    return
  }

  const message = await db.messages.get(hit.id)
  if (!message) return
  const conversation = await db.conversations.get(message.conversationId)
  await jumpToMessage(message, conversation)
}
