/**
 * Rendered DOM → Markdown.
 *
 * `innerText` used to be good enough, and for plain prose it is. It falls apart
 * on exactly the answers worth keeping: KaTeX lays a subscript out as its own
 * absolutely-positioned span, so `innerText` returns "σ" and "1" on separate
 * lines; ordered lists lose their numbers; code blocks swallow the site's own
 * "Copy" and "Edit" buttons; tables collapse into a run of tab characters.
 *
 * So we walk the rendered tree instead and rebuild the Markdown behind it. The
 * important trick is that KaTeX keeps the author's original TeX in the DOM
 * (`annotation[encoding="application/x-tex"]`) next to the spans it draws, so
 * the formula can be recovered exactly rather than reconstructed from pixels.
 *
 * This runs in the content script, so it must stay dependency-free.
 */

interface Ctx {
  /** Inside a table cell: newlines have to become <br>. */
  cell: boolean
}

const BASE: Ctx = { cell: false }

/** Never contributes text, or contributes the site's chrome rather than the answer. */
const DROP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'BUTTON',
  'SVG',
  'CANVAS',
  'AUDIO',
  'VIDEO',
  'IFRAME',
  'OBJECT',
  'SELECT',
  'TEXTAREA',
  'OPTION',
  'HEAD',
  'LINK',
  'META',
])

/** Toolbars, screen-reader duplicates, and the half of KaTeX that is decoration. */
const DROP_SELECTORS = [
  '[role="button"]',
  '[role="toolbar"]',
  '[role="menu"]',
  '[role="menubar"]',
  '[role="tablist"]',
  '.sr-only',
  '.visually-hidden',
  '.katex-html',
  'mjx-assistive-mml',
  '.MathJax_Preview',
].join(',')

const BLOCK_TAGS = new Set([
  'ADDRESS',
  'ARTICLE',
  'ASIDE',
  'DD',
  'DETAILS',
  'DIV',
  'DL',
  'DT',
  'FIELDSET',
  'FIGCAPTION',
  'FIGURE',
  'FOOTER',
  'FORM',
  'HEADER',
  'MAIN',
  'NAV',
  'SECTION',
  'SUMMARY',
])

// ------------------------------------------------------------------ entry --

export function domToMarkdown(root: Element | null | undefined): string {
  if (!root) return ''
  return tidy(children(root, BASE))
}

/** Markdown for a live selection, so a clip keeps its formatting too. */
export function rangeToMarkdown(range: Range | null | undefined): string {
  if (!range) return ''
  const holder = range.commonAncestorContainer.ownerDocument?.createElement('div')
  if (!holder) return ''
  holder.appendChild(range.cloneContents())
  return domToMarkdown(holder)
}

// ------------------------------------------------------------------- walk --

function children(node: Node, ctx: Ctx): string {
  let out = ''
  for (const child of Array.from(node.childNodes)) out += convert(child, ctx, node)
  return out
}

function convert(node: Node, ctx: Ctx, parent?: Node): string {
  if (node.nodeType === 3) return textNode(node.nodeValue ?? '', parent)
  if (node.nodeType !== 1) return ''

  const el = node as Element
  const tag = el.tagName.toUpperCase()
  if (DROP_TAGS.has(tag)) return ''

  // Math first: a KaTeX span is full of decoration that must not be walked.
  if (isMathNode(el)) return math(el)

  if (skip(el)) return ''

  switch (tag) {
    case 'BR':
      return ctx.cell ? '<br>' : '  \n'
    case 'HR':
      return '\n\n---\n\n'
    case 'H1':
    case 'H2':
    case 'H3':
    case 'H4':
    case 'H5':
    case 'H6': {
      const inner = children(el, ctx).trim()
      return inner ? `\n\n${'#'.repeat(Number(tag[1]))} ${inner}\n\n` : ''
    }
    case 'P': {
      const inner = children(el, ctx).trim()
      return inner ? `\n\n${inner}\n\n` : '\n\n'
    }
    case 'STRONG':
    case 'B':
      return wrap(children(el, ctx), '**')
    case 'EM':
    case 'I':
      return wrap(children(el, ctx), '*')
    case 'DEL':
    case 'S':
    case 'STRIKE':
      return wrap(children(el, ctx), '~~')
    case 'SUP':
      return supSub(el, ctx, '^')
    case 'SUB':
      return supSub(el, ctx, '_')
    case 'CODE':
    case 'KBD':
    case 'SAMP':
      return codeSpan(el.textContent ?? '')
    case 'PRE':
      return codeBlock(el)
    case 'A':
      return link(el, ctx)
    case 'IMG':
      return image(el)
    case 'UL':
    case 'OL':
      return list(el, ctx)
    case 'LI':
      // A stray <li> outside a list still deserves a bullet.
      return `\n\n- ${children(el, ctx).trim()}\n\n`
    case 'BLOCKQUOTE': {
      const inner = tidy(children(el, ctx))
      if (!inner) return ''
      return `\n\n${inner
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n')}\n\n`
    }
    case 'TABLE':
      return table(el, ctx)
    default:
      break
  }

  const inner = children(el, ctx)
  return BLOCK_TAGS.has(tag) && inner.trim() ? `\n\n${inner.trim()}\n\n` : inner
}

