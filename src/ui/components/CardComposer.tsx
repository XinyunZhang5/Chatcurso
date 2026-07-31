import { useState } from 'react'
import { Check, X } from '@phosphor-icons/react'
import { createCard } from '@/lib/store'
import { hasCloze, parseCloze } from '@/lib/sm2'
import type { CardKind, OriginType } from '@/lib/types'
import { TagEditor } from './primitives'

export interface CardDraft {
  kind: CardKind
  front: string
  back: string
  originType: OriginType
  originId: string
  tags: string[]
}

/**
 * Turns a captured message or clip into a review card.
 *
 * Two kinds, because they answer different questions. A question-and-answer
 * card is for "did I retain this idea"; a cloze card wraps a phrase in `{{ }}`
 * and is for "can I produce this exact term".
 */
export function CardComposer({
  draft,
  onClose,
  compact = false,
}: {
  draft: CardDraft
  onClose: () => void
  compact?: boolean
}) {
  const [kind, setKind] = useState<CardKind>(draft.kind)
  const [front, setFront] = useState(draft.front)
  const [back, setBack] = useState(draft.back)
  const [tags, setTags] = useState(draft.tags)
  const [saving, setSaving] = useState(false)

  const clozeReady = kind === 'cloze' && hasCloze(front)
  const valid = kind === 'qa' ? front.trim() && back.trim() : clozeReady

  const save = () => {
    if (!valid || saving) return
    setSaving(true)
    void createCard({
      kind,
      front: front.trim(),
      back: kind === 'cloze' ? parseCloze(front).answers.join(' / ') : back.trim(),
      originType: draft.originType,
      originId: draft.originId,
      tags,
    })
      .then(onClose)
      .finally(() => setSaving(false))
  }

  return (
    <div className="panel flex flex-col gap-3 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            className="pill"
            data-active={kind === 'qa'}
            onClick={() => setKind('qa')}
          >
            Question
          </button>
          <button
            type="button"
            className="pill"
            data-active={kind === 'cloze'}
            onClick={() => setKind('cloze')}
          >
            Fill the blank
          </button>
        </div>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Cancel" onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      {kind === 'qa' ? (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-muted">Front</span>
            <textarea
              className="field resize-y"
              rows={compact ? 2 : 3}
              value={front}
              placeholder="What are you testing yourself on?"
              onChange={(e) => setFront(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-muted">Back</span>
            <textarea
              className="field resize-y"
              rows={compact ? 3 : 5}
              value={back}
              placeholder="The answer you want to recall."
              onChange={(e) => setBack(e.target.value)}
            />
          </label>
        </>
      ) : (
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold text-muted">
            Wrap the words to hide in double braces
          </span>
          <textarea
            className="field resize-y font-mono text-[12.5px]"
            rows={compact ? 4 : 6}
            value={front}
            placeholder="SM-2 raises the interval by the {{ease factor}} after each success."
            onChange={(e) => setFront(e.target.value)}
          />
          {front.trim() && !clozeReady && (
            <span className="text-[11px] text-danger">
              Nothing is hidden yet. Put double braces around the part you want to recall.
            </span>
          )}
        </label>
      )}

      <TagEditor tags={tags} onChange={setTags} />

      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" disabled={!valid || saving} onClick={save}>
          <Check size={14} weight="bold" />
          Save card
        </button>
      </div>
    </div>
  )
}
