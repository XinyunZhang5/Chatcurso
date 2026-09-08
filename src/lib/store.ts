import { db, notifyChanged } from './db'
import { markdownToPlain } from './markdown'
import { conversationKey, conversationUrl } from './sources'
import { makeTitle, normalizeMarkdown, normalizeText, tokenize } from './tokenize'
import type { Card, Clip, Conversation, Grade, Message, Role, SourceId } from './types'

/** A turn as scraped by a content-script adapter, before it becomes a Message. */
export interface CapturedTurn {
  role: Role
  text: string
  /** The same turn as Markdown: headings, lists, code fences, `$…$` formulas. */
  md?: string
  externalId: string
  /** Index of the turn within the thread, ascending from 0. */
  seq: number
}

export interface IngestPayload {
  source: SourceId
  externalId: string
  title: string
  url: string
  turns: CapturedTurn[]
}

export interface IngestResult {
  conversationId: string
  inserted: number
  updated: number
}

function uid(): string {
  return crypto.randomUUID()
}

function messageKey(conversationId: string, turn: CapturedTurn): string {
  return turn.externalId
    ? `${conversationId}#${turn.externalId}`
    : `${conversationId}#${turn.role}-${turn.seq}`
}

// ------------------------------------------------------------------ ingest --

/**
 * Writes a scraped thread. Idempotent: re-capturing a conversation you have
 * already saved updates the text in place instead of duplicating it, and never
 * clobbers fields you own — stars, tags, and notes survive a re-scrape.
 */
export async function ingestConversation(payload: IngestPayload): Promise<IngestResult> {
  const { source, externalId, url } = payload
  const conversationId = conversationKey(source, externalId)
  const now = Date.now()

  const turns = payload.turns
    .map((t) => {
      const md = normalizeMarkdown(t.md)
      // The flat copy is derived from the Markdown when there is any, so search
      // and snippets never see a stray fence or a half-written `**`.
      return { ...t, md, text: normalizeText(md ? markdownToPlain(md) : t.text) }
    })
    .filter((t) => t.text.length > 0 || t.md.length > 0)

  if (!turns.length) return { conversationId, inserted: 0, updated: 0 }

  const ids = turns.map((t) => messageKey(conversationId, t))
  const existingRows = await db.messages.bulkGet(ids)
  const existing = new Map<string, Message>()
  existingRows.forEach((row) => row && existing.set(row.id, row))

  let inserted = 0
  let updated = 0

  const records: Message[] = turns.map((turn, i) => {
    const id = ids[i]
    const prev = existing.get(id)
    if (prev) updated++
    else inserted++

    return {
      id,
      conversationId,
      source,
      role: turn.role,
      externalId: turn.externalId,
      text: turn.text,
      md: turn.md,
      seq: turn.seq,
      // Keep the first-seen timestamp: it is the closest thing we have to
      // "when did I actually ask this".
      createdAt: prev?.createdAt ?? now,
      url,
      starred: prev?.starred ?? 0,
      tags: prev?.tags ?? [],
      note: prev?.note ?? '',
      kw: tokenize(turn.text),
    }
  })

  const firstUser = turns.find((t) => t.role === 'user')
  const derivedTitle = payload.title || (firstUser ? makeTitle(firstUser.text) : 'Untitled')

  await db.transaction('rw', db.messages, db.conversations, async () => {
    await db.messages.bulkPut(records)

    const prevConv = await db.conversations.get(conversationId)
    const count = await db.messages.where('conversationId').equals(conversationId).count()

    const conversation: Conversation = {
      id: conversationId,
      source,
      externalId,
      // A thread you renamed keeps your name; otherwise it tracks the site.
      title: prevConv?.titleLocked ? prevConv.title : derivedTitle || prevConv?.title || 'Untitled',
      url: url || prevConv?.url || conversationUrl(source, externalId),
      createdAt: prevConv?.createdAt ?? now,
      updatedAt: now,
      messageCount: count,
      starred: prevConv?.starred ?? 0,
      archived: prevConv?.archived ?? 0,
      titleLocked: prevConv?.titleLocked ?? 0,
      tags: prevConv?.tags ?? [],
      note: prevConv?.note ?? '',
    }
    await db.conversations.put(conversation)
  })

  if (inserted || updated) notifyChanged()
  return { conversationId, inserted, updated }
}