/** Hidden from the page, or hidden from us on purpose. */
function skip(el: Element): boolean {
  if (el.getAttribute('aria-hidden') === 'true') return true
  if (el.hasAttribute('hidden')) return true
  if (typeof el.matches === 'function' && el.matches(DROP_SELECTORS)) return true
  const style = el.getAttribute('style') ?? ''
  return /display\s*:\s*none|visibility\s*:\s*hidden/i.test(style)
}

function textNode(raw: string, parent?: Node): string {
  // Your own prompt is usually a `white-space: pre-wrap` text node, so its line
  // breaks are content rather than source formatting. Everywhere else a newline
  // is just how the markup was indented, and collapsing is right. The computed
  // style is only consulted when a newline is actually there, which keeps this
  // off the hot path for a long thread.
  if (raw.includes('\n') && preservesWhitespace(parent)) {
    return escapeMd(raw.replace(/\r\n?/g, '\n'))
  }
  const collapsed = raw.replace(/[\t\n\r ]+/g, ' ')
  return collapsed === ' ' ? ' ' : escapeMd(collapsed)
}

const WHITESPACE = new WeakMap<Element, boolean>()

function preservesWhitespace(node: Node | undefined): boolean {
  if (!node || node.nodeType !== 1) return false
  const el = node as Element

  const cached = WHITESPACE.get(el)
  if (cached !== undefined) return cached

  let value = ''
  try {
    value = el.ownerDocument?.defaultView?.getComputedStyle(el).whiteSpace ?? ''
  } catch {
    value = ''
  }
  if (!value || value === 'normal') {
    // No layout to ask (a detached clone, a test) — fall back to what is written.
    const inline = /white-space\s*:\s*([\w-]+)/i.exec(el.getAttribute('style') ?? '')
    if (inline) value = inline[1]
    else if (/(?:^|[\s:])whitespace-pre/.test(el.getAttribute('class') ?? '')) value = 'pre-wrap'
  }

  const preserved = value.startsWith('pre')
  WHITESPACE.set(el, preserved)
  return preserved
}

// ------------------------------------------------------------------- math --

function isMathNode(el: Element): boolean {
  const tag = el.tagName.toUpperCase()
  return (
    tag === 'MATH' ||
    tag === 'MJX-CONTAINER' ||
    Boolean(el.classList?.contains('katex')) ||
    Boolean(el.classList?.contains('katex-display'))
  )
}

/**
 * A rendered formula, back as TeX.
 *
 * KaTeX (ChatGPT, Claude) and MathJax both keep the author's source in an
 * `<annotation>` beside the spans they draw, which is the only lossless thing
 * on offer — everything else in there is glyph positioning, and reading it is
 * what turned "σ₁ = 5" into "σ" and "1" on separate lines. MathML with no
 * annotation gets a best-effort translation instead of being dropped.
 */
function math(el: Element): string {
  const annotation = el.querySelector('annotation[encoding="application/x-tex"]')
  let tex = annotation?.textContent?.trim() ?? ''

  if (!tex) {
    const mathml = el.tagName.toUpperCase() === 'MATH' ? el : el.querySelector('math')
    tex = mathml ? mathmlToTex(mathml).replace(/\s+/g, ' ').trim() : ''
  }

  if (!tex) {
    // Unreadable formula: take the accessible copy, never the drawn one.
    const spoken = el.querySelector('.katex-mathml, mjx-assistive-mml')?.textContent ?? ''
    return escapeMd(spoken.replace(/\s+/g, ' ').trim())
  }

  return isDisplayMath(el) ? `\n\n$$\n${tex}\n$$\n\n` : `$${tex}$`
}

