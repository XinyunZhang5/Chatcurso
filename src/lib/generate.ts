import { modelById, type Settings } from './settings'
import type { CardKind, Message } from './types'

/**
 * The only file in the project that talks to a network.
 *
 * It is loaded through a dynamic import so the SDK lands in its own chunk: the
 * extension's base bundle stays free of `fetch` and the no-network claim in the
 * README remains checkable with a grep. Nothing here runs unless you have put
 * in your own API key and granted the optional host permission.
 */

export interface GeneratedCard {
  kind: CardKind
  front: string
  back: string
  tags: string[]
}

export interface GenerateResult {
  cards: GeneratedCard[]
  /** True when the thread was long enough that only part of it was sent. */
  truncated: boolean
  model: string
}

/**
 * Threads can run very long, and the reader pays per token. Sending the tail is
 * the right half to keep: later turns are usually where a thread has arrived at
 * something worth remembering.
 */
const MAX_TRANSCRIPT_CHARS = 40_000

const SYSTEM = `You write spaced-repetition cards from a transcript of someone's conversation with an AI assistant.

Write cards that test understanding the reader would want in a month, not trivia about the conversation. Never write a card whose answer is only recoverable from the transcript's phrasing; the reader will see the card with no context around it.

Two kinds are available:
- "qa": a question on the front, its answer on the back. Prefer these for ideas and explanations.
- "cloze": the front is one sentence with the words to recall wrapped in double braces, like "Ease starts at {{2.5}}." The back is just the hidden words. Prefer these for exact values, names, and terms.

Keep each side short enough to read at a glance. One idea per card; split anything that needs "and" to hold together. Skip pleasantries, meta-discussion about the conversation, and anything the reader clearly already knew.`

const CARD_SCHEMA = {
  type: 'object',
  properties: {
    cards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['qa', 'cloze'] },
          front: { type: 'string' },
          back: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['kind', 'front', 'back', 'tags'],
        additionalProperties: false,
      },
    },
  },
  required: ['cards'],
  additionalProperties: false,
} as const

export class GenerationError extends Error {
  constructor(
    message: string,
    /** True when trying again unchanged might work. */
    readonly retryable = false,
  ) {
    super(message)
    this.name = 'GenerationError'
  }
}

export async function generateCards(
  settings: Settings,
  input: { title: string; messages: Message[] },
): Promise<GenerateResult> {
  if (!settings.apiKey.trim()) {
    throw new GenerationError('Add your API key in Settings first.')
  }

  const model = modelById(settings.modelId)
  const { transcript, truncated } = buildTranscript(input.title, input.messages)

  // Loaded here, not at module scope: this keeps the SDK out of every other
  // surface's bundle and out of the extension's default code path entirely.
  const { default: Anthropic } = await import('@anthropic-ai/sdk')

  const client = new Anthropic({
    apiKey: settings.apiKey,
    // The extension runs on a browser origin. The header is the API's
    // acknowledgement that the key is deliberately client-side, which it is:
    // there is no server here to hold it instead.
    dangerouslyAllowBrowser: true,
    defaultHeaders: { 'anthropic-dangerous-direct-browser-access': 'true' },
    maxRetries: 2,
  })

  const params: Record<string, unknown> = {
    model: model.id,
    max_tokens: 16_000,
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: `Write up to ${settings.cardCount} cards from this thread.\n\n${transcript}`,
      },
    ],
    output_config: {
      format: { type: 'json_schema', schema: CARD_SCHEMA },
      // Extraction from text the reader already has, on their own budget.
      // Medium is the balance point; the task is not reasoning-heavy.
      ...(model.effort ? { effort: 'medium' } : {}),
    },
  }

  // A captured thread can easily be about security research, which is exactly
  // the sort of content a classifier may decline. Fallbacks turn that into a
  // slightly different answer rather than a dead end.
  if (model.fallback) {
    params.betas = ['server-side-fallback-2026-07-01']
    params.fallbacks = 'default'
  }

  let response: Awaited<ReturnType<typeof client.beta.messages.create>>
  try {
    // The SDK's typings trail the newer request fields (`fallbacks`, and the
    // `format` shape inside output_config), so the params are assembled as a
    // plain object and cast at the boundary. The runtime accepts them.
    response = await client.beta.messages.create(
      params as unknown as Parameters<typeof client.beta.messages.create>[0],
    )
  } catch (err: unknown) {
    throw describe(Anthropic, err)
  }

  if ('stop_reason' in response && response.stop_reason === 'refusal') {
    throw new GenerationError(
      'The model declined to write cards for this thread. Nothing was saved.',
    )
  }
  if ('stop_reason' in response && response.stop_reason === 'max_tokens') {
    throw new GenerationError('The reply was cut short. Try asking for fewer cards.', true)
  }

  const text = 'content' in response ? extractText(response.content) : ''
  return { cards: parseCards(text), truncated, model: model.label }
}

