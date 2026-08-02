#!/usr/bin/env node
/**
 * Draws the capture diagram for the README: the simulated chat page on the left,
 * the real side panel on the right.
 *
 * Generated rather than hand-drawn so the two theme variants cannot drift apart,
 * and so a palette change is one edit here instead of a hunt through two files
 * of coordinates. Colours are the tokens from src/ui/theme.css.
 *
 *   node scripts/make-diagram.mjs
 */
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'docs')

const THEMES = {
  light: {
    bg: '#faf8f5',
    surface: '#ffffff',
    raised: '#f2eee8',
    line: '#e6dfd4',
    ink: '#211d26',
    muted: '#675f6f',
    faint: '#948d9d',
    accent: '#9a6a22',
    accentSoft: 'rgb(154 106 34 / 0.13)',
    accentInk: '#ffffff',
  },
  dark: {
    bg: '#16131a',
    surface: '#1e1a24',
    raised: '#272130',
    line: '#322c3c',
    ink: '#f0ebe4',
    muted: '#a89fb2',
    faint: '#746d80',
    accent: '#e5b567',
    accentSoft: 'rgb(229 181 103 / 0.16)',
    accentInk: '#1b1720',
  },
}

const W = 1200
const H = 548
const FONT = "'Helvetica Neue', 'Segoe UI', Helvetica, Arial, sans-serif"

// Panes. The right pane is 378 wide because that is the side panel's real width.
const L = { x: 24, y: 62, w: 740, h: 422 }
const R = { x: 798, y: 62, w: 378, h: 422 }

/** A text-shaped bar. Real copy would be unreadable at this scale. */
const bar = (x, y, w, h, fill, opacity = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}" opacity="${opacity}"/>`

const box = (x, y, w, h, r, fill, stroke) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"` +
  (stroke ? ` stroke="${stroke}" stroke-width="1.6"` : '') +
  '/>'

const label = (x, y, text, fill, size = 10.5) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" letter-spacing="0.7" fill="${fill}">${text}</text>`

