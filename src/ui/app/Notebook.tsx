import { useEffect, useState } from 'react'
import {
  BookmarkSimple,
  Books,
  CardsThree,
  MagnifyingGlass,
  Moon,
  Scissors,
  SlidersHorizontal,
  Sun,
  Tag,
  X,
} from '@phosphor-icons/react'
import { getStats, type Stats } from '@/lib/store'
import type { NotebookView } from '@/lib/protocol'
import { useDebounced, useLive, useTheme } from '../hooks'
import { LibraryView } from './LibraryView'
import { ClipsView } from './ClipsView'
import { ReviewView } from './ReviewView'
import { TagsView } from './TagsView'
import { SearchView } from './SearchView'
import { SettingsView } from './SettingsView'
import { DataPanel } from './DataPanel'

const VIEWS: { id: NotebookView; label: string; icon: typeof Books }[] = [
  { id: 'library', label: 'Library', icon: Books },
  { id: 'clips', label: 'Clippings', icon: Scissors },
  { id: 'review', label: 'Review', icon: CardsThree },
  { id: 'tags', label: 'Tags', icon: Tag },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
]

function readHash(): NotebookView {
  const raw = location.hash.replace('#', '')
  return VIEWS.some((v) => v.id === raw) ? (raw as NotebookView) : 'library'
}

/**
 * The full-page notebook.
 *
 * The side panel is for capture and quick recall next to a live chat; this is
 * the surface for actually working with what you saved. It keeps the same three
 * panes throughout so the reader never moves out from under you.
 */
export function Notebook() {
  const [theme, toggleTheme] = useTheme()
  const [view, setView] = useState<NotebookView>(readHash)
  const [query, setQuery] = useState('')
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const debouncedQuery = useDebounced(query)

  useEffect(() => {
    const onHashChange = () => setView(readHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const go = (next: NotebookView) => {
    history.replaceState(null, '', `#${next}`)
    setView(next)
  }

  const { data: stats } = useLive(
    getStats,
    { conversations: 0, messages: 0, clips: 0, cards: 0, dueCards: 0, starred: 0 } as Stats,
    [],
  )

  const searching = debouncedQuery.trim().length > 0

  return (
    <div className="flex h-full bg-bg">
      <nav className="flex w-[212px] flex-none flex-col gap-1 border-r border-line bg-surface p-3">
        <div className="mb-3 flex items-center gap-2 px-1">
          <BookmarkSimple size={17} weight="fill" className="text-accent" />
          <span className="text-[14px] font-semibold tracking-[-0.01em]">Chatcurso</span>
        </div>

        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setQuery('')
              if (id !== 'tags') setTagFilter(null)
              go(id)
            }}
            className="flex items-center gap-2.5 rounded-card px-2.5 py-2 text-left text-[13px] font-medium transition-colors"
            style={
              view === id && !searching
                ? { background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }
                : { color: 'var(--color-muted)' }
            }
          >
            <Icon size={16} weight={view === id && !searching ? 'fill' : 'regular'} />
            {label}
            {id === 'review' && stats.dueCards > 0 && (
              <span className="chip ml-auto">{stats.dueCards}</span>
            )}
          </button>
        ))}

        <div className="mt-auto flex flex-col gap-3 pt-4">
          {tagFilter && (
            <button type="button" className="pill self-start" onClick={() => setTagFilter(null)}>
              <Tag size={12} />
              {tagFilter}
              <X size={11} weight="bold" />
            </button>
          )}

          <dl className="flex flex-col gap-1 px-1 text-[11.5px] text-faint">
            <Stat label="Threads" value={stats.conversations} />
            <Stat label="Turns" value={stats.messages} />
            <Stat label="Clippings" value={stats.clips} />
            <Stat label="Cards" value={stats.cards} />
          </dl>

          <DataPanel />

          <button
            type="button"
            className="btn btn-ghost self-start"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-none items-center gap-3 border-b border-line bg-surface px-4 py-2.5">
          <div className="relative w-full max-w-[420px]">
            <MagnifyingGlass
              size={15}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
            />
            <input
              className="field pl-8 pr-8"
              value={query}
              placeholder="Search every thread, answer, and clipping"
              aria-label="Search the notebook"
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink"
                onClick={() => setQuery('')}
              >
                <X size={14} />
              </button>
            )}
          </div>
          {stats.dueCards > 0 && view !== 'review' && !searching && (
            <button type="button" className="btn ml-auto" onClick={() => go('review')}>
              <CardsThree size={14} />
              {stats.dueCards} due
            </button>
          )}
        </header>

        <div className="min-h-0 flex-1">
          {searching ? (
            <SearchView query={debouncedQuery} />
          ) : view === 'library' ? (
            <LibraryView tagFilter={tagFilter} />
          ) : view === 'clips' ? (
            <ClipsView tagFilter={tagFilter} />
          ) : view === 'review' ? (
            <ReviewView />
          ) : view === 'settings' ? (
            <SettingsView />
          ) : (
            <TagsView
              onPick={(tag) => {
                setTagFilter(tag)
                go('library')
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd className="font-mono text-ink">{value}</dd>
    </div>
  )
}