function isDisplayMath(el: Element): boolean {
  if (el.classList?.contains('katex-display')) return true
  if (el.getAttribute('display') === 'block') return true
  if (el.getAttribute('displaystyle') === 'true') return true
  const parent = el.parentElement
  if (parent?.classList?.contains('katex-display')) return true
  return Boolean(parent && typeof parent.closest === 'function' && parent.closest('.katex-display'))
}

/** Enough MathML for the formulas that actually turn up in an answer. */
function mathmlToTex(node: Element): string {
  const tag = node.tagName.toLowerCase().replace(/^mjx-/, '')
  const kids = Array.from(node.children)
  const part = (i: number) => (kids[i] ? mathmlToTex(kids[i]) : '')
  const all = () => kids.map((k) => mathmlToTex(k)).join('')

  switch (tag) {
    case 'mi':
    case 'mn':
    case 'mtext':
      return node.textContent ?? ''
    case 'mo':
      return operator(node.textContent ?? '')
    case 'mspace':
      return ' '
    case 'msub':
      return `${braced(part(0))}_${braced(part(1))}`
    case 'msup':
      return `${braced(part(0))}^${braced(part(1))}`
    case 'msubsup':
      return `${braced(part(0))}_${braced(part(1))}^${braced(part(2))}`
    case 'mfrac':
      return `\\frac{${part(0)}}{${part(1)}}`
    case 'msqrt':
      return `\\sqrt{${all()}}`
    case 'mroot':
      return `\\sqrt[${part(1)}]{${part(0)}}`
    case 'mover':
      return `\\overset{${part(1)}}{${part(0)}}`
    case 'munder':
      return `\\underset{${part(1)}}{${part(0)}}`
    case 'annotation':
      return ''
    default:
      return kids.length ? all() : (node.textContent ?? '')
  }
}

/** MathML renders these as glyphs; TeX wants them back as source. */
const OPERATORS: Record<string, string> = {
  '−': '-',
  '⁢': '',
  '⁡': '',
  '⁤': '',
  '×': '\\times ',
  '±': '\\pm ',
  '≤': '\\le ',
  '≥': '\\ge ',
  '≠': '\\ne ',
  '≈': '\\approx ',
  '∑': '\\sum ',
  '∏': '\\prod ',
  '∫': '\\int ',
  '∞': '\\infty ',
  '→': '\\to ',
  '∈': '\\in ',
}

function operator(s: string): string {
  const key = s.trim()
  return key in OPERATORS ? OPERATORS[key] : key
}

function braced(s: string): string {
  return s.length === 1 ? s : `{${s}}`
}

// ------------------------------------------------------------------- code --

function codeSpan(raw: string): string {
  const body = raw.replace(/\r?\n/g, ' ')
  if (!body) return ''
  const ticks = '`'.repeat(longestRun(body, '`') + 1)
  const pad = body.startsWith('`') || body.endsWith('`') ? ' ' : ''
  return `${ticks}${pad}${body}${pad}${ticks}`
}

/**
 * A code block, without the site's own toolbar.
 *
 * Taking the `<code>` alone is what keeps "Copy"/"Edit" out: on ChatGPT those
 * buttons live inside the same `<pre>` as the source.
 */
function codeBlock(el: Element): string {
  const code = el.querySelector('code')
  const body = (code ?? el).textContent?.replace(/\n+$/, '') ?? ''
  if (!body.trim()) return ''
  const fence = '`'.repeat(Math.max(3, longestRun(body, '`') + 1))
  return `\n\n${fence}${language(el, code, body)}\n${body}\n${fence}\n\n`
}

