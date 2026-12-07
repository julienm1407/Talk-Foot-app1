import { useMemo, useState } from 'react'
import { cn } from '../../utils/cn'
import { castDebateVote, readDebateVote, votePercents } from '../../utils/debateVotes'
import { markGuestFirstAction } from '../../utils/guestFirstAction'

export function DebateQuickVote({
  debateId,
  choices,
  compact = false,
}: {
  debateId: string
  choices: string[]
  compact?: boolean
}) {
  const opts = choices.map((c) => c.trim()).filter(Boolean).slice(0, 3)
  const [rec, setRec] = useState(() => readDebateVote(debateId))
  const pcts = useMemo(() => (rec ? votePercents(rec.counts) : null), [rec])
  if (opts.length < 2) return null

  return (
    <div className={cn('grid gap-1.5', opts.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
      {opts.map((label, i) => {
        const picked = rec?.picked === i
        const show = pcts != null
        return (
          <button
            key={`${debateId}-${i}`}
            type="button"
            onClick={() => {
              markGuestFirstAction()
              setRec(castDebateVote(debateId, i, opts.length))
            }}
            className={cn(
              'rounded-xl border px-1.5 py-1.5 text-center font-black transition',
              compact ? 'text-[10px] leading-tight' : 'text-[11px] sm:text-xs',
              picked
                ? 'border-white/70 bg-white/20 text-white'
                : 'border-white/20 bg-black/25 text-white/90 hover:bg-white/10',
            )}
          >
            <span className="block truncate">{label}</span>
            {show ? <span className="mt-0.5 block tabular-nums text-white/80">{pcts[i]} %</span> : null}
          </button>
        )
      })}
    </div>
  )
}
