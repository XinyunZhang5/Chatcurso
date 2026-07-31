import { useState, type ReactNode } from 'react'
import { Star, Trash, X } from '@phosphor-icons/react'
import { SOURCE_LABEL, type SourceId } from '@/lib/types'

/** Shared building blocks. One icon family (Phosphor) at one weight throughout. */

export function SourceBadge({ source }: { source: SourceId }) {
  return (
    <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
      {SOURCE_LABEL[source]}
    </span>
  )
}

export function StarToggle({
  starred,
  onToggle,
  label = 'Star',
}: {
  starred: 0 | 1
  onToggle: () => void
  label?: string
}) {
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon"
      aria-pressed={starred === 1}
      aria-label={starred ? `Remove ${label.toLowerCase()}` : label}
      title={starred ? 'Starred' : label}
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
    >
      <Star
        size={15}
        weight={starred ? 'fill' : 'regular'}
        className={starred ? 'text-accent' : ''}
      />
    </button>
  )
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function relativeTime(ts: number, now = Date.now()): string {
  const delta = now - ts
  if (delta < MINUTE) return 'just now'
  if (delta < HOUR) return `${Math.floor(delta / MINUTE)} min ago`
  if (delta < DAY) return `${Math.floor(delta / HOUR)} h ago`
  if (delta < 2 * DAY) return 'yesterday'
  if (delta < 7 * DAY) return `${Math.floor(delta / DAY)} days ago`
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function TimeAgo({ ts }: { ts: number }) {
  return (
    <time className="text-[11px] text-faint" dateTime={new Date(ts).toISOString()}>
      {relativeTime(ts)}
    </time>
  )
}

/** Wraps every occurrence of `query` in the text so hits are visible at a glance. */
export function Highlighted({ text, query }: { text: string; query: string }) {
  const needle = query.trim()
  if (!needle) return <>{text}</>

  const parts: ReactNode[] = []
  const lower = text.toLowerCase()
  const lowerNeedle = needle.toLowerCase()
  let cursor = 0

  for (;;) {
    const at = lower.indexOf(lowerNeedle, cursor)
    if (at < 0) break
    if (at > cursor) parts.push(text.slice(cursor, at))
    parts.push(
      <mark key={at} className="rounded-[3px] bg-accent-soft px-0.5 text-accent">
        {text.slice(at, at + needle.length)}
      </mark>,
    )
    cursor = at + needle.length
  }
  parts.push(text.slice(cursor))

  return <>{parts}</>
}

export function TagList({
  tags,
  onRemove,
  onClick,
}: {
  tags: string[]
  onRemove?: (tag: string) => void
  onClick?: (tag: string) => void
}) {
  if (!tags.length) return null
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <span key={tag} className="chip">
          {onClick ? (
            <button type="button" className="cursor-pointer" onClick={() => onClick(tag)}>
              {tag}
            </button>
          ) : (
            tag
          )}
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              className="cursor-pointer opacity-60 hover:opacity-100"
              onClick={() => onRemove(tag)}
            >
              <X size={10} weight="bold" />
            </button>
          )}
        </span>
      ))}
    </div>
  )
}

export function TagEditor({
  tags,
  onChange,
  placeholder = 'Add a tag',
}: {
  tags: string[]
  onChange: (tags: string[]) => void
  placeholder?: string
}) {
  const [draft, setDraft] = useState('')

  const commit = () => {
    const tag = draft.trim()
    if (!tag) return
    if (!tags.includes(tag)) onChange([...tags, tag])
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-2">
      <TagList tags={tags} onRemove={(tag) => onChange(tags.filter((t) => t !== tag))} />
      <input
        className="field"
        value={draft}
        placeholder={placeholder}
        aria-label="Add a tag"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          }
          if (e.key === 'Backspace' && !draft && tags.length) onChange(tags.slice(0, -1))
        }}
      />
    </div>
  )
}

/**
 * Delete needs a second click to confirm. A modal for a one-row delete is
 * heavier than the action deserves, and an undo-less silent delete is worse.
 */
export function DeleteButton({ onDelete, label }: { onDelete: () => void; label: string }) {
  const [armed, setArmed] = useState(false)

  if (!armed) {
    return (
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        aria-label={label}
        title={label}
        onClick={(e) => {
          e.stopPropagation()
          setArmed(true)
          setTimeout(() => setArmed(false), 4000)
        }}
      >
        <Trash size={15} />
      </button>
    )
  }

  return (
    <button
      type="button"
      className="btn"
      style={{ borderColor: 'var(--color-danger)', color: 'var(--color-danger)' }}
      onClick={(e) => {
        e.stopPropagation()
        onDelete()
      }}
    >
      Confirm
    </button>
  )
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div className="text-faint">{icon}</div>
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="max-w-[42ch] text-[12.5px] leading-relaxed text-muted">{body}</p>
      {action}
    </div>
  )
}

/** Skeletons mirror the real row shape so nothing shifts when data lands. */
export function SkeletonRows({ count = 5 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-2 p-3" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="panel flex flex-col gap-2 p-3">
          <div className="h-3 w-2/3 animate-pulse rounded bg-raised" />
          <div className="h-2.5 w-full animate-pulse rounded bg-raised opacity-70" />
        </div>
      ))}
    </div>
  )
}
