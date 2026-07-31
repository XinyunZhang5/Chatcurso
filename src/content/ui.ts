/**
 * The extension's in-page surface: a clip button that follows your selection,
 * a confirmation toast, and the highlight used when you jump to a message.
 *
 * Everything lives inside a shadow root. The host pages ship aggressive global
 * CSS and their own Tailwind builds; a shadow root is the only way to be sure
 * we neither inherit their styles nor leak into theirs.
 */

const HOST_ID = 'chatcurso-root'

const STYLES = `
:host { all: initial; }
* { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }

.clip-btn {
  position: fixed;
  z-index: 2147483647;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 11px;
  border: 1px solid rgba(229,181,103,.35);
  border-radius: 9px;
  background: #1b1720;
  color: #f2e9db;
  font-size: 12.5px;
  font-weight: 550;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 6px 22px rgba(0,0,0,.4);
  opacity: 0;
  transform: translateY(3px);
  transition: opacity .12s ease, transform .12s ease;
}
.clip-btn[data-show="1"] { opacity: 1; transform: translateY(0); }
.clip-btn:hover { border-color: rgba(229,181,103,.7); background: #241f2a; }
.clip-btn .mark { width: 9px; height: 12px; flex: none; }

.toast {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 2147483647;
  max-width: 320px;
  padding: 10px 14px;
  border: 1px solid rgba(229,181,103,.25);
  border-radius: 11px;
  background: #1b1720;
  color: #f2e9db;
  font-size: 13px;
  line-height: 1.45;
  box-shadow: 0 10px 34px rgba(0,0,0,.45);
  opacity: 0;
  transform: translateY(6px);
  transition: opacity .16s ease, transform .16s ease;
  pointer-events: none;
}
.toast[data-show="1"] { opacity: 1; transform: translateY(0); }

@media (prefers-reduced-motion: reduce) {
  .clip-btn, .toast { transition: none; }
}
`

const BOOKMARK_SVG =
  '<svg class="mark" viewBox="0 0 12 16" aria-hidden="true">' +
  '<path d="M1 1h10v14l-5-5-5 5z" fill="#e5b567"/></svg>'

interface Ui {
  root: ShadowRoot
  clipBtn: HTMLButtonElement
  toast: HTMLDivElement
}

let ui: Ui | null = null

function ensureUi(): Ui {
  if (ui) return ui

  const host = document.createElement('div')
  host.id = HOST_ID
  // The host itself must never affect layout — only its shadow content paints.
  host.style.cssText = 'all: initial; position: static;'
  const root = host.attachShadow({ mode: 'open' })

  const style = document.createElement('style')
  style.textContent = STYLES
  root.appendChild(style)

  const clipBtn = document.createElement('button')
  clipBtn.className = 'clip-btn'
  clipBtn.type = 'button'
  clipBtn.innerHTML = `${BOOKMARK_SVG}<span>Clip</span>`
  clipBtn.style.display = 'none'
  root.appendChild(clipBtn)

  const toast = document.createElement('div')
  toast.className = 'toast'
  toast.style.display = 'none'
  root.appendChild(toast)

  // documentElement rather than body: some apps re-render body wholesale.
  document.documentElement.appendChild(host)

  ui = { root, clipBtn, toast }
  return ui
}

// ------------------------------------------------------------- clip button --

let clipHandler: (() => void) | null = null

export function showClipButton(rect: DOMRect, onClip: () => void): void {
  const { clipBtn } = ensureUi()
  clipHandler = onClip

  clipBtn.style.display = 'inline-flex'
  // Prefer above the selection; flip below when there is no room.
  const top = rect.top > 44 ? rect.top - 38 : rect.bottom + 10
  clipBtn.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 96))}px`
  clipBtn.style.top = `${top}px`

  requestAnimationFrame(() => clipBtn.setAttribute('data-show', '1'))

  clipBtn.onmousedown = (e) => {
    // mousedown, not click: clicking would clear the selection first.
    e.preventDefault()
    e.stopPropagation()
    clipHandler?.()
    hideClipButton()
  }
}

export function hideClipButton(): void {
  if (!ui) return
  const { clipBtn } = ui
  clipBtn.removeAttribute('data-show')
  clipHandler = null
  setTimeout(() => {
    if (!clipBtn.hasAttribute('data-show')) clipBtn.style.display = 'none'
  }, 160)
}

// -------------------------------------------------------------------- toast --

let toastTimer: number | undefined

export function showToast(text: string, ms = 2200): void {
  const { toast } = ensureUi()
  toast.textContent = text
  toast.style.display = 'block'
  requestAnimationFrame(() => toast.setAttribute('data-show', '1'))

  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.removeAttribute('data-show')
    setTimeout(() => {
      if (!toast.hasAttribute('data-show')) toast.style.display = 'none'
    }, 200)
  }, ms)
}

// ---------------------------------------------------------------- highlight --

/** Briefly rings a message after jumping to it, then restores its own styles. */
export function highlight(el: HTMLElement, ms = 1800): void {
  const prev = {
    outline: el.style.outline,
    offset: el.style.outlineOffset,
    radius: el.style.borderRadius,
    transition: el.style.transition,
  }

  el.style.transition = 'outline-color .2s ease'
  el.style.outline = '2px solid #e5b567'
  el.style.outlineOffset = '4px'
  if (!prev.radius) el.style.borderRadius = '8px'

  setTimeout(() => {
    el.style.outline = prev.outline
    el.style.outlineOffset = prev.offset
    el.style.borderRadius = prev.radius
    el.style.transition = prev.transition
  }, ms)
}