const copy = (x, y, text, fill, size = 13, weight = 500, anchor = 'start') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${text}</text>`

/** A pill, filled when active. */
function pill(x, y, w, text, t, active) {
  return (
    box(x, y, w, 22, 11, active ? t.accentSoft : 'none', active ? null : t.line) +
    copy(x + w / 2, y + 15, text, active ? t.accent : t.muted, 11, 600, 'middle')
  )
}

function leftPane(t) {
  const { x, y, w } = L
  const headerBottom = y + 44
  const footerTop = y + 322

  return [
    box(x, y, w, L.h, 12, t.surface, t.line),

    // Header: what the pane is, and which site it stands in for.
    `<line x1="${x}" y1="${headerBottom}" x2="${x + w}" y2="${headerBottom}" stroke="${t.line}" stroke-width="1.6"/>`,
    label(x + 20, y + 27, 'SIMULATED PAGE', t.faint),
    copy(x + 152, y + 27, 'standing in for', t.muted, 12),
    pill(x + 246, y + 12, 76, 'ChatGPT', t, true),
    pill(x + 330, y + 12, 62, 'Claude', t, false),
    pill(x + 400, y + 12, 66, 'Gemini', t, false),

    // A question, on the raised surface the demo uses for your own turns.
    box(x + 20, y + 66, w - 40, 62, 9, t.raised, null),
    label(x + 34, y + 86, 'YOU', t.faint, 9.5),
    bar(x + 34, y + 96, 556, 7, t.ink, 0.62),
    bar(x + 34, y + 110, 402, 7, t.ink, 0.62),

    // The reply, marked by a rule rather than a second fill.
    `<rect x="${x + 20}" y="${y + 146}" width="2" height="150" fill="${t.line}"/>`,
    label(x + 36, y + 166, 'CHATGPT', t.faint, 9.5),
    bar(x + 36, y + 176, 658, 7, t.ink, 0.5),
    bar(x + 36, y + 192, 640, 7, t.ink, 0.5),
    bar(x + 36, y + 208, 664, 7, t.ink, 0.5),
    bar(x + 36, y + 224, 512, 7, t.ink, 0.5),
    bar(x + 36, y + 248, 648, 7, t.ink, 0.5),
    bar(x + 36, y + 264, 386, 7, t.ink, 0.5),

    // Footer: the next scripted prompt, and the button that captures it.
    `<line x1="${x}" y1="${footerTop}" x2="${x + w}" y2="${footerTop}" stroke="${t.line}" stroke-width="1.6"/>`,
    box(x + 20, y + 338, 560, 36, 9, 'none', t.line),
    bar(x + 34, y + 353, 372, 7, t.muted, 0.55),
    box(x + 596, y + 338, 124, 36, 9, t.accent, null),
    copy(x + 658, y + 361, 'Send', t.accentInk, 13, 650, 'middle'),

    copy(x + 20, y + 400, 'Select any text above to clip it, the way the extension does on a real page.', t.faint, 11.5),
  ].join('')
}

function rightPane(t) {
  const { x, y, w } = R

  // The bookmark from the extension icon: a rectangle notched at the foot.
  const mark = `<path d="M ${x + 18} ${y + 16} h 11 v 15 l -5.5 -5.5 l -5.5 5.5 z" fill="${t.accent}"/>`

  return [
    box(x, y, w, R.h, 12, t.surface, t.line),

    mark,
    copy(x + 38, y + 28, 'Chatcurso', t.ink, 13, 650),
    box(x + 278, y + 14, 82, 24, 9, 'none', t.line),
    copy(x + 319, y + 30, 'Notebook', t.muted, 11, 600, 'middle'),

    // Search.
    box(x + 18, y + 50, w - 36, 32, 9, 'none', t.line),
    `<circle cx="${x + 33}" cy="${y + 65}" r="4.6" fill="none" stroke="${t.faint}" stroke-width="1.6"/>`,
    `<line x1="${x + 36.5}" y1="${y + 68.5}" x2="${x + 40}" y2="${y + 72}" stroke="${t.faint}" stroke-width="1.6" stroke-linecap="round"/>`,
    bar(x + 48, y + 62, 168, 7, t.faint, 0.75),

    pill(x + 18, y + 94, 44, 'All', t, true),
    pill(x + 70, y + 94, 66, 'Starred', t, false),
    pill(x + 144, y + 94, 52, 'Clips', t, false),

    `<line x1="${x}" y1="${y + 130}" x2="${x + w}" y2="${y + 130}" stroke="${t.line}" stroke-width="1.6"/>`,

    // An open thread: title, meta, then its turns.
    `<path d="M ${x + 20} ${y + 148} l 5 5 l -5 5" fill="none" stroke="${t.faint}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    bar(x + 36, y + 148, 214, 8, t.ink, 0.85),
    bar(x + 36, y + 166, 52, 6, t.faint, 0.9),
    bar(x + 96, y + 166, 42, 6, t.faint, 0.6),
    `<path d="M ${x + 348} ${y + 146} l 2.6 5.4 l 5.9 0.8 l -4.3 4.1 l 1 5.9 l -5.2 -2.8 l -5.2 2.8 l 1 -5.9 l -4.3 -4.1 l 5.9 -0.8 z" fill="${t.accent}"/>`,

    // Your turn carries the accent rule, matching the panel itself.
    box(x + 30, y + 188, w - 48, 58, 9, t.bg, t.line),
    `<rect x="${x + 30}" y="${y + 188}" width="2" height="58" fill="${t.accent}"/>`,
    bar(x + 44, y + 202, 24, 6, t.faint, 1),
    bar(x + 44, y + 216, 276, 6, t.ink, 0.66),
    bar(x + 44, y + 228, 196, 6, t.ink, 0.66),

    box(x + 30, y + 256, w - 48, 72, 9, t.bg, t.line),
    bar(x + 44, y + 270, 34, 6, t.faint, 1),
    bar(x + 44, y + 284, 292, 6, t.ink, 0.52),
    bar(x + 44, y + 296, 284, 6, t.ink, 0.52),
    bar(x + 44, y + 308, 172, 6, t.ink, 0.52),

    // A second thread, dimmed, so the list reads as a list.
    `<line x1="${x}" y1="${y + 344}" x2="${x + w}" y2="${y + 344}" stroke="${t.line}" stroke-width="1.6"/>`,
    `<path d="M ${x + 20} ${y + 362} l 5 5 l -5 5" fill="none" stroke="${t.faint}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.7"/>`,
    bar(x + 36, y + 362, 178, 8, t.ink, 0.5),
    bar(x + 36, y + 380, 48, 6, t.faint, 0.6),
    bar(x + 92, y + 380, 56, 6, t.faint, 0.45),
  ].join('')
}

