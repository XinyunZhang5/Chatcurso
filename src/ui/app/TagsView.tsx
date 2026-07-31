import { Tag } from '@phosphor-icons/react'
import { listTags } from '@/lib/store'
import { useLive } from '../hooks'
import { EmptyState, SkeletonRows } from '../components/primitives'

/** Every tag in use, most-used first. Picking one filters the library. */
export function TagsView({ onPick }: { onPick: (tag: string) => void }) {
  const { data: tags, loading } = useLive(listTags, [] as { tag: string; count: number }[], [])

  if (loading) return <SkeletonRows count={6} />

  if (!tags.length) {
    return (
      <EmptyState
        icon={<Tag size={30} />}
        title="No tags yet"
        body="Tag a thread, a turn, or a clipping in the reader and it shows up here as a way back in."
      />
    )
  }

  return (
    <div className="mx-auto flex max-w-[74ch] flex-wrap gap-2 px-7 py-7">
      {tags.map(({ tag, count }) => (
        <button key={tag} type="button" className="pill" onClick={() => onPick(tag)}>
          <Tag size={12} />
          {tag}
          <span className="font-mono text-[11px] text-faint">{count}</span>
        </button>
      ))}
    </div>
  )
}
