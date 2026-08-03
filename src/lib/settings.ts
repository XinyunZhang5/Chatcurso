/**
 * Settings for the optional card-generation feature.
 *
 * Kept in chrome.storage.local rather than IndexedDB so the service worker can
 * read it without opening the database, and so it never lands in a backup file
 * you might share: `exportBackup` covers the notebook, not your API key.
 */

const KEY = 'chatcurso_settings'

export interface GenerationModel {
  id: string
  label: string
  /** Whether `output_config.effort` is accepted. Older tiers reject it. */
  effort: boolean
  /** Whether server-side refusal fallbacks are available. */
  fallback: boolean
  note: string
}

/**
 * Opus 5 is the default. This feature is billed to the reader's own key, so
 * cheaper tiers are offered rather than assumed.
 */
export const GENERATION_MODELS: GenerationModel[] = [
  {
    id: 'claude-opus-5',
    label: 'Opus 5',
    effort: true,
    fallback: true,
    note: 'Best cards, highest cost',
  },
  {
    id: 'claude-sonnet-5',
    label: 'Sonnet 5',
    effort: true,
    fallback: false,
    note: 'Close behind, cheaper',
  },
  {
    id: 'claude-haiku-4-5',
    label: 'Haiku 4.5',
    effort: false,
    fallback: false,
    note: 'Fastest and cheapest',
  },
]

export interface Settings {
  /** Empty means the feature is off; nothing is ever sent. */
  apiKey: string
  modelId: string
  /** How many cards to ask for per thread. */
  cardCount: number
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  modelId: GENERATION_MODELS[0].id,
  cardCount: 5,
}

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(KEY)
  const value = stored[KEY] as Partial<Settings> | undefined
  return {
    apiKey: typeof value?.apiKey === 'string' ? value.apiKey : DEFAULT_SETTINGS.apiKey,
    modelId: GENERATION_MODELS.some((m) => m.id === value?.modelId)
      ? value!.modelId!
      : DEFAULT_SETTINGS.modelId,
    cardCount:
      typeof value?.cardCount === 'number' && value.cardCount > 0 && value.cardCount <= 20
        ? value.cardCount
        : DEFAULT_SETTINGS.cardCount,
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [KEY]: settings })
}

export async function clearApiKey(): Promise<void> {
  const settings = await loadSettings()
  await saveSettings({ ...settings, apiKey: '' })
}

export function modelById(id: string): GenerationModel {
  return GENERATION_MODELS.find((m) => m.id === id) ?? GENERATION_MODELS[0]
}

// ------------------------------------------------------------- permissions --

/** Declared as optional, so a default install asks for no remote host at all. */
export const API_ORIGIN = 'https://api.anthropic.com/*'

export async function hasApiPermission(): Promise<boolean> {
  return chrome.permissions.contains({ origins: [API_ORIGIN] })
}

/** Must be called from a user gesture in a page context, not the worker. */
export async function requestApiPermission(): Promise<boolean> {
  return chrome.permissions.request({ origins: [API_ORIGIN] })
}

export async function revokeApiPermission(): Promise<void> {
  await chrome.permissions.remove({ origins: [API_ORIGIN] })
}