// ------------------------------------------------------------------- clips --

export async function addClip(input: {
  text: string
  md?: string
  excerpt?: string
  pageTitle: string
  url: string
  note?: string
  tags?: string[]
}): Promise<Clip | null> {
  const md = normalizeMarkdown(input.md)
  const text = normalizeText(md ? markdownToPlain(md) : input.text)
  if (!text) return null

  const excerpt = normalizeMarkdown(input.excerpt)

  const clip: Clip = {
    id: uid(),
    text,
    md,
    // Only worth keeping when the clip grew past what was highlighted.
    excerpt: excerpt && excerpt !== md ? excerpt : '',
    pageTitle: input.pageTitle || input.url,
    url: input.url,
    createdAt: Date.now(),
    starred: 0,
    tags: input.tags ?? [],
    note: input.note ?? '',
    kw: tokenize(text),
  }
  await db.clips.add(clip)
  notifyChanged()
  return clip
}

// ------------------------------------------------------------------- edits --

export async function setStarred(
  kind: 'message' | 'clip' | 'conversation',
  id: string,
  starred: boolean,
): Promise<void> {
  const value: 0 | 1 = starred ? 1 : 0
  if (kind === 'message') await db.messages.update(id, { starred: value })
  else if (kind === 'clip') await db.clips.update(id, { starred: value })
  else await db.conversations.update(id, { starred: value })
  notifyChanged()
}

export async function setTags(
  kind: 'message' | 'clip' | 'conversation',
  id: string,
  tags: string[],
): Promise<void> {
  const clean = [...new Set(tags.map((t) => t.trim()).filter(Boolean))]
  if (kind === 'message') await db.messages.update(id, { tags: clean })
  else if (kind === 'clip') await db.clips.update(id, { tags: clean })
  else await db.conversations.update(id, { tags: clean })
  notifyChanged()
}

export async function setNote(
  kind: 'message' | 'clip' | 'conversation',
  id: string,
  note: string,
): Promise<void> {
  if (kind === 'message') await db.messages.update(id, { note })
  else if (kind === 'clip') await db.clips.update(id, { note })
  else await db.conversations.update(id, { note })
  notifyChanged()
}

export async function renameConversation(id: string, title: string): Promise<void> {
  await db.conversations.update(id, { title: title.trim() || 'Untitled', titleLocked: 1 })
  notifyChanged()
}

export async function setArchived(id: string, archived: boolean): Promise<void> {
  await db.conversations.update(id, { archived: archived ? 1 : 0 })
  notifyChanged()
}

export async function deleteConversation(id: string): Promise<void> {
  await db.transaction('rw', db.conversations, db.messages, async () => {
    await db.messages.where('conversationId').equals(id).delete()
    await db.conversations.delete(id)
  })
  notifyChanged()
}

export async function deleteClip(id: string): Promise<void> {
  await db.clips.delete(id)
  notifyChanged()
}

export async function deleteMessage(id: string): Promise<void> {
  const msg = await db.messages.get(id)
  await db.messages.delete(id)
  if (msg) {
    const count = await db.messages.where('conversationId').equals(msg.conversationId).count()
    await db.conversations.update(msg.conversationId, { messageCount: count })
  }
  notifyChanged()
}

// -------------------------------------------------------------------- reads --

