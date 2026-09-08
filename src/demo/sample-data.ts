import { db } from '@/lib/db'
import { addClip, createCard, ingestConversation } from '@/lib/store'
import type { Role, SourceId } from '@/lib/types'

/**
 * The corpus the demo starts with.
 *
 * Written rather than generated, because a shop window full of "Lorem ipsum 1"
 * teaches a visitor nothing about whether the tool is worth installing. One
 * thread is in Chinese on purpose: it is the quickest way to show that search
 * handles a language with no spaces between words.
 */

const DAY = 86_400_000

export async function seedSampleData(): Promise<void> {
  // Idempotent: a reload should not stack duplicate threads.
  if ((await db.conversations.count()) > 0) return

  await ingestConversation({
    source: 'claude',
    externalId: 'demo-sm2',
    title: 'Why SM-2 keeps working',
    url: 'https://claude.ai/chat/demo-sm2',
    turns: [
      {
        role: 'user',
        seq: 0,
        externalId: 'sm2-q1',
        text: 'SM-2 is from 1987 and every flashcard app still ships some version of it. What is it doing that newer schedulers do not improve on?',
      },
      {
        role: 'assistant',
        seq: 1,
        externalId: 'sm2-a1',
        text: 'SM-2 keeps two numbers per card: an interval and an ease factor. Grade a card well and the interval is multiplied by the ease. Grade it badly and the interval collapses while the ease drops a notch.\n\nThat is the whole model, and its strength is that it needs no data about anyone except you. Newer schedulers such as FSRS fit a memory model across millions of reviews and do measurably better on retention per minute studied. They also need that corpus to exist, and telemetry to keep it current.\n\nSo the comparison depends on what you are optimising. If you are building a service, FSRS wins. If you are building something that has to work with the network off and never phone home, SM-2 is not a compromise. It is the design that matches the constraint.',
      },
      {
        role: 'user',
        seq: 2,
        externalId: 'sm2-q2',
        text: 'What should a new card start at, and where is the floor?',
      },
      {
        role: 'assistant',
        seq: 3,
        externalId: 'sm2-a2',
        text: 'Start the ease at 2.5 and floor it at 1.3.\n\nBelow 1.3 the interval barely grows, so the card returns forever and eats the session. When a card sinks that far the problem is usually the card, not your memory: it is asking for two things at once, or the answer is a paragraph. Rewrite it into something smaller rather than letting the scheduler grind on it.',
      },
    ],
  })

  await ingestConversation({
    source: 'chatgpt',
    externalId: 'demo-indexeddb',
    title: 'Full text search in IndexedDB',
    url: 'https://chatgpt.com/c/demo-indexeddb',
    turns: [
      {
        role: 'user',
        seq: 0,
        externalId: 'idb-q1',
        text: 'How do I search the full text of a few thousand records in IndexedDB without loading all of them into memory on every keystroke?',
      },
      {
        role: 'assistant',
        seq: 1,
        externalId: 'idb-a1',
        text: 'Store a keyword array on each record and declare it as a multiEntry index. IndexedDB indexes every element of the array separately, so looking up one keyword returns primary keys without touching a single record body.\n\nFor AND semantics, look each query token up on its own and intersect the resulting key sets, then fetch only the survivors. Cost then scales with the number of matches rather than the size of the store.\n\nOne detail people miss: this works because the index is built at write time. You pay once when the record is saved, not once per query.',
      },
      {
        role: 'user',
        seq: 2,
        externalId: 'idb-q2',
        text: 'Does that hold up for Chinese, where there are no spaces to split on?',
      },
      {
        role: 'assistant',
        seq: 3,
        externalId: 'idb-a2',
        text: 'Not if you index single characters. A query for a two-character word would match every document containing either character, which in practice is most of them.\n\nIndex bigrams alongside unigrams. Then a query is intersected on the bigrams, and adjacency does the work a word segmenter would have done. It costs more index entries per record and needs no dictionary, no model, and no language detection.',
      },
    ],
  })

  await ingestConversation({
    source: 'gemini',
    externalId: 'demo-retrieval',
    title: '主动回忆为什么比重读有效',
    url: 'https://gemini.google.com/app/demo-retrieval',
    turns: [
      {
        role: 'user',
        seq: 0,
        externalId: 'cn-q1',
        text: '我看书的时候习惯反复重读划线的部分,但总觉得考的时候还是想不起来。主动回忆到底强在哪?',
      },
      {
        role: 'assistant',
        seq: 1,
        externalId: 'cn-a1',
        text: '重读带来的是熟悉感,不是提取能力。你再看一遍的时候,答案就在眼前,大脑没有做任何检索工作,所以那条通路没有被加强。等到需要凭空想起来的时候,你练的东西用不上。\n\n主动回忆反过来:先合上书,逼自己把答案说出来,失败了再去核对。这个过程本身就在改写记忆,提取一次的效果比多看几遍都强。\n\n配合间隔重复效果更好。间隔让你每次回忆都恰好处在快要忘记的边缘,那正是提取代价最高、也最能加固记忆的时刻。',
      },
      {
        role: 'user',
        seq: 2,
        externalId: 'cn-q2',
        text: '那划线和做笔记是不是就没用了?',
      },
      {
        role: 'assistant',
        seq: 3,
        externalId: 'cn-a2',
        text: '有用,但要看你把它当成什么。划线如果只是标记"这段重要",那它的价值在于帮你以后回到这里,而不在于划的动作本身。\n\n真正有效的用法是把划下来的内容改写成问题。原文摆在那里你永远答得出来,改成一个需要你自己填空的形式,它才开始产生复习价值。',
      },
    ],
  })

  await addClip({
    text: 'A note you never revisit is not a note, it is a receipt. The value was always in the return trip.',
    pageTitle: 'On keeping a commonplace book',
    url: 'https://example.com/commonplace',
    tags: ['note-taking'],
  })

  await addClip({
    text: 'The spacing effect: information is retained better when study is spread across sessions rather than massed into one. First measured by Ebbinghaus in 1885, and one of the most reliably reproduced findings in the field.',
    pageTitle: 'Spacing effect',
    url: 'https://en.wikipedia.org/wiki/Spacing_effect',
    tags: ['memory'],
  })

  await addClip({
    text: '提取练习的效果在延迟测验中最明显。学完立刻测,重读组和回忆组差别不大;隔一周再测,回忆组的保持率通常高出一截。',
    pageTitle: '提取练习与延迟测验',
    url: 'https://example.com/retrieval-practice',
    tags: ['memory', '中文'],
  })

  await createCard({
    kind: 'qa',
    front: 'What two numbers does SM-2 track for every card?',
    back: 'The current interval and the ease factor.',
    originType: 'manual',
    originId: '',
    tags: ['memory'],
  })

  await createCard({
    kind: 'cloze',
    front: 'A new card starts at an ease of {{2.5}} and can never fall below {{1.3}}.',
    back: '2.5 / 1.3',
    originType: 'manual',
    originId: '',
    tags: ['memory'],
  })

  await createCard({
    kind: 'qa',
    front: 'Why index CJK bigrams instead of single characters?',
    back: 'Single characters match nearly every document. Bigrams restore precision, and adjacency does the work a word segmenter would have done.',
    originType: 'manual',
    originId: '',
    tags: ['search'],
  })

  await createCard({
    kind: 'cloze',
    front: '重读带来的是{{熟悉感}},主动回忆练的是{{提取能力}}。',
    back: '熟悉感 / 提取能力',
    originType: 'manual',
    originId: '',
    tags: ['memory', '中文'],
  })

  await createCard({
    kind: 'qa',
    front: 'When does a multiEntry index earn its cost?',
    back: 'At write time. The index is built once when the record is saved, so queries never pay to scan record bodies.',
    originType: 'manual',
    originId: '',
    tags: ['search'],
  })

  // Spread the threads over the past week so the list shows real relative times.
  const now = Date.now()
  await db.conversations.update('chatgpt:demo-indexeddb', {
    createdAt: now - 3 * DAY,
    updatedAt: now - 3 * DAY,
  })
  await db.conversations.update('gemini:demo-retrieval', {
    createdAt: now - 6 * DAY,
    updatedAt: now - 6 * DAY,
  })
}

