import { db } from './db'
import { makeSnippet, makeTitle, queryTokens } from './tokenize'
import type { Clip, Hit, Message, Role, SourceId } from './types'

export interface SearchFilters {
  sources?: SourceId[]
  roles?: Role[]
  kinds?: ('message' | 'clip')[]
  starredOnly?: boolean
  tag?: string
}

const DEFAULT_LIMIT = 200

/**
 * Offline full-text search.
 *
 * The `kw` multiEntry index turns each query token into a primary-key set; the
 * sets are intersected for AND semantics, and only the survivors are fetched in
 * full. That keeps the common case at a handful of index lookups instead of
 * deserializing every stored answer on each keystroke.
 */
export async function search(
  query: string,
  filters: SearchFilters = {},
  limit = DEFAULT_LIMIT,
): Promise<Hit[]> {
  const raw = query.trim()
  if (!raw) return recent(filters, limit)

  const tokens = queryTokens(raw)
  const wantMessages = !filters.kinds || filters.kinds.includes('message')
  const wantClips = !filters.kinds || filters.kinds.includes('clip')

  const [messages, clips] = await Promise.all([
    wantMessages ? candidateMessages(tokens, raw) : Promise.resolve<Message[]>([]),
    wantClips ? candidateClips(tokens, raw) : Promise.resolve<Clip[]>([]),
  ])

  const lowerQuery = raw.toLowerCase()
  const hits: Hit[] = []

  for (const m of messages) {
    if (!passesMessage(m, filters)) continue
    hits.push({
      kind: 'message',
      id: m.id,
      title: makeTitle(m.text),
      snippet: makeSnippet(m.text, raw),
      source: m.source,
      createdAt: m.createdAt,
      starred: m.starred,
      conversationId: m.conversationId,
      score: score(m.text, lowerQuery, tokens, m.starred),
    })
  }

  for (const c of clips) {
    if (!passesClip(c, filters)) continue
    hits.push({
      kind: 'clip',
      id: c.id,
      title: c.pageTitle || makeTitle(c.text),
      snippet: makeSnippet(c.text, raw),
      source: 'web',
      createdAt: c.createdAt,
      starred: c.starred,
      score: score(c.text, lowerQuery, tokens, c.starred),
    })
  }

  hits.sort((a, b) => b.score - a.score || b.createdAt - a.createdAt)
  return hits.slice(0, limit)
}

/**
 * Very short queries produce no index tokens (a lone latin character is not
 * worth indexing), so fall back to a bounded scan rather than returning nothing.
 */
async function candidateMessages(tokens: string[], raw: string): Promise<Message[]> {
  if (!tokens.length) return scanMessages(raw)

  let keys: Set<string> | null = null
  for (const token of tokens) {
    const found = new Set(
      (await db.messages.where('kw').equals(token).primaryKeys()) as string[],
    )
    keys = keys ? intersect(keys, found) : found
    if (!keys.size) return []
  }
  const rows = await db.messages.bulkGet([...(keys ?? [])])
  return rows.filter((r): r is Message => Boolean(r))
}

async function candidateClips(tokens: string[], raw: string): Promise<Clip[]> {
  if (!tokens.length) return scanClips(raw)

  let keys: Set<string> | null = null
  for (const token of tokens) {
    const found = new Set((await db.clips.where('kw').equals(token).primaryKeys()) as string[])
    keys = keys ? intersect(keys, found) : found
    if (!keys.size) return []
  }
  const rows = await db.clips.bulkGet([...(keys ?? [])])
  return rows.filter((r): r is Clip => Boolean(r))
}

async function scanMessages(raw: string): Promise<Message[]> {
  const needle = raw.toLowerCase()
  const out: Message[] = []
  await db.messages.each((m) => {
    if (out.length < 400 && m.text.toLowerCase().includes(needle)) out.push(m)
  })
  return out
}

async function scanClips(raw: string): Promise<Clip[]> {
  const needle = raw.toLowerCase()
  const out: Clip[] = []
  await db.clips.each((c) => {
    if (out.length < 400 && c.text.toLowerCase().includes(needle)) out.push(c)
  })
  return out
}

function intersect(a: Set<string>, b: Set<string>): Set<string> {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  const out = new Set<string>()
  for (const v of small) if (large.has(v)) out.add(v)
  return out
}

/**
 * Relevance, in rough priority order: an exact phrase match beats scattered
 * tokens, your starred items float, and long documents are not rewarded merely
 * for being long.
 */
function score(text: string, lowerQuery: string, tokens: string[], starred: 0 | 1): number {
  const lower = text.toLowerCase()
  let s = 0
  if (lower.includes(lowerQuery)) s += 10
  for (const t of tokens) if (lower.includes(t)) s += 1
  s += Math.min(3, tokens.length ? (s / tokens.length) * 0.5 : 0)
  if (starred) s += 4
  return s
}

function passesMessage(m: Message, f: SearchFilters): boolean {
  if (f.starredOnly && !m.starred) return false
  if (f.sources?.length && !f.sources.includes(m.source)) return false
  if (f.roles?.length && !f.roles.includes(m.role)) return false
  if (f.tag && !m.tags.includes(f.tag)) return false
  return true
}

function passesClip(c: Clip, f: SearchFilters): boolean {
  if (f.starredOnly && !c.starred) return false
  if (f.sources?.length && !f.sources.includes('web')) return false
  if (f.roles?.length) return false // clips have no role
  if (f.tag && !c.tags.includes(f.tag)) return false
  return true
}

/** The empty-query view: newest first, same shape as a result list. */
export async function recent(filters: SearchFilters = {}, limit = DEFAULT_LIMIT): Promise<Hit[]> {
  const wantMessages = !filters.kinds || filters.kinds.includes('message')
  const wantClips = !filters.kinds || filters.kinds.includes('clip')

  const hits: Hit[] = []

  if (wantMessages) {
    const rows = await db.messages.orderBy('createdAt').reverse().limit(limit * 2).toArray()
    for (const m of rows) {
      if (!passesMessage(m, filters)) continue
      hits.push({
        kind: 'message',
        id: m.id,
        title: makeTitle(m.text),
        snippet: makeSnippet(m.text, ''),
        source: m.source,
        createdAt: m.createdAt,
        starred: m.starred,
        conversationId: m.conversationId,
        score: 0,
      })
    }
  }

  if (wantClips) {
    const rows = await db.clips.orderBy('createdAt').reverse().limit(limit).toArray()
    for (const c of rows) {
      if (!passesClip(c, filters)) continue
      hits.push({
        kind: 'clip',
        id: c.id,
        title: c.pageTitle || makeTitle(c.text),
        snippet: makeSnippet(c.text, ''),
        source: 'web',
        createdAt: c.createdAt,
        starred: c.starred,
        score: 0,
      })
    }
  }

  hits.sort((a, b) => b.createdAt - a.createdAt)
  return hits.slice(0, limit)
}
