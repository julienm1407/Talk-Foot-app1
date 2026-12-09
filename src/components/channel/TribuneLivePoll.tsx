import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { TribunePollOption, TribunePollRow } from '../../lib/supabase/tribunePolls'
import { cn } from '../../utils/cn'
import { isPlausibleGoalScorerName } from '../../utils/liveFootballOdds'
import { PlayerNameLink } from '../player/PlayerNameLink'

function pollChoices(poll: TribunePollRow): TribunePollOption[] {
  if (poll.kind !== 'motm') return poll.options
  const cleaned = poll.options.filter((opt) => isPlausibleGoalScorerName(opt.label))
  return cleaned.length >= 2 ? cleaned : poll.options
}

function PollOptions({
  poll,
  canVote,
  replay,
  showResults,
  light,
  onVote,
  stacked,
}: {
  poll: TribunePollRow
  canVote: boolean
  replay?: boolean
  showResults: boolean
  light: boolean
  onVote: (optionId: string) => void
  stacked: boolean
}) {
  const total = Object.values(poll.counts).reduce((a, b) => a + b, 0)
  const options = pollChoices(poll)
  return (
    <div className={cn(stacked ? 'space-y-1.5' : 'flex gap-1')}>
      {options.map((opt) => {
        const n = poll.counts[opt.id] ?? 0
        const pct = total > 0 ? Math.round((n / total) * 100) : 0
        const mine = poll.myOptionId === opt.id
        return (
          <button
            key={opt.id}
            type="button"
            disabled={!canVote || replay}
            onClick={() => {
              if (!canVote || replay || mine) return
              onVote(opt.id)
            }}
            className={cn(
              'relative overflow-hidden rounded-md border font-bold',
              stacked
                ? 'w-full px-3 py-2.5 text-left text-[13px] leading-snug'
                : 'min-w-0 flex-1 px-1 py-1 text-center text-[10px] leading-tight',
              light ? 'border-slate-200' : 'border-white/15',
              mine ? 'ring-1 ring-tf-cta' : '',
              !canVote || replay ? 'cursor-default' : 'hover:border-tf-cta/60',
            )}
          >
            {showResults ? (
              <span className="absolute inset-y-0 left-0 bg-tf-cta/25" style={{ width: `${pct}%` }} />
            ) : null}
            <span className={cn('relative z-10', stacked ? 'flex items-center justify-between gap-3' : 'block truncate')}>
              <span className={stacked ? 'min-w-0 break-words' : undefined}>
                {poll.kind === 'motm' ? (
                  <PlayerNameLink name={opt.label} className="decoration-white/30" />
                ) : (
                  opt.label
                )}
              </span>
              {showResults ? <span className={cn('shrink-0 opacity-80', stacked ? 'text-[12px]' : 'ml-0.5')}>{pct}%</span> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function TribuneLivePoll({
  poll,
  canVote,
  onVote,
  light,
  replay,
  compact,
}: {
  poll: TribunePollRow
  canVote: boolean
  onVote: (optionId: string) => void
  light: boolean
  replay?: boolean
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const voted = Boolean(poll.myOptionId)
  const isReplay = Boolean(replay)
  const showResults = voted || !canVote || isReplay
  const mine = pollChoices(poll).find((o) => o.id === poll.myOptionId) ?? poll.options.find((o) => o.id === poll.myOptionId)

  const handleVote = (id: string) => {
    onVote(id)
    setOpen(false)
  }

  if (compact) {
    return (
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'flex h-7 w-full min-w-0 items-center gap-1 rounded-full border px-2 text-left',
            light ? 'border-slate-200 bg-white/90' : 'border-[#3a6690]/50 bg-[#0c2339]/70',
          )}
        >
          <span className={cn('min-w-0 flex-1 truncate text-[10px] font-black', light ? 'text-slate-800' : 'text-sky-50')}>
            {mine ? `✓ ${mine.label}` : poll.question}
          </span>
          <span className={cn('shrink-0 text-[10px] font-black', light ? 'text-slate-400' : 'text-sky-200/70')} aria-hidden>
            {open ? '▴' : '▾'}
          </span>
        </button>
        {open ? (
          <div
            className={cn(
              'relative z-20 mt-1 rounded-lg border px-2 py-2 shadow-lg',
              light ? 'border-slate-200 bg-white text-slate-900' : 'border-white/15 bg-[#0b2440] text-sky-50',
            )}
          >
            <p className="mb-1.5 text-[11px] font-black leading-snug">{poll.question}</p>
            <PollOptions
              poll={poll}
              canVote={canVote}
              replay={isReplay}
              showResults={showResults}
              light={light}
              stacked
              onVote={handleVote}
            />
            {!canVote && !voted && !isReplay ? (
              <p className="mt-2 text-[10px] font-semibold text-sky-200/80">
                <Link to="/login" className="underline">
                  Compte pour voter
                </Link>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'mb-2 rounded-lg border px-2 py-1.5',
        light ? 'border-slate-200 bg-white/90' : 'border-[#3a6690]/50 bg-[#0c2339]/70',
      )}
    >
      <p className="text-[10px] font-black uppercase tracking-wide text-sky-100">
        {isReplay ? 'Sondage' : 'Sondage en cours'}
      </p>
      <p className={cn('mt-0.5 text-[12px] font-black', light ? 'text-slate-900' : 'text-sky-50')}>
        {poll.question}
      </p>
      <div className="mt-1.5">
        <PollOptions
          poll={poll}
          canVote={canVote}
          replay={isReplay}
          showResults={showResults}
          light={light}
          stacked
          onVote={handleVote}
        />
      </div>
      {!canVote && !voted && !isReplay ? (
        <p className="mt-1 text-[10px] font-semibold text-sky-200/80">
          Les résultats s’affichent après un vote.{' '}
          <Link to="/login" className="underline">
            Créer un compte pour voter
          </Link>
        </p>
      ) : null}
    </div>
  )
}

export function AdminTribunePollForm({
  light,
  onCreate,
}: {
  light: boolean
  onCreate: (question: string, options: TribunePollOption[]) => void
}) {
  const [q, setQ] = useState('')
  const [opts, setOpts] = useState('Oui, Non')
  return (
    <form
      className={cn(
        'mb-2 space-y-1 rounded-lg border px-2 py-1.5',
        light ? 'border-amber-200 bg-amber-50' : 'border-amber-400/30 bg-amber-950/30',
      )}
      onSubmit={(e) => {
        e.preventDefault()
        const options = opts
          .split(',')
          .map((s, i) => ({ id: `m${i}`, label: s.trim() }))
          .filter((o) => o.label)
        if (!q.trim() || options.length < 2) return
        onCreate(q.trim(), options)
        setQ('')
      }}
    >
      <p className="text-[10px] font-black uppercase tracking-wide text-amber-100">Sondage manuel (admin)</p>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Question"
        className="w-full rounded-md border border-white/20 bg-black/20 px-2 py-1 text-[11px]"
      />
      <input
        value={opts}
        onChange={(e) => setOpts(e.target.value)}
        placeholder="Options, séparées par des virgules"
        className="w-full rounded-md border border-white/20 bg-black/20 px-2 py-1 text-[11px]"
      />
      <button type="submit" className="rounded-full bg-tf-cta px-2 py-1 text-[10px] font-black text-white">
        Lancer
      </button>
    </form>
  )
}