// ------------------------------------------------------- the scripted thread --

export interface ScriptedTurn {
  role: Role
  text: string
  /**
   * What the simulated page renders. The demo captures the turn back out of
   * that rendered DOM rather than reading this string, so the formula, the
   * list, and the code fence go through the same extraction the extension runs
   * on a real page.
   */
  md?: string
  externalId: string
}

/** Which real site the simulated page stands in for. */
export const MOCK_SITES: { id: SourceId; label: string }[] = [
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'claude', label: 'Claude' },
  { id: 'gemini', label: 'Gemini' },
]

export const MOCK_THREAD_ID = 'demo-live-capture'
export const MOCK_TITLE = 'Interleaving versus blocked practice'

/**
 * The conversation a visitor plays through in the simulated page. Paired turns:
 * pressing send reveals a question and then its reply, exactly as capture sees
 * them once streaming stops.
 */
export const SCRIPT: ScriptedTurn[][] = [
  [
    {
      role: 'user',
      externalId: 'live-q1',
      text: 'Is it better to drill one kind of problem until it sticks, or mix several kinds together in the same session?',
    },
    {
      role: 'assistant',
      externalId: 'live-a1',
      text: 'Mixing wins on the test and loses in the room. Blocked practice feels smoother while you are doing it, because once you know which method applies you stop having to choose. Interleaved practice feels worse for exactly the same reason: every problem makes you pick the method first.\n\nPicking the method is the skill the test actually measures, so the practice that feels harder is the one that transfers.',
    },
  ],
  [
    {
      role: 'user',
      externalId: 'live-q2',
      text: 'So how do I know whether a session went well, if feeling fluent is a bad signal?',
    },
    {
      role: 'assistant',
      externalId: 'live-a2',
      text: 'Judge a session by what you can retrieve a day later, not by how it felt at the time. The comfortable session and the productive session are frequently not the same session, and the gap between them is why fluency is such a persistent trap.\n\nA cheap check: at the end, close everything and write down what you learned from memory. Whatever you cannot produce is what the session did not actually teach you.',
    },
  ],
  [
    {
      role: 'user',
      externalId: 'live-q3',
      text: 'I have A = U diag(5, 1, 0) V^T. Which of the four fundamental subspaces can I read straight off that, and what is rank(A)?',
    },
    {
      role: 'assistant',
      externalId: 'live-a3',
      text: 'Everything you need is in the singular values. Rank is the number of non-zero singular values, so rank(A) = 2. The column space is spanned by u1 and u2, and the null space by v3.',
      md: `Everything you need is in the singular values, so pull those out first.

**Singular values:** \$\\sigma_1 = 5\$, \$\\sigma_2 = 1\$, \$\\sigma_3 = 0\$.

1. **Rank.** The rank is the number of non-zero singular values, so \$\\operatorname{rank}(A) = 2\$ and \$A\$ is singular.
2. **Column space.** \$\\operatorname{Col}(A) = \\operatorname{span}\\{u_1, u_2\\}\$ — the left singular vectors of the non-zero singular values. Anything \$A\$ can produce is orthogonal to \$u_3\$.
3. **Null space.** \$\\operatorname{Null}(A) = \\operatorname{span}\\{v_3\\}\$, because \$Av_3 = \\sigma_3 u_3 = 0\$.

In full, the decomposition acts on each right singular vector one at a time:

\$\$
A = \\sum_{i=1}^{3} \\sigma_i u_i v_i^{T}
\$\$

| | \$\\sigma_i\$ | contributes to |
| --- | --- | --- |
| \$i = 1\$ | 5 | \$\\operatorname{Col}(A)\$ |
| \$i = 2\$ | 1 | \$\\operatorname{Col}(A)\$ |
| \$i = 3\$ | 0 | \$\\operatorname{Null}(A)\$ |

So the rank-1 pieces with \$\\sigma_i = 0\$ are exactly the ones that fall out, which is also what makes the truncated SVD the best low-rank approximation.`,
    },
  ],
]
