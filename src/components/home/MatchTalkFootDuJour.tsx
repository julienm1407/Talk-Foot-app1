import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Match } from '../../types/match'
import { useLiveEncartSimulation } from '../../hooks/useLiveEncartSimulation'
import { useLiveMatchClockLabel } from '../../hooks/useLiveMatchClockLabel'
import { useAppearance } from '../../contexts/AppearanceContext'
import { cn } from '../../utils/cn'
import { MatchTeamCrest } from '../brand/MatchTeamCrest'
import { CompetitionMark } from '../brand/CompetitionMark'
import { hubTeamLabel } from '../../utils/teamCardLabel'
import { talkFootCompKickoff } from '../../utils/talkFootMatchWhen'
import { formatKickoffCountdown, kickoffCountdownParts } from '../../utils/kickoffCountdown'

function CountdownCells({
  kickoffAt,
  nowMs,
  light,
}: {
  kickoffAt: string
  nowMs: number
  light: boolean
}) {
  const p = kickoffCountdownParts(kickoffAt, nowMs)
  const cells =
    p.days > 0
      ? [
          [p.days, 'j'],
          [p.hours, 'h'],
          [p.minutes, 'min'],
          [p.seconds, 's'],
        ]
      : [
          [p.hours, 'h'],
          [p.minutes, 'min'],
          [p.seconds, 's'],
        ]
  return (
    <div className="mt-3 flex flex-wrap items-end justify-center gap-2 sm:gap-3" aria-label={`Coup d’envoi dans ${formatKickoffCountdown(p)}`}>
      {cells.map(([n, unit]) => (
        <div
          key={String(unit)}
          className={cn(
            'min-w-[3.25rem] rounded-2xl border px-2 py-2 text-center sm:min-w-[4rem] sm:px-3',
            light ? 'border-tf-dark/10 bg-white' : 'border-white/15 bg-black/35',
          )}
        >
          <p
            className={cn(
              'font-display text-2xl font-black tabular-nums leading-none sm:text-4xl',
              light ? 'text-[#0a223a]' : 'text-white',
            )}
          >
            {String(n).padStart(2, '0')}
          </p>
          <p
            className={cn(
              'mt-1 text-[9px] font-black uppercase tracking-[0.16em]',
              light ? 'text-[#3d5670]' : 'text-sky-200/80',
            )}
          >
            {unit}
          </p>
        </div>
      ))}
    </div>
  )
}