export async function listConversations(opts?: {
  includeArchived?: boolean
  starredOnly?: boolean
  tag?: string
}): Promise<Conversation[]> {
  let rows = await db.conversations.orderBy('updatedAt').reverse().toArray()
  if (!opts?.includeArchived) rows = rows.filter((c) => !c.archived)
  if (opts?.starredOnly) rows = rows.filter((c) => c.starred)
  if (opts?.tag) rows = rows.filter((c) => c.tags.includes(opts.tag!))
  return rows
}

export async function listMessages(conversationId: string): Promise<Message[]> {
  // sortBy rather than a compound-index range: a single thread is small enough
  // that sorting in JS costs nothing, and it avoids needing sentinel key bounds.
  return db.messages.where('conversationId').equals(conversationId).sortBy('seq')
}

export async function listClips(opts?: { starredOnly?: boolean; tag?: string }): Promise<Clip[]> {
  let rows = await db.clips.orderBy('createdAt').reverse().toArray()
  if (opts?.starredOnly) rows = rows.filter((c) => c.starred)
  if (opts?.tag) rows = rows.filter((c) => c.tags.includes(opts.tag!))
  return rows
}

/** Every tag in use, with counts, across all three record types. */
export async function listTags(): Promise<{ tag: string; count: number }[]> {
  const counts = new Map<string, number>()
  const bump = (tags: string[]) => {
    for (const t of tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  await db.conversations.each((c) => bump(c.tags))
  await db.messages.each((m) => bump(m.tags))
  await db.clips.each((c) => bump(c.tags))
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

export interface Stats {
  conversations: number
  messages: number
  clips: number
  cards: number
  dueCards: number
  starred: number
}

export async function getStats(): Promise<Stats> {
  const [conversations, messages, clips, cards, dueCards, starredMsgs, starredClips] =
    await Promise.all([
      db.conversations.count(),
      db.messages.count(),
      db.clips.count(),
      db.cards.count(),
      db.cards.where('due').belowOrEqual(Date.now()).count(),
      db.messages.where('starred').equals(1).count(),
      db.clips.where('starred').equals(1).count(),
    ])
  return {
    conversations,
    messages,
    clips,
    cards,
    dueCards,
    starred: starredMsgs + starredClips,
  }
}

// -------------------------------------------------------------------- cards --

export async function createCard(input: {
  kind: Card['kind']
  front: string
  back: string
  originType: Card['originType']
  originId: string
  tags?: string[]
}): Promise<Card> {
  const card: Card = {
    id: uid(),
    kind: input.kind,
    front: input.front.trim(),
    back: input.back.trim(),
    originType: input.originType,
    originId: input.originId,
    createdAt: Date.now(),
    tags: input.tags ?? [],
    suspended: 0,
    // New cards are due immediately — the first review is what schedules them.
    due: Date.now(),
    intervalDays: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    lastReviewedAt: 0,
  }
  await db.cards.add(card)
  notifyChanged()
  return card
}

export async function deleteCard(id: string): Promise<void> {
  await db.transaction('rw', db.cards, db.reviews, async () => {
    await db.reviews.where('cardId').equals(id).delete()
    await db.cards.delete(id)
  })
  notifyChanged()
}

export async function setCardSuspended(id: string, suspended: boolean): Promise<void> {
  await db.cards.update(id, { suspended: suspended ? 1 : 0 })
  notifyChanged()
}

export async function dueCards(limit = 100): Promise<Card[]> {
  const rows = await db.cards.where('due').belowOrEqual(Date.now()).toArray()
  return rows.filter((c) => !c.suspended).slice(0, limit)
}

export async function recordReview(card: Card, grade: Grade, next: Partial<Card>): Promise<void> {
  await db.transaction('rw', db.cards, db.reviews, async () => {
    await db.cards.update(card.id, next)
    await db.reviews.add({
      cardId: card.id,
      ts: Date.now(),
      grade,
      intervalDays: next.intervalDays ?? card.intervalDays,
    })
  })
  notifyChanged()
}
