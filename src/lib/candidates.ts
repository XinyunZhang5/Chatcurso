/**
 * Suggests spans worth hiding in a cloze card.
 *
 * No model is involved. The observation this leans on is that the recallable
 * part of a technical answer is rarely the prose: it is the number, the
 * identifier, the term of art. Those have shapes a regex can find, and picking
 * from a short list of candidates removes almost all of the friction of making
 * a card by hand without pretending to understand the text.
 *
 * The ranking exists because a long answer yields far more candidates than
 * anyone wants to look at, and the interesting ones are the terms the question
 * was actually about.
 */

export type CandidateKind = 'number' | 'code' | 'quoted' | 'term' | 'cjk'

export interface Candidate {
  text: string
  /** Offsets into the source string, so the reader can highlight in place. */
  start: number
  end: number
  kind: CandidateKind
  score: number
}

interface Pattern {
  kind: CandidateKind
  re: RegExp
  /** Which capture group holds the span to hide, when it is not the whole match. */
  group?: number
  base: number
}

const PATTERNS: Pattern[] = [
  // Backticked code wins outright: the author already marked it as the payload.
  { kind: 'code', re: /`([^`\n]{1,60})`/g, group: 1, base: 6 },
  // Quoted phrases, typographic or straight.
  { kind: 'quoted', re: /[“"]([^”"\n]{2,60})[”"]/g, group: 1, base: 4 },
  // Numbers, optionally with a unit. The unit list is explicit on purpose: an
  // open-ended `[a-z]+` suffix swallows the following word, turning "2.5 and"
  // into a candidate.
  {
    kind: 'number',
    re: /\b\d+(?:\.\d+)?(?:%|\s?(?:ms|s|min|mins|h|hr|hrs|d|days?|weeks?|months?|years?|[kmgt]b|px|rem|em|[kmb])\b)?/gi,
    base: 4,
  },
  // Identifiers: dotted paths, camelCase, snake_case, kebab with digits.
  {
    kind: 'code',
    re: /\b(?:[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+|[a-z]+[A-Z][a-zA-Z0-9]*|[a-z]+_[a-z0-9_]+)\b/g,
    base: 5,
  },
  // Terms of art: acronyms, CamelCase nouns, and hyphenated forms like SM-2.
  {
    kind: 'term',
    re: /\b(?:[A-Z]{2,}(?:-\d+)?|[A-Z][a-z]+(?:[A-Z][a-z]+)+)\b/g,
    base: 5,
  },
]

const CJK_RUN = /[一-鿿㐀-䶿぀-ヿ가-힯]{2,}/g

/** Words too common to be worth hiding, in either script. */
const STOPWORDS = new Set([
  'the',
  'this',
  'that',
  'with',
  'from',
  'have',
  'when',
  'what',
  'which',
  'they',
  'them',
  'then',
  'than',
  'and',
  'for',
  'not',
  'but',
  'you',
  'your',
])

const CJK_STOPWORDS = new Set([
  '这个',
  '那个',
  '因为',
  '所以',
  '但是',
  '如果',
  '就是',
  '可以',
  '不是',
  '什么',
  '一个',
  '我们',
  '你们',
  '他们',
  '自己',
  '没有',
  '还是',
  '这样',
  '那样',
  '的话',
])

export interface CandidateOptions {
  /**
   * Related text, typically the question this answer replies to. Terms that
   * appear in both are what the exchange was about, and score higher.
   */
  context?: string
  limit?: number
}

export function clozeCandidates(text: string, options: CandidateOptions = {}): Candidate[] {
  const { context = '', limit = 12 } = options
  if (!text.trim()) return []

  const contextLower = context.toLowerCase()
  const found: Candidate[] = []

  for (const pattern of PATTERNS) {
    const re = new RegExp(pattern.re.source, pattern.re.flags)
    for (const match of text.matchAll(re)) {
      const raw = (pattern.group ? match[pattern.group] : match[0]).trim()
      if (!raw || raw.length < 2 || raw.length > 60) continue
      if (STOPWORDS.has(raw.toLowerCase())) continue

      // Locate the inner group inside the full match so offsets stay exact.
      const matchStart = match.index ?? 0
      const offset = pattern.group ? match[0].indexOf(raw) : 0
      const start = matchStart + (offset < 0 ? 0 : offset)

      found.push({
        text: raw,
        start,
        end: start + raw.length,
        kind: pattern.kind,
        score: pattern.base,
      })
    }
  }

  found.push(...cjkCandidates(text))
  found.push(...sharedTerms(text, context))

  // A term the question also used is the one being taught.
  for (const candidate of found) {
    if (contextLower && contextLower.includes(candidate.text.toLowerCase())) {
      candidate.score += 4
    }
    // Repetition inside the answer is a weak signal of importance, but a term
    // repeated many times is usually scaffolding rather than the point.
    const uses = countOccurrences(text, candidate.text)
    if (uses === 2 || uses === 3) candidate.score += 1
    if (uses > 6) candidate.score -= 2
  }

  return dedupe(found)
    .sort((a, b) => b.score - a.score || a.start - b.start)
    .slice(0, limit)
    .sort((a, b) => a.start - b.start)
}

/**
 * Phrases the question and the answer share.
 *
 * The regex patterns above only catch spans with a distinctive *shape*, which
 * misses the most obvious candidate of all: an ordinary lowercase phrase like
 * "ease factor" that the question asked about by name. Matching the question's
 * word n-grams against the answer recovers exactly those.
 */
function sharedTerms(text: string, context: string): Candidate[] {
  if (!context.trim()) return []

  const words = context.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? []
  const lower = text.toLowerCase()
  const out: Candidate[] = []
  const seen = new Set<string>()

  for (let n = 3; n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const gram = words.slice(i, i + n).join(' ')
      if (seen.has(gram) || gram.length < 4) continue
      // A phrase made only of stopwords carries nothing worth recalling.
      if (words.slice(i, i + n).every((w) => STOPWORDS.has(w))) continue

      const start = lower.indexOf(gram)
      if (start < 0) continue

      seen.add(gram)
      out.push({
        text: text.slice(start, start + gram.length),
        start,
        end: start + gram.length,
        kind: 'term',
        // Above every shape-based pattern: the question named this outright.
        score: 8 + n,
      })
    }
  }
  return out
}

/**
 * Chinese and Japanese have no word boundaries, so instead of guessing at
 * segmentation this looks for n-grams the passage repeats. A phrase the author
 * came back to is usually the phrase being defined.
 */
function cjkCandidates(text: string): Candidate[] {
  const counts = new Map<string, number>()

  for (const run of text.matchAll(CJK_RUN)) {
    const s = run[0]
    for (let n = 2; n <= 4; n++) {
      for (let i = 0; i + n <= s.length; i++) {
        const gram = s.slice(i, i + n)
        if (CJK_STOPWORDS.has(gram)) continue
        counts.set(gram, (counts.get(gram) ?? 0) + 1)
      }
    }
  }

  const out: Candidate[] = []
  for (const [gram, count] of counts) {
    if (count < 2) continue
    // Prefer the longest repeated form: if 间隔重复 repeats, 间隔 and 隔重 do too.
    if ([...counts].some(([other, c]) => other !== gram && c >= count && other.includes(gram))) {
      continue
    }
    const start = text.indexOf(gram)
    if (start < 0) continue
    out.push({
      text: gram,
      start,
      end: start + gram.length,
      kind: 'cjk',
      score: 4 + Math.min(3, count) + (gram.length - 2),
    })
  }
  return out
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0
  let count = 0
  let at = haystack.indexOf(needle)
  while (at !== -1) {
    count++
    at = haystack.indexOf(needle, at + needle.length)
  }
  return count
}

/** Keeps the best-scoring candidate wherever two spans overlap. */
function dedupe(candidates: Candidate[]): Candidate[] {
  const byScore = [...candidates].sort((a, b) => b.score - a.score || b.text.length - a.text.length)
  const kept: Candidate[] = []
  const seen = new Set<string>()

  for (const candidate of byScore) {
    if (seen.has(candidate.text)) continue
    if (kept.some((k) => candidate.start < k.end && k.start < candidate.end)) continue
    seen.add(candidate.text)
    kept.push(candidate)
  }
  return kept
}
