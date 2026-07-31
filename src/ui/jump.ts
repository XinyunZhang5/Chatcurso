import type { NotebookView, RuntimeMessage } from '@/lib/protocol'
import type { Conversation, Message } from '@/lib/types'

/**
 * Scrolls the browser to a captured message.
 *
 * If the active tab is already on that thread the content script just scrolls.
 * Otherwise the tab is navigated there first and the request is retried while
 * the SPA boots, because the content script is not listening until it does.
 */
export async function jumpToMessage(
  message: Pick<Message, 'externalId' | 'text'>,
  conversation?: Pick<Conversation, 'externalId' | 'url'>,
): Promise<boolean> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  if (!tab?.id) return false

  const request: RuntimeMessage = {
    type: 'chatcurso:navigate',
    messageExternalId: message.externalId,
    text: message.text,
  }

  const onThread = Boolean(
    conversation?.externalId && tab.url?.includes(conversation.externalId),
  )

  if (!onThread && conversation?.url) {
    await chrome.tabs.update(tab.id, { url: conversation.url })
    return retrySend(tab.id, request, 12)
  }

  return retrySend(tab.id, request, 3)
}

async function retrySend(
  tabId: number,
  request: RuntimeMessage,
  attempts: number,
): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      const response = (await chrome.tabs.sendMessage(tabId, request)) as
        | { found?: boolean }
        | undefined
      if (response?.found) return true
    } catch {
      // Content script not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 450))
  }
  return false
}

export async function openNotebook(view?: NotebookView): Promise<void> {
  await chrome.runtime.sendMessage({
    type: 'chatcurso:open-notebook',
    view,
  } satisfies RuntimeMessage)
}