function render(t) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="On the left, a simulated AI chat page with a send button. On the right, the Chatcurso side panel showing the captured thread broken into turns.">
  <rect width="${W}" height="${H}" fill="${t.bg}"/>
  <g font-family="${FONT}">
    ${leftPane(t)}
    ${rightPane(t)}
    ${copy(L.x + 2, 32, 'Press send here', t.muted, 13)}
    ${copy(R.x + 2, 32, 'and the panel fills in', t.accent, 13, 650)}
    ${copy(L.x + 2, H - 14, 'Nothing above is ChatGPT. It is a stand-in, and it says so.', t.faint, 12)}
    ${copy(R.x + 2, H - 14, 'This half is the shipped panel, not a mockup.', t.faint, 12)}
  </g>
</svg>
`
}

/**
 * The repository's social preview: the card that appears when the link is
 * pasted into X, Slack, Discord, or anywhere else that unfurls a URL. GitHub
 * wants 1280x640, and it is usually viewed at a third of that, so nothing
 * smaller than the subtitle is worth putting on it.
 *
 * Upload it under Settings, General, Social preview. There is no API for it.
 */
function socialPreview() {
  const t = THEMES.dark
  const w = 1280
  const h = 640

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Chatcurso: everything you learned from an AI, still there in a month.">
  <defs>
    <pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="13" cy="13" r="1.5" fill="#ffffff" opacity="0.05"/>
    </pattern>
  </defs>
  <rect width="${w}" height="${h}" fill="${t.bg}"/>
  <rect width="${w}" height="${h}" fill="url(#dots)"/>
  <g font-family="${FONT}">
    <path d="M 88 74 h 26 v 36 l -13 -13 l -13 13 z" fill="${t.accent}"/>
    <text x="130" y="106" font-size="30" font-weight="700" letter-spacing="-0.5" fill="${t.ink}">Chatcurso</text>

    <text x="88" y="272" font-size="62" font-weight="800" letter-spacing="-2" fill="${t.ink}">Everything you learned from an AI,</text>
    <text x="88" y="348" font-size="62" font-weight="800" letter-spacing="-2" fill="${t.ink}">still there in a month.</text>

    <rect x="88" y="392" width="104" height="7" fill="${t.accent}"/>

    <text x="88" y="462" font-size="27" font-weight="500" fill="${t.muted}">Captures ChatGPT, Claude and Gemini. Spaced repetition.</text>
    <text x="88" y="502" font-size="27" font-weight="500" fill="${t.muted}">No account, no server, no network calls.</text>

    <text x="88" y="576" font-size="23" font-weight="650" fill="${t.accent}">Try it in the browser: xinyunzhang5.github.io/Chatcurso</text>
  </g>
</svg>
`
}

await mkdir(OUT, { recursive: true })
for (const [name, theme] of Object.entries(THEMES)) {
  const file = resolve(OUT, `capture-${name}.svg`)
  await writeFile(file, render(theme))
  console.log(`  docs/capture-${name}.svg`)
}
await writeFile(resolve(OUT, 'social-preview.svg'), socialPreview())
console.log('  docs/social-preview.svg')
