import { migrateLegacyIfNeeded } from '@/lib/migrate'
import { isRuntimeMessage, type RuntimeMessage } from '@/lib/protocol'
import { addClip, ingestConversation } from '@/lib/store'

/**
 * The service worker owns every write.
 *
 * Content scripts run on the host page's origin, so they cannot open the
 * extension's IndexedDB; they hand their scrapes here instead. The worker is
 * also the only context that survives the side panel being closed, which is why
 * the legacy migration and the context-menu clipper live here.
 */

const CLIP_MENU_ID = 'chatcurso-clip'

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CLIP_MENU_ID,
      title: 'Clip selection to Chatcurso',
      contexts: ['selection'],
    })
  })

  void migrateLegacyIfNeeded().then((n) => {
    if (n) console.info(`[Chatcurso] imported ${n} prompts from v0.1 storage.`)
  })
})

chrome.runtime.onStartup.addListener(() => {
  void migrateLegacyIfNeeded()
})

// ------------------------------------------------------------------ writes --

chrome.runtime.onMessage.addListener((raw, sender, sendResponse) => {
  if (!isRuntimeMessage(raw)) return false

  const message = raw as RuntimeMessage

  if (message.type === 'chatcurso:ingest') {
    ingestConversation(message.payload)
      .then((result) => sendResponse(result))
      .catch((err: unknown) => {
        console.error('[Chatcurso] ingest failed', err)
        sendResponse({ error: String(err) })
      })
    return true // response is async
  }

  if (message.type === 'chatcurso:clip') {
    const { text, pageTitle, url } = message.payload
    addClip({ text, pageTitle, url })
      .then((clip) => {
        if (clip && sender.tab?.id) notifyTab(sender.tab.id, 'Clipped to Chatcurso')
        void flashBadge(clip ? '+1' : '')
        sendResponse({ ok: Boolean(clip) })
      })
      .catch((err: unknown) => {
        console.error('[Chatcurso] clip failed', err)
        sendResponse({ error: String(err) })
      })
    return true
  }

  if (message.type === 'chatcurso:open-notebook') {
    void openNotebook(message.view)
    sendResponse({ ok: true })
    return true
  }

  return false
})

// -------------------------------------------------------------- entrypoints --

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CLIP_MENU_ID) return
  const text = info.selectionText?.trim()
  if (!text) return

  void addClip({
    text,
    pageTitle: tab?.title ?? '',
    url: info.pageUrl ?? tab?.url ?? '',
  }).then((clip) => {
    if (clip && tab?.id) notifyTab(tab.id, 'Clipped to Chatcurso')
    void flashBadge('+1')
  })
})

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-notebook') {
    void openNotebook()
    return
  }
  if (command === 'clip-selection') {
    void clipFromActiveTab(tab)
  }
})

/**
 * Reads the current selection out of the focused tab.
 *
 * The keyboard command grants activeTab for this invocation, so this reaches
 * pages the extension has no standing permission for — without asking for
 * `<all_urls>` up front, which would be a much larger thing to request for a
 * tool whose entire pitch is that it keeps to itself.
 */
async function clipFromActiveTab(tab?: chrome.tabs.Tab): Promise<void> {
  const target = tab ?? (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]
  if (!target?.id) return

  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: target.id },
      func: () => window.getSelection()?.toString() ?? '',
    })
    const text = String(result?.result ?? '').trim()
    if (!text) {
      notifyTab(target.id, 'Select some text first.')
      return
    }
    const clip = await addClip({ text, pageTitle: target.title ?? '', url: target.url ?? '' })
    if (clip) {
      notifyTab(target.id, 'Clipped to Chatcurso')
      void flashBadge('+1')
    }
  } catch (err) {
    console.warn('[Chatcurso] could not read the selection on this page', err)
  }
}

async function openNotebook(view?: string): Promise<void> {
  const url = chrome.runtime.getURL(`app.html${view ? `#${view}` : ''}`)
  const base = chrome.runtime.getURL('app.html')

  // Reuse an open notebook tab rather than piling up duplicates.
  const existing = await chrome.tabs.query({ url: `${base}*` })
  if (existing[0]?.id) {
    await chrome.tabs.update(existing[0].id, { active: true, url })
    if (existing[0].windowId) await chrome.windows.update(existing[0].windowId, { focused: true })
    return
  }
  await chrome.tabs.create({ url })
}

// ----------------------------------------------------------------- feedback --

/** Best-effort: only AI sites run our content script, so this often no-ops. */
function notifyTab(tabId: number, text: string): void {
  void chrome.tabs
    .sendMessage(tabId, { type: 'chatcurso:toast', text } satisfies RuntimeMessage)
    .catch(() => {})
}

/** Works on every page, including ones we cannot inject into. */
async function flashBadge(text: string): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({ color: '#e5b567' })
  await chrome.action.setBadgeText({ text })
  setTimeout(() => void chrome.action.setBadgeText({ text: '' }), 1400)
}
