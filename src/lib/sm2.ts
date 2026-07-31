import type { Card, Grade } from './types'

/**
 * SM-2 spaced repetition, implemented locally.
 *
 * This is the part that makes Chatcurso a study tool rather than an archive,
 * and it deliberately needs no model: scheduling is arithmetic over the grades
 * you give yourself, so it works with the network off.
 */

const MIN_EASE = 1.3
const MAX_EASE = 3.0
const DAY = 86_400_000
/** A lapsed card comes back in the same session rather than tomorrow. */
const RELEARN_MS = 10 * 60_000

const EASE_DELTA: Record<Grade, number> = {
  0: -0.2,
  1: -0.15,
  2: 0,
  3: 0.15,
}

export const GRADE_LABEL: Record<Grade, string> = {
  0: 'Again',
  1: 'Hard',
  2: 'Good',
  3: 'Easy',
}

const clampEase = (e: number) => Math.min(MAX_EASE, Math.max(MIN_EASE, e))

/** The next scheduling state for a card, given how the review went. */
export function schedule(card: Card, grade: Grade, now = Date.now()): Partial<Card> {
  const ease = clampEase(card.ease + EASE_DELTA[grade])

  if (grade === 0) {
    return {
      ease,
      reps: 0,
      lapses: card.lapses + 1,
      intervalDays: 0,
      due: now + RELEARN_MS,
      lastReviewedAt: now,
    }
  }

  const reps = card.reps + 1
  let intervalDays: number

  if (reps === 1) intervalDays = grade === 1 ? 1 : grade === 3 ? 3 : 1
  else if (reps === 2) intervalDays = grade === 1 ? 3 : grade === 3 ? 8 : 6
  else {
    const factor = grade === 1 ? 1.2 : grade === 3 ? ease * 1.3 : ease
    intervalDays = Math.max(1, Math.round(card.intervalDays * factor))
  }

  // Ten years is well past useful; cap so a long streak cannot overflow.
  intervalDays = Math.min(intervalDays, 3650)

  return {
    ease,
    reps,
    lapses: card.lapses,
    intervalDays,
    due: now + intervalDays * DAY,
    lastReviewedAt: now,
  }
}

/** "in 3 days" / "10 min" — the preview shown on each grade button. */
export function describeInterval(card: Card, grade: Grade, now = Date.now()): string {
  const next = schedule(card, grade, now)
  const ms = (next.due ?? now) - now
  if (ms < 60_000) return 'now'
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`
  if (ms < DAY) return `${Math.round(ms / 3_600_000)} h`
  const days = Math.round(ms / DAY)
  if (days < 30) return `${days} d`
  if (days < 365) return `${Math.round(days / 30)} mo`
  return `${(days / 365).toFixed(1)} y`
}

// ------------------------------------------------------------------- cloze --

const CLOZE = /\{\{([^{}]+)\}\}/g

/** Splits `The capital is {{Paris}}.` into its prompt and its hidden answer. */
export function parseCloze(front: string): { prompt: string; answers: string[] } {
  const answers: string[] = []
  const prompt = front.replace(CLOZE, (_, inner: string) => {
    answers.push(inner)
    return '____'
  })
  return { prompt, answers }
}

export function hasCloze(text: string): boolean {
  CLOZE.lastIndex = 0
  return CLOZE.test(text)
}

/**
 * Wraps the selected span in cloze markers. Used by "make this a blank" in the
 * reader, where `selection` is the exact substring you highlighted.
 */
export function makeCloze(text: string, selection: string): string {
  const at = text.indexOf(selection)
  if (at < 0 || !selection.trim()) return text
  return text.slice(0, at) + `{{${selection}}}` + text.slice(at + selection.length)
}
