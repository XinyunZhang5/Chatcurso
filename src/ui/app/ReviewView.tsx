import { useCallback, useEffect, useState } from 'react'
import { ArrowsClockwise, CardsThree, Eye, PauseCircle, Trash } from '@phosphor-icons/react'
import { deleteCard, dueCards, recordReview, setCardSuspended } from '@/lib/store'
import { describeInterval, GRADE_LABEL, parseCloze, schedule } from '@/lib/sm2'
import type { Card, Grade } from '@/lib/types'
import { EmptyState, TagList } from '../components/primitives'
import { Markdown } from '../components/Markdown'

const GRADES: Grade[] = [0, 1, 2, 3]

/**
 * A review session.
 *
 * The queue is a snapshot taken when the session starts rather than a live
 * query. Grading a card changes what is due, and a queue that reshuffles under
 * you mid-session is disorienting; cards you answer wrong are pushed to the back
 * of this session instead.
 */
export function ReviewView() {
  const [queue, setQueue] = useState<Card[] | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [done, setDone] = useState(0)
  const [total, setTotal] = useState(0)

  const load = useCallback(() => {
    setRevealed(false)
    setDone(0)
    void dueCards(200).then((cards) => {
      setQueue(cards)
      setTotal(cards.length)
    })
  }, [])

  useEffect(load, [load])

  // Space reveals, then 1 to 4 grade. Keeping hands off the mouse is most of
  // what makes a review session bearable.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!queue?.length) return
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName)) return

      if (e.code === 'Space') {
        e.preventDefault()
        setRevealed(true)
        return
      }
      if (revealed && e.key >= '1' && e.key <= '4') {
        e.preventDefault()
        void grade((Number(e.key) - 1) as Grade)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const grade = async (value: Grade) => {
    const card = queue?.[0]
    if (!card) return

    const next = schedule(card, value)
    await recordReview(card, value, next)

    setQueue((prev) => {
      if (!prev) return prev
      const [head, ...rest] = prev
      // "Again" means it comes back before the session ends.
      return value === 0 ? [...rest, { ...head, ...next }] : rest
    })
    setDone((d) => d + (value === 0 ? 0 : 1))
    setRevealed(false)
  }

  if (!queue) return null

  const card = queue[0]

  if (!card) {
    return (
      <EmptyState
        icon={<CardsThree size={32} />}
        title={total ? 'Session finished' : 'Nothing due right now'}
        body={
          total
            ? `You reviewed ${total} ${total === 1 ? 'card' : 'cards'}. Come back when the next batch comes up.`
            : 'Cards you make from a thread or a clipping show up here when they come due. Scheduling runs on this machine, with no model and no network.'
        }
        action={
          <button type="button" className="btn" onClick={load}>
            <ArrowsClockwise size={14} />
            Check again
          </button>
        }
      />
    )
  }

  const cloze = card.kind === 'cloze' ? parseCloze(card.front) : null

  return (
    <div className="mx-auto flex h-full max-w-[70ch] flex-col gap-5 px-7 py-8">
      <div className="flex flex-none items-center gap-3">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-raised">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${total ? (done / total) * 100 : 0}%` }}
          />
        </div>
        <span className="font-mono text-[11.5px] text-faint">
          {done} / {total}
        </span>
      </div>

      <div className="panel flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 flex-col justify-center gap-5 px-6 py-8">
          <div className="text-[15px] text-ink">
            <Markdown source={cloze ? cloze.prompt : card.front} />
          </div>

          {revealed && (
            <div className="flex flex-col gap-3 border-t border-line pt-5">
              <span className="text-center text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
                Answer
              </span>
              <div className="text-accent">
                <Markdown source={card.back} />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-none items-center gap-1.5 border-t border-line px-3 py-2">
          <TagList tags={card.tags} />
          <button
            type="button"
            className="btn btn-ghost ml-auto"
            title="Stop scheduling this card"
            onClick={() => {
              void setCardSuspended(card.id, true)
              setQueue((prev) => prev?.slice(1) ?? prev)
              setRevealed(false)
            }}
          >
            <PauseCircle size={14} />
            Suspend
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              void deleteCard(card.id)
              setQueue((prev) => prev?.slice(1) ?? prev)
              setRevealed(false)
            }}
          >
            <Trash size={14} />
            Delete
          </button>
        </div>
      </div>

      {revealed ? (
        <div className="grid flex-none grid-cols-4 gap-2">
          {GRADES.map((value) => (
            <button
              key={value}
              type="button"
              className={value === 2 ? 'btn btn-primary flex-col py-2' : 'btn flex-col py-2'}
              onClick={() => void grade(value)}
            >
              <span>{GRADE_LABEL[value]}</span>
              <span className="font-mono text-[10.5px] opacity-70">
                {describeInterval(card, value)}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-primary flex-none py-2.5"
          onClick={() => setRevealed(true)}
        >
          <Eye size={15} />
          Show answer
        </button>
      )}

      <p className="flex-none text-center text-[11px] text-faint">
        Space reveals the answer. Keys 1 to 4 grade it.
      </p>
    </div>
  )
}
