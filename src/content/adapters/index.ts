import { detectSource } from '@/lib/sources'
import { chatgptAdapter } from './chatgpt'
import { claudeAdapter } from './claude'
import { geminiAdapter } from './gemini'
import type { SiteAdapter } from './types'

const ADAPTERS: Record<string, SiteAdapter> = {
  chatgpt: chatgptAdapter,
  claude: claudeAdapter,
  gemini: geminiAdapter,
}

export function adapterFor(url: string): SiteAdapter | null {
  const source = detectSource(url)
  return source ? (ADAPTERS[source] ?? null) : null
}

export type { RawTurn, SiteAdapter } from './types'