// ---------------------------------------------------------------- plumbing --

/** Exported for tests; not part of the module's intended surface. */
export function buildTranscript(
  title: string,
  messages: Message[],
): { transcript: string; truncated: boolean } {
  const lines = [...messages]
    .sort((a, b) => a.seq - b.seq)
    // Markdown, so a formula reaches the model as TeX rather than as the
    // flattened text search runs on.
    .map((m) => `${m.role === 'user' ? 'Asked' : 'Answered'}: ${m.md || m.text}`)

  const full = `Thread: ${title}\n\n${lines.join('\n\n')}`
  if (full.length <= MAX_TRANSCRIPT_CHARS) return { transcript: full, truncated: false }

  return {
    transcript: `Thread: ${title}\n\n[earlier turns omitted]\n\n${full.slice(-MAX_TRANSCRIPT_CHARS)}`,
    truncated: true,
  }
}

function extractText(content: unknown): string {
  if (!Array.isArray(content)) return ''
  return content
    .filter(
      (block): block is { type: 'text'; text: string } =>
        typeof block === 'object' &&
        block !== null &&
        (block as { type?: string }).type === 'text',
    )
    .map((block) => block.text)
    .join('')
}

/** Exported for tests; not part of the module's intended surface. */
export function parseCards(text: string): GeneratedCard[] {
  if (!text.trim()) {
    throw new GenerationError('The model returned nothing usable.', true)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new GenerationError('The model returned something that was not valid JSON.', true)
  }

  const raw = (parsed as { cards?: unknown }).cards
  if (!Array.isArray(raw)) {
    throw new GenerationError('The model returned no cards.', true)
  }

  // Validate rather than trust: a schema is a strong constraint, not a promise.
  const cards = raw.flatMap((item): GeneratedCard[] => {
    const card = item as Partial<GeneratedCard>
    const kind: CardKind = card.kind === 'cloze' ? 'cloze' : 'qa'
    const front = typeof card.front === 'string' ? card.front.trim() : ''
    const back = typeof card.back === 'string' ? card.back.trim() : ''
    if (!front) return []
    if (kind === 'qa' && !back) return []
    if (kind === 'cloze' && !front.includes('{{')) return []

    return [
      {
        kind,
        front,
        back,
        tags: Array.isArray(card.tags)
          ? card.tags.filter((t): t is string => typeof t === 'string')
          : [],
      },
    ]
  })

  if (!cards.length) {
    throw new GenerationError('Nothing in that thread turned into a usable card.')
  }
  return cards
}

/** Turns an SDK error into something worth showing a person. */
function describe(sdk: typeof import('@anthropic-ai/sdk').default, err: unknown): GenerationError {
  if (err instanceof sdk.AuthenticationError) {
    return new GenerationError('That API key was rejected. Check it in Settings.')
  }
  if (err instanceof sdk.PermissionDeniedError) {
    return new GenerationError('That key does not have access to the selected model.')
  }
  if (err instanceof sdk.NotFoundError) {
    return new GenerationError('The selected model is not available to this key.')
  }
  if (err instanceof sdk.RateLimitError) {
    return new GenerationError('Rate limited by the API. Try again shortly.', true)
  }
  if (err instanceof sdk.APIConnectionError) {
    return new GenerationError('Could not reach the API. Check your connection.', true)
  }
  if (err instanceof sdk.APIError) {
    return new GenerationError(`The API returned an error: ${err.message}`, err.status >= 500)
  }
  return new GenerationError(err instanceof Error ? err.message : 'Card generation failed.')
}
