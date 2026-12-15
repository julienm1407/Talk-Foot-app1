import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import type { TribunePollOption, TribunePollRow } from '../../lib/supabase/tribunePolls'
import { cn } from '../../utils/cn'
import { isPlausibleGoalScorerName } from '../../utils/liveFootballOdds'
import { PlayerNameLink } from '../player/PlayerNameLink'
import { getModalPortalRoot } from '../../utils/modalPortalRoot'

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

/** Liste d’options bornée (scroll interne) — évite de passer sous le composer. */
function ScrollablePollBody({
  children,
  light,
  className,
}: {
  children: ReactNode
  light: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'max-h-[min(42dvh,16.5rem)] overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]',
        className,
      )}
    >
      {children}
      <p className={cn('sticky bottom-0 pt-1 text-center text-[9px] font-semibold', light ? 'text-slate-400' : 'text-sky-200/55')}>
        Faire défiler pour voir tous les choix
      </p>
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

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  if (compact) {
    const portalTarget = typeof document !== 'undefined' ? getModalPortalRoot() ?? document.body : null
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
        {open && portalTarget
          ? createPortal(
              <div
                className="pointer-events-auto fixed inset-0 z-[2147482600] flex items-end justify-center p-3 pb-[max(5.5rem,calc(env(safe-area-inset-bottom,0px)+5.5rem))] sm:items-center"
                data-tf-modal="true"
                role="dialog"
                aria-modal="true"
                aria-label={poll.question}
              >
                <button
                  type="button"
                  className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
                  aria-label="Fermer le sondage"
                  onClick={() => setOpen(false)}
                />
                <div
                  className={cn(
                    'relative z-10 flex w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl',
                    'max-h-[min(58dvh,26rem)]',
                    light ? 'border-slate-200 bg-white text-slate-900' : 'border-white/15 bg-[#0b2440] text-sky-50',
                  )}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    className={cn(
                      'flex shrink-0 items-start justify-between gap-2 border-b px-3 py-2.5',
                      light ? 'border-slate-200' : 'border-white/10',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-wide opacity-70">Sondage</p>
                      <p className="text-[13px] font-black leading-snug">{poll.question}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black',
                        light ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-sky-100',
                      )}
                    >
                      Fermer
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2 [-webkit-overflow-scrolling:touch]">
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
                </div>
              </div>,
              portalTarget,
            )
          : null}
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
        <ScrollablePollBody light={light}>
          <PollOptions
            poll={poll}
            canVote={canVote}
            replay={isReplay}
            showResults={showResults}
            light={light}
            stacked
            onVote={handleVote}
          />
        </ScrollablePollBody>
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
