import { useMemo, useState } from 'react'
import {
  BookmarkSimple,
  Books,
  Cards,
  MagnifyingGlass,
  Moon,
  Sun,
  X,
} from '@phosphor-icons/react'
import { listConversations } from '@/lib/store'
import { search, type SearchFilters } from '@/lib/search'
import { useDebounced, useLive, useTheme } from '../hooks'
import { openNotebook } from '../jump'
import { EmptyState, SkeletonRows } from '../components/primitives'
import { ConversationList } from './ConversationList'
import { HitList } from './HitList'

type Scope = 'all' | 'starred' | 'prompts' | 'answers' | 'clips'

const SCOPES: { id: Scope; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'starred', label: 'Starred' },
  { id: 'prompts', label: 'My prompts' },
  { id: 'answers', label: 'Answers' },
  { id: 'clips', label: 'Clips' },
]

function filtersFor(scope: Scope): SearchFilters {
  switch (scope) {
    case 'starred':
      return { starredOnly: true }
    case 'prompts':
      return { kinds: ['message'], roles: ['user'] }
    case 'answers':
      return { kinds: ['message'], roles: ['assistant'] }
    case 'clips':
      return { kinds: ['clip'] }
    default:
      return {}
  }
}

export function SidePanel() {
  const [theme, toggleTheme] = useTheme()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const debouncedQuery = useDebounced(query)

  // The thread list is the resting state; searching or narrowing the scope
  // switches to a flat result list, because grouping hides matches.
  const browsing = !debouncedQuery.trim() && scope === 'all'

  const filters = useMemo(() => filtersFor(scope), [scope])

  const conversations = useLive(() => listConversations(), [], [browsing])
  const hits = useLive(
    () => (browsing ? Promise.resolve([]) : search(debouncedQuery, filters, 120)),
    [],
    [browsing, debouncedQuery, scope],
  )

  const loading = browsing ? conversations.loading : hits.loading

  return (
    <div className="flex h-full flex-col bg-bg">
      <header className="flex flex-col gap-2.5 border-b border-line bg-surface px-3 pb-2.5 pt-3">
        <div className="flex items-center gap-2">
          <BookmarkSimple size={16} weight="fill" className="text-accent" />
          <h1 className="mr-auto text-[13px] font-semibold tracking-[-0.01em]">Chatcurso</h1>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title="Theme"
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            type="button"
            className="btn"
            title="Open the full notebook"
            onClick={() => void openNotebook('library')}
          >
            <Books size={14} />
            Notebook
          </button>
        </div>

        <div className="relative">
          <MagnifyingGlass
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            className="field pl-8 pr-8"
            value={query}
            placeholder="Search everything you have saved"
            aria-label="Search"
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink"
              onClick={() => setQuery('')}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SCOPES.map((s) => (
            <button
              key={s.id}
              type="button"
              className="pill"
              data-active={scope === s.id}
              onClick={() => setScope(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        {loading ? (
          <SkeletonRows count={4} />
        ) : browsing ? (
          conversations.data.length ? (
            <ConversationList conversations={conversations.data} />
          ) : (
            <EmptyState
              icon={<Cards size={30} />}
              title="Nothing captured yet"
              body="Open ChatGPT, Claude, or Gemini and ask something. Chatcurso saves the thread here as you go, and everything stays on this machine."
            />
          )
        ) : hits.data.length ? (
          <HitList hits={hits.data} query={debouncedQuery} />
        ) : (
          <EmptyState
            icon={<MagnifyingGlass size={30} />}
            title="No matches"
            body={
              debouncedQuery.trim()
                ? `Nothing saved contains "${debouncedQuery.trim()}". Try a shorter phrase.`
                : 'Nothing here yet under this filter.'
            }
          />
        )}
      </main>
    </div>
  )
}