/** Gros bloc pleine largeur — club de cœur, puis affiche du jour / de la semaine. */
export function MatchTalkFootDuJour({
  match,
  className,
}: {
  match: Match
  className?: string
}) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const simulation = useLiveEncartSimulation(match)
  const live = match.status === 'live'
  const finished = match.status === 'finished'
  const upcoming = match.status === 'upcoming'
  const clockLabel = useLiveMatchClockLabel(match)
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (!upcoming) return
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [upcoming])

  const scoreHome = match.score?.home ?? simulation?.score?.home ?? 0
  const scoreAway = match.score?.away ?? simulation?.score?.away ?? 0
  const tribuneTo = `/channel/${match.id}`

  const phaseLabel = useMemo(() => {
    if (live) return 'En direct'
    if (finished) return 'Terminé'
    return 'Prochain match'
  }, [live, finished])

  const homeShort = hubTeamLabel(match.home)
  const awayShort = hubTeamLabel(match.away)

  return (
    <Link
      to={tribuneTo}
      className={cn(
        'relative block min-w-0 overflow-hidden rounded-[1.75rem] border shadow-[0_18px_50px_rgba(2,12,28,0.35)] outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60',
        L ? 'border-tf-dark/10 shadow-[0_12px_28px_rgba(11,41,69,0.08)]' : 'border-white/12',
        className,
      )}
      aria-labelledby="tf-prochain-match-heading"
    >
      <div
        className={cn(
          'pointer-events-none absolute inset-0',
          L
            ? 'bg-gradient-to-br from-white via-[#f4f8fc] to-[#e7eef6]'
            : 'bg-gradient-to-br from-[#071a32] via-[#0a2744] to-[#041018]',
        )}
        aria-hidden
      />
      <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-tf-cta/25 blur-3xl" aria-hidden />
      <div className="relative z-[1] px-4 py-5 sm:px-6 sm:py-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p
            className={cn(
              'flex min-w-0 items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em]',
              L ? 'text-[#3d5670]' : 'text-sky-200/85',
            )}
          >
            <CompetitionMark competitionId={match.competition.id} size={22} />
            <span className="min-w-0">{match.competition.name}</span>
          </p>
          <span
            className={cn(
              'rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wide',
              live
                ? 'border-rose-400/50 bg-rose-500/25 text-rose-100'
                : finished
                  ? L
                    ? 'border-tf-dark/10 bg-white text-[#0a223a]'
                    : 'border-white/20 bg-white/10 text-sky-100'
                  : L
                    ? 'border-sky-300 bg-sky-50 text-sky-900'
                    : 'border-sky-400/40 bg-sky-500/20 text-sky-50',
            )}
          >
            {live ? 'EN DIRECT' : phaseLabel}
          </span>
        </div>

        <h2 id="tf-prochain-match-heading" className="sr-only">
          {match.home.name} contre {match.away.name}
        </h2>

        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          <div className="flex min-w-0 flex-col items-center gap-2 text-center">
            <MatchTeamCrest
              team={match.home}
              competitionId={match.competition.id}
              size={72}
              clickable={false}
            />
            <p
              className={cn(
                'w-full font-display text-sm font-black leading-tight sm:text-lg',
                L ? 'text-[#0a223a]' : 'text-white',
              )}
            >
              {homeShort}
            </p>
          </div>
          <div className="px-1 text-center">
            {live || finished ? (
              <p
                className={cn(
                  'font-display text-4xl font-black tabular-nums sm:text-5xl',
                  L ? 'text-[#0a223a]' : 'text-white',
                )}
              >
                {scoreHome}
                <span className={cn('mx-1.5 text-2xl font-black sm:text-3xl', L ? 'text-[#0a223a]/40' : 'text-white/45')}>
                  –
                </span>
                {scoreAway}
              </p>
            ) : (
              <p className={cn('font-display text-lg font-black sm:text-xl', L ? 'text-[#3d5670]' : 'text-white/70')}>
                VS
              </p>
            )}
            {live ? (
              <p className={cn('mt-1 text-sm font-black tabular-nums', L ? 'text-rose-700' : 'text-rose-200')}>
                {clockLabel}
              </p>
            ) : (
              <p className={cn('mt-1 text-[11px] font-bold tracking-wide', L ? 'text-[#0a223a]' : 'text-sky-200/80')}>
                {talkFootCompKickoff(match.kickoffAt)}
              </p>
            )}
          </div>
          <div className="flex min-w-0 flex-col items-center gap-2 text-center">
            <MatchTeamCrest
              team={match.away}
              competitionId={match.competition.id}
              size={72}
              clickable={false}
            />
            <p
              className={cn(
                'w-full font-display text-sm font-black leading-tight sm:text-lg',
                L ? 'text-[#0a223a]' : 'text-white',
              )}
            >
              {awayShort}
            </p>
          </div>
        </div>

        {upcoming ? <CountdownCells kickoffAt={match.kickoffAt} nowMs={nowMs} light={L} /> : null}

        <div className="mt-5 flex justify-center">
          <span
            className={cn(
              'inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-tf-cta px-5 text-sm font-black text-white shadow-tf-cta sm:w-auto sm:min-w-[16rem]',
            )}
          >
            {finished ? 'Voir le récap' : live ? 'Entrer dans la tribune' : 'Rejoindre la tribune'}
          </span>
        </div>
      </div>
    </Link>
  )
}
