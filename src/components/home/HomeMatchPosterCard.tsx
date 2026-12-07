import { Link } from 'react-router-dom'
import type { Match } from '../../types/match'
import { cn } from '../../utils/cn'
import { MatchTeamCrest } from '../brand/MatchTeamCrest'
import { posterTeamLabel } from '../../utils/teamCardLabel'
import { formatKickoff, formatPosterDayLabel } from '../../utils/time'
import { themeForCompetition } from '../../data/competitionThemes'
import { CompetitionMark } from '../brand/CompetitionMark'
import { useLiveMatchClockLabel } from '../../hooks/useLiveMatchClockLabel'
import { useLiveMatchForClock } from '../../hooks/useLiveMatchForClock'
import { useAppearance } from '../../contexts/AppearanceContext'

const RAIL: Record<string, string> = {
  ucl: '#3b82f6',
  uel: '#f97316',
  uecl: '#22c55e',
  'ligue-1': '#38bdf8',
  'ligue-2': '#94a3b8',
  cdf: '#38bdf8',
  epl: '#a78bfa',
  laliga: '#f59e0b',
  'serie-a': '#60a5fa',
  bund: '#f43f5e',
  'wc-2026': '#f4c542',
}

function railColor(competitionId: string): string {
  return RAIL[competitionId] ?? themeForCompetition(competitionId)?.accent2 ?? '#64748b'
}

function competitionLabel(match: Match): string {
  const theme = themeForCompetition(match.competition.id)
  if (match.competition.id === 'uecl') return 'Conference League'
  return theme?.name || match.competition.name || match.competition.shortName
}

export function HomeMatchPosterCard({
  match,
  className,
  fullWidth = false,
}: {
  match: Match
  className?: string
  fullWidth?: boolean
}) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const live = match.status === 'live'
  const finished = match.status === 'finished'
  const clockMatch = useLiveMatchForClock(match) ?? match
  const clockLabel = useLiveMatchClockLabel(clockMatch)
  const homeLabel = posterTeamLabel(match.home)
  const awayLabel = posterTeamLabel(match.away)
  const rail = railColor(match.competition.id)
  const homeScore = match.score?.home
  const awayScore = match.score?.away
  const showScore = (live || finished) && homeScore != null && awayScore != null

  return (
    <Link
      to={`/channel/${match.id}`}
      className={cn(
        'relative flex flex-col overflow-hidden rounded-2xl border pl-3 pr-2.5 pt-2.5 pb-2 outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-sky-400/60',
        fullWidth ? 'w-full' : 'w-[205px] min-w-[205px] max-w-[205px]',
        L
          ? 'border-tf-dark/10 bg-white shadow-sm'
          : 'border-white/[0.08] bg-[#0b1a2e] shadow-[0_8px_24px_rgba(0,0,0,0.28)]',
        className,
      )}
      aria-label={`${homeLabel} contre ${awayLabel}`}
    >
      <span
        className="absolute inset-y-0 left-0 w-[3px] rounded-l-2xl"
        style={{ backgroundColor: rail }}
        aria-hidden
      />
      <p className="flex min-w-0 items-center gap-1.5">
        <CompetitionMark competitionId={match.competition.id} size={20} />
        <span
          className={cn(
            'min-w-0 text-[10px] font-semibold leading-tight',
            L ? 'text-tf-dark/45' : 'text-slate-400',
          )}
        >
          {competitionLabel(match)}
        </span>
      </p>

      <div className="mt-2.5 flex flex-col gap-2">
        <PosterTeamRow
          team={match.home}
          competitionId={match.competition.id}
          label={homeLabel}
          score={showScore ? homeScore : null}
          light={L}
        />
        <PosterTeamRow
          team={match.away}
          competitionId={match.competition.id}
          label={awayLabel}
          score={showScore ? awayScore : null}
          light={L}
        />
      </div>

      <div
        className={cn(
          'mt-2.5 flex items-center justify-between gap-2 border-t pt-1.5',
          L ? 'border-tf-dark/8' : 'border-white/[0.06]',
        )}
      >
        {live ? (
          <p className="text-[11px] font-black tabular-nums text-rose-400">🔴 {clockLabel || `${match.minute ?? 0}'`}</p>
        ) : finished ? (
          <p className={cn('text-[11px] font-bold', L ? 'text-tf-dark/50' : 'text-slate-400')}>Terminé</p>
        ) : (
          <p className={cn('min-w-0 text-[11px] leading-tight', L ? 'text-tf-dark' : 'text-white')}>
            <span className="font-black tabular-nums">{formatKickoff(match.kickoffAt)}</span>
            <span className={cn('font-semibold', L ? 'text-tf-dark/45' : 'text-slate-400')}>
              {' '}
              · {formatPosterDayLabel(match.kickoffAt)}
            </span>
          </p>
        )}
        <span className={cn('shrink-0 text-[10px] font-bold', L ? 'text-tf-dark/45' : 'text-slate-400')}>
          💬 Tribune
        </span>
      </div>
    </Link>
  )
}

function PosterTeamRow({
  team,
  competitionId,
  label,
  score,
  light,
}: {
  team: Match['home']
  competitionId: string
  label: string
  score: number | null
  light: boolean
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="inline-flex size-[22px] shrink-0 overflow-hidden rounded-full">
        <MatchTeamCrest team={team} competitionId={competitionId} size={22} clickable={false} />
      </span>
      <p
        className={cn(
          'min-w-0 flex-1 text-[13px] font-black leading-snug',
          light ? 'text-tf-dark' : 'text-white',
        )}
      >
        {label}
      </p>
      {score != null ? (
        <span className={cn('shrink-0 text-[13px] font-black tabular-nums', light ? 'text-tf-dark' : 'text-white')}>
          {score}
        </span>
      ) : null}
    </div>
  )
}
