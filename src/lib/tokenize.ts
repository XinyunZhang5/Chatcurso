/**
 * Search tokenizer. Runs entirely offline — there is no server and no model
 * behind search, so the index has to earn its recall from plain string work.
 *
 * Latin text splits on word runs. CJK has no spaces, so it is indexed as
 * unigrams *and* bigrams: the bigrams are what make a query like "间隔重复"
 * precise instead of matching every document that happens to contain 复.
 */

/** Keywords per record. Long assistant answers would otherwise bloat the index. */
const MAX_KEYWORDS = 4000

const LATIN_RUN = /[a-z0-9_+#.-]{2,}/g
// CJK ideographs, kana, and hangul — the scripts that do not delimit words.
const NON_CJK = /[^一-鿿㐀-䶿぀-ヿ가-힯]+/g
/** Same class, non-global: `test` on a /g regex is stateful and would misfire. */
const ALL_CJK = /^[一-鿿㐀-䶿぀-ヿ가-힯]+$/

export function tokenize(text: string): string[] {
  if (!text) return []
  const lower = text.toLowerCase()
  const out = new Set<string>()

  for (const m of lower.matchAll(LATIN_RUN)) {
    out.add(m[0])
    if (out.size >= MAX_KEYWORDS) return [...out]
  }

  for (const run of lower.replace(NON_CJK, ' ').split(' ')) {
    if (!run) continue
    for (let i = 0; i < run.length; i++) {
      out.add(run[i])
      if (i + 1 < run.length) out.add(run.slice(i, i + 2))
      if (out.size >= MAX_KEYWORDS) return [...out]
    }
  }

  return [...out]
}

/**
 * Tokens for a query. Same rules as indexing, but CJK unigrams are dropped when
 * a bigram covers them — intersecting on 复 alone would drag in noise that the
 * bigram 重复 already excludes.
 */
export function queryTokens(query: string): string[] {
  const all = tokenize(query)
  const bigrams = all.filter((t) => t.length === 2 && ALL_CJK.test(t))
  if (!bigrams.length) return all
  const covered = new Set(bigrams.flatMap((b) => [b[0], b[1]]))
  return all.filter((t) => t.length > 1 || !covered.has(t))
}

export function normalizeText(s: string | null | undefined): string {
  return (s || '').replace(/[ \t ]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * The same tidy for Markdown, minus the part that would break it: indentation
 * carries meaning here (nested lists, fenced code), so runs of spaces survive
 * and only trailing whitespace goes — except the two spaces that mean a line
 * break.
 */
export function normalizeMarkdown(s: string | null | undefined): string {
  return (s || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, (ws) => (ws === '  ' ? ws : '')))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** First line or so of a message, for use as a list title. */
export function makeTitle(s: string, max = 72): string {
  const flat = (s || '').replace(/\s+/g, ' ').trim()
  if (!flat) return 'Untitled'
  return flat.length <= max ? flat : flat.slice(0, max).trimEnd() + '…'
}

/** A window of text around the first query match, for search result previews. */
export function makeSnippet(text: string, query: string, radius = 90): string {
  const flat = (text || '').replace(/\s+/g, ' ').trim()
  if (!query) return flat.slice(0, radius * 2)
  const at = flat.toLowerCase().indexOf(query.toLowerCase().trim())
  if (at < 0) return flat.slice(0, radius * 2)
  const start = Math.max(0, at - radius)
  const end = Math.min(flat.length, at + query.length + radius)
  return (start > 0 ? '…' : '') + flat.slice(start, end) + (end < flat.length ? '…' : '')
}
