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
  const voters = rec ? rec.counts.reduce((s, n) => s + Math.max(0, n), 0) : 0
  if (opts.length < 2) return null

  const voted = pcts != null

  return (
    <div className="space-y-1.5">
      {voted ? (
        <div className="space-y-1.5">
          {opts.map((label, i) => (
            <div key={`${debateId}-bar-${i}`}>
              <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px] font-black text-white">
                <span className="min-w-0">{label}</span>
                <span className="shrink-0 tabular-nums">{pcts[i]} %</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/15">
                <div
                  className={cn('h-full rounded-full bg-sky-300', rec?.picked === i && 'bg-white')}
                  style={{ width: `${pcts[i]}%` }}
                />
              </div>
            </div>
          ))}
          {voters > 0 ? (
            <p className="text-[10px] font-bold text-white/70">{voters} votant{voters > 1 ? 's' : ''}</p>
          ) : null}
        </div>
      ) : (
        <div className={cn('grid gap-1.5', opts.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
          {opts.map((label, i) => (
            <button
              key={`${debateId}-${i}`}
              type="button"
              onClick={() => {
                markGuestFirstAction()
                setRec(castDebateVote(debateId, i, opts.length))
              }}
              className={cn(
                'rounded-xl border border-white/20 bg-black/25 px-1.5 py-1.5 text-center font-black text-white/90 hover:bg-white/10',
                compact ? 'text-[10px] leading-tight' : 'text-[11px] sm:text-xs',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function debateVoteCount(debateId: string): number {
  const rec = readDebateVote(debateId)
  if (!rec) return 0
  return rec.counts.reduce((s, n) => s + Math.max(0, n), 0)
}
