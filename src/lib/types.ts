/** Every site we can capture from, plus `web` for free-form clippings. */
export type SourceId = 'chatgpt' | 'claude' | 'gemini' | 'web'

export const SOURCE_LABEL: Record<SourceId, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  web: 'Web',
}

export type Role = 'user' | 'assistant'

/**
 * A single thread on an AI site. `id` is `${source}:${externalId}` so two sites
 * can never collide, and re-capturing the same thread updates in place.
 */
export interface Conversation {
  id: string
  source: SourceId
  externalId: string
  title: string
  url: string
  createdAt: number
  updatedAt: number
  messageCount: number
  /** Dexie cannot index booleans, so flags are stored as 0/1. */
  starred: 0 | 1
  archived: 0 | 1
  /** Set once you rename a thread, so re-capturing it stops overwriting the name. */
  titleLocked: 0 | 1
  tags: string[]
  note: string
}

export interface Message {
  id: string
  conversationId: string
  source: SourceId
  role: Role
  /** The site's own message id, when it exposes one. Used for jump-to-message. */
  externalId: string
  text: string
  /**
   * The turn as Markdown, with formulas back in their original `$…$` TeX.
   * Optional because turns captured before v0.4 only ever had flat text.
   */
  md?: string
  /** Position within the conversation, ascending. */
  seq: number
  createdAt: number
  url: string
  starred: 0 | 1
  tags: string[]
  note: string
  /** Search keywords; see tokenize(). Indexed multiEntry. */
  kw: string[]
}

/** Text highlighted anywhere on the web and saved deliberately. */
export interface Clip {
  id: string
  text: string
  /** The clip as Markdown, when the page gave us enough structure to keep. */
  md?: string
  /**
   * What was actually highlighted, when the clip was widened to the whole
   * exchange around it. Absent when the two are the same thing.
   */
  excerpt?: string
  pageTitle: string
  url: string
  createdAt: number
  starred: 0 | 1
  tags: string[]
  note: string
  kw: string[]
}

export type CardKind = 'qa' | 'cloze'
export type OriginType = 'message' | 'clip' | 'manual'

/**
 * A review card scheduled by the local SM-2 implementation. No network, no
 * model — scheduling is arithmetic over your own grades.
 */
export interface Card {
  id: string
  kind: CardKind
  /** Question, or for cloze the full sentence with `{{...}}` around the blank. */
  front: string
  /** Answer, or for cloze the hidden span. */
  back: string
  originType: OriginType
  originId: string
  createdAt: number
  tags: string[]
  suspended: 0 | 1

  // --- SM-2 state ---
  /** Epoch ms of the next review. Cards are due when `due <= Date.now()`. */
  due: number
  intervalDays: number
  ease: number
  reps: number
  lapses: number
  lastReviewedAt: number
}

/** 0 again · 1 hard · 2 good · 3 easy */
export type Grade = 0 | 1 | 2 | 3

export interface ReviewLog {
  id?: number
  cardId: string
  ts: number
  grade: Grade
  intervalDays: number
}

/** A search hit, unified across messages and clips so one list can show both. */
export interface Hit {
  kind: 'message' | 'clip'
  id: string
  title: string
  snippet: string
  source: SourceId
  createdAt: number
  starred: 0 | 1
  conversationId?: string
  score: number
}