function language(pre: Element, code: Element | null, body: string): string {
  for (const node of [code, pre]) {
    for (const cls of Array.from(node?.classList ?? [])) {
      const match = /^(?:language|lang|highlight)-([\w+#.-]+)$/.exec(cls)
      if (match) return match[1]
    }
  }
  // ChatGPT prints the language in a header div rather than on the <code>.
  const header = (pre.textContent ?? '').slice(0, Math.max(0, (pre.textContent ?? '').length - body.length))
  const word = header.replace(/copy|edit|复制|编辑/gi, '').trim()
  return /^[a-z][\w+#.-]{0,19}$/i.test(word) ? word.toLowerCase() : ''
}

function longestRun(s: string, char: string): number {
  let best = 0
  let run = 0
  for (const c of s) {
    run = c === char ? run + 1 : 0
    if (run > best) best = run
  }
  return best
}

// ------------------------------------------------------------- inline bits --

function wrap(inner: string, marker: string): string {
  if (!inner.trim()) return inner
  // Markers cannot sit against whitespace, so push it outside the emphasis.
  const [, lead, core, tail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner) ?? ['', '', inner, '']
  return `${lead}${marker}${core}${marker}${tail}`
}

/** ChatGPT writes some exponents as real <sup> rather than math. */
function supSub(el: Element, ctx: Ctx, marker: string): string {
  const inner = children(el, ctx).trim()
  if (!inner) return ''
  return `${marker}${inner.length === 1 ? inner : `{${inner}}`}`
}

function link(el: Element, ctx: Ctx): string {
  const inner = children(el, ctx)
  const href = el.getAttribute('href') ?? ''
  if (!href || href.startsWith('javascript:')) return inner
  if (!inner.trim()) return ''
  const label = inner.trim()
  // A bare URL as its own label reads better unwrapped.
  return label === href ? `<${href}>` : `[${label}](${href})`
}

function image(el: Element): string {
  const src = el.getAttribute('src') ?? ''
  const alt = (el.getAttribute('alt') ?? '').replace(/[[\]]/g, '')
  if (!src || src.startsWith('data:image/gif;base64,R0lGOD')) return ''
  return `![${alt}](${src})`
}

// ------------------------------------------------------------------ lists --

function list(el: Element, ctx: Ctx): string {
  const ordered = el.tagName.toUpperCase() === 'OL'
  const start = ordered ? Number(el.getAttribute('start') ?? '1') || 1 : 1
  const items = Array.from(el.children).filter((c) => c.tagName.toUpperCase() === 'LI')
  if (!items.length) return ''

  const lines = items.map((li, i) => {
    const marker = ordered ? `${start + i}. ` : '- '
    const body = tidy(children(li, ctx))
    if (!body) return marker.trimEnd()
    const indent = ' '.repeat(marker.length)
    return (
      marker +
      body
        .split('\n')
        .map((line, idx) => (idx === 0 || !line ? line : indent + line))
        .join('\n')
    )
  })

  return `\n\n${lines.join('\n')}\n\n`
}

// ----------------------------------------------------------------- tables --

function table(el: Element, ctx: Ctx): string {
  const rows = Array.from(el.querySelectorAll('tr'))
  if (!rows.length) return ''

  const cellCtx: Ctx = { ...ctx, cell: true }
  const grid = rows.map((row) =>
    Array.from(row.children)
      .filter((c) => ['TD', 'TH'].includes(c.tagName.toUpperCase()))
      .map((cell) =>
        children(cell, cellCtx)
          .replace(/\n+/g, ' ')
          .replace(/\|/g, '\\|')
          .trim(),
      ),
  )
  if (!grid[0]?.length) return ''

  const width = Math.max(...grid.map((r) => r.length))
  const pad = (row: string[]) => [...row, ...Array(width - row.length).fill('')]

  const headerRow = rows[0].querySelector('th') ? grid[0] : Array(width).fill('')
  const bodyRows = rows[0].querySelector('th') ? grid.slice(1) : grid

  const out = [
    `| ${pad(headerRow).join(' | ')} |`,
    `| ${Array(width).fill('---').join(' | ')} |`,
    ...bodyRows.map((row) => `| ${pad(row).join(' | ')} |`),
  ]
  return `\n\n${out.join('\n')}\n\n`
}

// ------------------------------------------------------------------ tidy --

/**
 * Markdown is significant about `*`, `_`, and friends, so text that merely
 * looked like punctuation on the page has to be neutralised before it becomes
 * syntax on the way back out.
 */
function escapeMd(s: string): string {
  return s
    .replace(/([\\`*[\]])/g, '\\$1')
    .replace(/(^|[^A-Za-z0-9\\])_/g, '$1\\_')
    .replace(/(?<!\\)_(?![A-Za-z0-9])/g, '\\_')
    .replace(/\$/g, '\\$')
    .replace(/^(\s*)([-+>#|])/gm, '$1\\$2')
    .replace(/^(\s*\d+)\./gm, '$1\\.')
}

function tidy(md: string): string {
  return md
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, (ws) => (ws === '  ' ? ws : '')))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
