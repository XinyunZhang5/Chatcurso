import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { db } from '@/lib/db'
import { addClip, createCard, ingestConversation } from '@/lib/store'
import { bootTheme } from '../ui/hooks'
import '../ui/theme.css'
import { Notebook } from '../ui/app/Notebook'

/**
 * Design harness. Not part of the shipped extension.
 *
 * Built only when CHATCURSO_PREVIEW=1, this renders the notebook in a plain tab
 * with sample data so the UI can be iterated on without reloading the extension
 * and re-capturing real conversations. The chrome.* surface is stubbed to the
 * few calls the UI actually makes.
 */

interface ChromeStub {
  runtime: {
    onMessage: { addListener: () => void; removeListener: () => void }
    sendMessage: () => Promise<void>
    getURL: (path: string) => string
  }
  storage: { local: { get: () => Promise<Record<string, unknown>>; set: () => Promise<void> } }
  tabs: {
    query: () => Promise<unknown[]>
    create: () => Promise<void>
    update: () => Promise<void>
    sendMessage: () => Promise<void>
  }
}

const stub: ChromeStub = {
  runtime: {
    onMessage: { addListener: () => {}, removeListener: () => {} },
    sendMessage: async () => {},
    getURL: (path) => path,
  },
  storage: {
    local: {
      // Pretend the legacy import already ran, so the harness never touches it.
      get: async () => ({ chatcurso_migrated_v1: 1 }),
      set: async () => {},
    },
  },
  tabs: {
    query: async () => [],
    create: async () => {},
    update: async () => {},
    sendMessage: async () => {},
  },
}

;(globalThis as unknown as { chrome: ChromeStub }).chrome = stub

const HOUR = 3_600_000
const DAY = 24 * HOUR

async function seed(): Promise<void> {
  if ((await db.conversations.count()) > 0) return

  await ingestConversation({
    source: 'claude',
    externalId: 'sample-spaced-repetition',
    title: 'Why SM-2 keeps working',
    url: 'https://claude.ai/chat/sample-spaced-repetition',
    turns: [
      {
        role: 'user',
        seq: 0,
        externalId: 'q1',
        text: 'SM-2 is from 1987 and every app still ships some version of it. What is it actually doing that newer schedulers do not improve on?',
      },
      {
        role: 'assistant',
        seq: 1,
        externalId: 'a1',
        text: 'SM-2 keeps two numbers per card: an interval and an ease factor. Grade a card well and the interval is multiplied by the ease; grade it badly and the interval collapses while the ease drops a notch.\n\nThat is the whole model, and its strength is that it needs no data about anyone but you. Newer schedulers like FSRS fit a memory model across millions of reviews and do measurably better on retention per minute studied. They also need that corpus to exist, and they need telemetry to keep it current.\n\nFor a notebook that never talks to a server, SM-2 is not a compromise. It is the design that matches the constraint.',
      },
      {
        role: 'user',
        seq: 2,
        externalId: 'q2',
        text: 'What ease factor should a new card start at, and what is the floor?',
      },
      {
        role: 'assistant',
        seq: 3,
        externalId: 'a2',
        text: 'Start at 2.5 and floor it at 1.3. Below 1.3 the interval barely grows, which means the card comes back forever; at that point the card is badly written rather than badly remembered, and the fix is to rewrite it into something smaller.',
      },
    ],
  })

  await ingestConversation({
    source: 'chatgpt',
    externalId: 'sample-indexeddb',
    title: 'IndexedDB multiEntry indexes for search',
    url: 'https://chatgpt.com/c/sample-indexeddb',
    turns: [
      {
        role: 'user',
        seq: 0,
        externalId: 'q3',
        text: 'How do I do full text search in IndexedDB without pulling every record into memory?',
      },
      {
        role: 'assistant',
        seq: 1,
        externalId: 'a3',
        text: 'Store a keyword array on each record and declare it as a multiEntry index. IndexedDB then indexes every element of the array separately, so a lookup by one keyword returns primary keys without touching the record bodies.\n\nFor AND semantics, look each query token up separately and intersect the key sets, then fetch only the survivors. The cost scales with the number of matches rather than the size of the store.\n\nThe part people miss: CJK text has no word boundaries, so a unigram index matches far too much. Index bigrams alongside unigrams and the precision problem mostly goes away.',
      },
    ],
  })

  await addClip({
    text: 'A note you never revisit is not a note, it is a receipt. The value is in the return trip.',
    pageTitle: 'On keeping a commonplace book',
    url: 'https://example.com/commonplace',
    tags: ['note-taking'],
  })

  await addClip({
    text: 'Spacing effect: information is retained better when study sessions are spread out rather than massed together, an effect first measured by Ebbinghaus in 1885.',
    pageTitle: 'Spacing effect',
    url: 'https://en.wikipedia.org/wiki/Spacing_effect',
    tags: ['memory', 'note-taking'],
  })

  await createCard({
    kind: 'qa',
    front: 'What two numbers does SM-2 track per card?',
    back: 'The current interval and the ease factor.',
    originType: 'manual',
    originId: '',
    tags: ['memory'],
  })

  await createCard({
    kind: 'cloze',
    front: 'A new card starts at an ease factor of {{2.5}} and can never drop below {{1.3}}.',
    back: '2.5 / 1.3',
    originType: 'manual',
    originId: '',
    tags: ['memory'],
  })

  await createCard({
    kind: 'qa',
    front: 'Why index CJK bigrams and not just single characters?',
    back: 'Single characters match far too many documents. Bigrams restore precision without needing a word segmenter.',
    originType: 'manual',
    originId: '',
    tags: ['search'],
  })

  // Backdate one thread so the list shows a real spread of times.
  await db.conversations.update('chatgpt:sample-indexeddb', {
    updatedAt: Date.now() - 3 * DAY,
    createdAt: Date.now() - 3 * DAY,
  })
}

bootTheme()

// Render first, seed after: the notebook subscribes to database changes, so it
// fills in on its own. Blocking the first paint on IndexedDB would also make
// the harness unscreenshottable in headless Chrome.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Notebook />
  </StrictMode>,
)

void seed()
