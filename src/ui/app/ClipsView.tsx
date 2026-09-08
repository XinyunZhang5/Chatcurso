import { useEffect, useState } from 'react'
import { ArrowSquareOut, CardsThree, DownloadSimple, Scissors, Star } from '@phosphor-icons/react'
import { deleteClip, listClips, setNote, setStarred, setTags } from '@/lib/store'
import { clipsToMarkdown, download } from '@/lib/transfer'
import type { Clip } from '@/lib/types'
import { useLive } from '../hooks'
import { CardComposer, type CardDraft } from '../components/CardComposer'
import {
  DeleteButton,
  EmptyState,
  SkeletonRows,
  StarToggle,
  TagEditor,
  TimeAgo,
} from '../components/primitives'
import { Markdown } from '../components/Markdown'
import { NoteField } from './Reader'

/** Text you highlighted anywhere on the web, saved deliberately. */
export function ClipsView({ tagFilter }: { tagFilter: string | null }) {
  const [starredOnly, setStarredOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { data: clips, loading } = useLive(
    () => listClips({ starredOnly, ...(tagFilter ? { tag: tagFilter } : {}) }),
    [] as Clip[],
    [starredOnly, tagFilter],
  )

  useEffect(() => {
    if (!clips.length) {
      setSelectedId(null)
      return
    }
    if (!selectedId || !clips.some((c) => c.id === selectedId)) setSelectedId(clips[0].id)
  }, [clips, selectedId])

  const selected = clips.find((c) => c.id === selectedId) ?? null

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-[336px] flex-none flex-col border-r border-line">
        <div className="flex flex-none items-center gap-1.5 border-b border-line px-3 py-2">
          <button
            type="button"
            className="pill"
            data-active={starredOnly}
            onClick={() => setStarredOnly((v) => !v)}
          >
            <Star size={12} weight={starredOnly ? 'fill' : 'regular'} />
            Starred
          </button>
          {clips.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost ml-auto"
              onClick={() => download('clippings.md', clipsToMarkdown(clips), 'text/markdown')}
            >
              <DownloadSimple size={13} />
              Export
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <SkeletonRows count={5} />
          ) : clips.length ? (
            <ul className="flex flex-col divide-y divide-line">
              {clips.map((clip) => (
                <li key={clip.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(clip.id)}
                    className="w-full px-3 py-2.5 text-left transition-colors hover:bg-raised"
                    style={
                      clip.id === selectedId
                        ? { background: 'var(--color-accent-soft)' }
                        : undefined
                    }
                  >
                    <p className="line-clamp-2 text-[12.5px] leading-snug text-ink">{clip.text}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="truncate text-[11px] text-faint">
                        {clip.pageTitle || hostOf(clip.url)}
                      </span>
                      <TimeAgo ts={clip.createdAt} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<Scissors size={28} />}
              title={tagFilter ? `Nothing tagged ${tagFilter}` : 'No clippings yet'}
              body="Select text on any page, then use the right-click menu or press Alt+Shift+C. On AI sites a Clip button appears next to the selection."
            />
          )}
        </div>
      </aside>

      <section className="min-w-0 flex-1 overflow-y-auto">
        {selected ? (
          <ClipDetail clip={selected} />
        ) : (
          <EmptyState
            icon={<Scissors size={30} />}
            title="Nothing selected"
            body="Pick a clipping to annotate it or turn it into a review card."
          />
        )}
      </section>
    </div>
  )
}

function ClipDetail({ clip }: { clip: Clip }) {
  const [draft, setDraft] = useState<CardDraft | null>(null)

  return (
    <div className="mx-auto flex max-w-[74ch] flex-col gap-4 px-7 py-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 text-[17px] font-semibold leading-snug tracking-[-0.015em]">
            {clip.pageTitle || hostOf(clip.url)}
          </h2>
          <StarToggle
            starred={clip.starred}
            label="Star clipping"
            onToggle={() => void setStarred('clip', clip.id, !clip.starred)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-faint">
          <TimeAgo ts={clip.createdAt} />
          <div className="ml-auto flex gap-1.5">
            {clip.url && (
              <a className="btn btn-ghost" href={clip.url} target="_blank" rel="noreferrer">
                <ArrowSquareOut size={14} />
                Source
              </a>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                setDraft({
                  kind: 'cloze',
                  front: clip.text,
                  back: '',
                  originType: 'clip',
                  originId: clip.id,
                  tags: clip.tags,
                })
              }
            >
              <CardsThree size={14} />
              Make card
            </button>
            <DeleteButton label="Delete clipping" onDelete={() => void deleteClip(clip.id)} />
          </div>
        </div>
      </header>

      {clip.excerpt && (
        <div className="flex flex-col gap-1">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
            What you highlighted
          </span>
          <blockquote
            className="rounded-panel bg-surface px-4 py-3 text-ink"
            style={{ borderLeft: '2px solid var(--color-accent)' }}
          >
            <Markdown source={clip.excerpt} />
          </blockquote>
        </div>
      )}

      <div
        className="rounded-panel bg-surface px-4 py-3 text-ink"
        style={clip.excerpt ? undefined : { borderLeft: '2px solid var(--color-accent)' }}
      >
        <Markdown source={clip.md || clip.text} />
      </div>

      <div className="panel flex flex-col gap-3 p-3">
        <TagEditor
          tags={clip.tags}
          onChange={(tags) => void setTags('clip', clip.id, tags)}
          placeholder="Tag this clipping"
        />
        <NoteField
          value={clip.note}
          placeholder="Why did you keep this?"
          onSave={(note) => void setNote('clip', clip.id, note)}
        />
      </div>

      {draft && <CardComposer draft={draft} onClose={() => setDraft(null)} />}
    </div>
  )
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url || 'Unknown page'
  }
}
