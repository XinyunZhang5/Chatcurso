import { db, notifyChanged } from './db'
import type { Exchange } from './exchange'
import { SOURCE_LABEL } from './types'
import type { Card, Clip, Conversation, Message } from './types'

/**
 * Export and import. Since there is no account and no sync, a file *is* the
 * backup story — and Markdown export is how notes get out of here and into
 * whatever you actually write in.
 */

const BACKUP_FORMAT = 'chatcurso-backup'
const BACKUP_VERSION = 1

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: number
  conversations: Conversation[]
  messages: Message[]
  clips: Clip[]
  cards: Card[]
}

export async function exportBackup(): Promise<Backup> {
  const [conversations, messages, clips, cards] = await Promise.all([
    db.conversations.toArray(),
    db.messages.toArray(),
    db.clips.toArray(),
    db.cards.toArray(),
  ])
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    conversations,
    messages,
    clips,
    cards,
  }
}

export interface ImportResult {
  conversations: number
  messages: number
  clips: number
  cards: number
}

/**
 * Merges a backup into the current database. Existing rows with the same id are
 * overwritten by the incoming copy; nothing is deleted, so importing into a
 * populated notebook is additive.
 */
export async function importBackup(raw: unknown): Promise<ImportResult> {
  const backup = raw as Partial<Backup>
  if (!backup || backup.format !== BACKUP_FORMAT) {
    throw new Error('Not a Chatcurso backup file.')
  }
  if (typeof backup.version !== 'number' || backup.version > BACKUP_VERSION) {
    throw new Error(`Backup version ${String(backup.version)} is newer than this build supports.`)
  }

  const conversations = backup.conversations ?? []
  const messages = backup.messages ?? []
  const clips = backup.clips ?? []
  const cards = backup.cards ?? []

  await db.transaction('rw', db.conversations, db.messages, db.clips, db.cards, async () => {
    if (conversations.length) await db.conversations.bulkPut(conversations)
    if (messages.length) await db.messages.bulkPut(messages)
    if (clips.length) await db.clips.bulkPut(clips)
    if (cards.length) await db.cards.bulkPut(cards)
  })

  notifyChanged()
  return {
    conversations: conversations.length,
    messages: messages.length,
    clips: clips.length,
    cards: cards.length,
  }
}

// ---------------------------------------------------------------- markdown --

const TAG_OPEN = '`'
const TAG_JOIN = '` `'

export function conversationToMarkdown(conversation: Conversation, messages: Message[]): string {
  const lines = [`# ${conversation.title}`, '', ...meta(conversation)]

  if (conversation.note.trim()) {
    lines.push('## My notes', '', conversation.note.trim(), '')
  }
  lines.push(...turns([...messages].sort((a, b) => a.seq - b.seq)))

  return join(lines)
}

/**
 * One question and its answer, on their own.
 *
 * A thread is captured whole, but the whole thread is rarely what you want to
 * hand to someone or paste into your own notes — that is usually the single
 * exchange you were reading when you reached for the button.
 */
export function exchangeToMarkdown(conversation: Conversation, exchange: Exchange): string {
  const title = exchange.question ? shorten(exchange.question.text) : conversation.title
  return join([`# ${title}`, '', ...meta(conversation), ...turns(exchange.messages)])
}

function meta(conversation: Conversation): string[] {
  const rows = [
    `Source: ${SOURCE_LABEL[conversation.source]}`,
    `Captured: ${new Date(conversation.createdAt).toISOString().slice(0, 10)}`,
  ]
  if (conversation.url) rows.push(`Link: ${conversation.url}`)
  if (conversation.tags.length) rows.push(`Tags: ${conversation.tags.join(', ')}`)
  return [rows.map((row) => `> ${row}`).join('\n'), '']
}

/**
 * Turns keep the Markdown they were captured as, so a formula leaves here as
 * the `$…$` it was written in and lands in your own notes as a formula again.
 */
function turns(messages: Message[]): string[] {
  const lines: string[] = []
  for (const m of messages) {
    lines.push(m.role === 'user' ? '## Me' : `## ${SOURCE_LABEL[m.source]}`, '')
    lines.push(m.md || m.text, '')
    if (m.note.trim()) lines.push(`> **Note:** ${m.note.trim()}`, '')
    if (m.tags.length) lines.push(TAG_OPEN + m.tags.join(TAG_JOIN) + TAG_OPEN, '')
  }
  return lines
}

function shorten(s: string, max = 72): string {
  const flat = s.replace(/\s+/g, ' ').trim()
  return flat.length <= max ? flat : flat.slice(0, max).trimEnd() + '…'
}

function join(lines: string[]): string {
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

export function clipsToMarkdown(clips: Clip[]): string {
  const lines: string[] = ['# Clippings', '']
  for (const c of [...clips].sort((a, b) => b.createdAt - a.createdAt)) {
    lines.push(`## ${c.pageTitle || 'Untitled'}`, '')
    lines.push(`> ${c.url}`, '')
    lines.push(
      (c.md || c.text)
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n'),
      '',
    )
    if (c.note.trim()) lines.push(`**Note:** ${c.note.trim()}`, '')
    if (c.tags.length) lines.push(`\`${c.tags.join('` `')}\``, '')
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

// ------------------------------------------------------------------ files --

export function download(filename: string, contents: string, mime = 'text/plain'): void {
  const blob = new Blob([contents], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Revoke on the next tick so the navigation has already started.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function slugify(s: string, max = 48): string {
  const base = s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return (base || 'untitled').slice(0, max)
}
