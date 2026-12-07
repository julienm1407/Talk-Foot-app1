import { Link } from 'react-router-dom'
import { MatchTeamCrest } from '../brand/MatchTeamCrest'
import { MatchFavoriteButton } from '../fan/MatchFavoriteButton'
import { useAppearance } from '../../contexts/AppearanceContext'
import { useLiveMatchSalonStats } from '../../hooks/useLiveMatchSalonStats'
import type { Match } from '../../types/match'
import { cn } from '../../utils/cn'
import { formatKickoff, formatLiveMatchClock } from '../../utils/time'
import { formatSocialCount } from '../../utils/socialCountDisplay'
import { hubTeamLabel } from '../../utils/teamCardLabel'

export function CalendarMatchRow({
  match,
  favoriteClubIds,
}: {
  match: Match
  favoriteClubIds: string[]
}) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const stats = useLiveMatchSalonStats(match.id)
  const live = match.status === 'live'
  const finished = match.status === 'finished'
  const fav = favoriteClubIds.includes(match.home.id) || favoriteClubIds.includes(match.away.id)
  const people = stats?.participantsCount ?? 0
  const peopleLabel = formatSocialCount(people)
  const hot = people > 20 || (stats?.messagesCount ?? 0) >= 40
  const timeLabel = live
    ? formatLiveMatchClock(match.minute, match.liveClockPaused, match.liveInSecondHalf) || 'Live'
    : formatKickoff(match.kickoffAt)
  const homeScore = live || finished ? String(match.score?.home ?? 0) : ''
  const awayScore = live || finished ? String(match.score?.away ?? 0) : ''
  const nameCls = cn('min-w-0 flex-1 truncate text-[13px] font-black leading-tight', L ? 'text-tf-dark' : 'text-white')
  const scoreCls = cn(
    'w-6 shrink-0 text-right text-[13px] font-black tabular-nums',
    live ? 'text-rose-500' : L ? 'text-tf-dark' : 'text-white',
  )

  return (
    <Link
      to={`/channel/${match.id}`}
      className={cn(
        'flex min-h-[3.25rem] items-center gap-1.5 rounded-xl border px-2 py-1.5 outline-none transition',
        fav && (L ? 'border-sky-400/50 bg-sky-50' : 'border-sky-400/40 bg-sky-500/10'),
        !fav &&
          (L
            ? 'border-tf-dark/10 bg-white hover:border-tf-dark/20'
            : 'border-white/12 bg-white/[0.04] hover:border-white/22'),
        live && 'ring-1 ring-rose-500/40',
      )}
    >
      <span onClick={(e) => e.preventDefault()} onPointerDown={(e) => e.stopPropagation()} className="shrink-0">
        <MatchFavoriteButton matchId={match.id} compact light={L} />
      </span>
      <span
        className={cn(
          'w-11 shrink-0 self-center text-center text-[11px] font-black tabular-nums',
          live ? 'text-rose-500' : L ? 'text-tf-dark' : 'text-white',
        )}
      >
        {timeLabel}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <MatchTeamCrest team={match.home} competitionId={match.competition.id} size={20} />
          <span className={nameCls}>{hubTeamLabel(match.home)}</span>
          {homeScore ? <span className={scoreCls}>{homeScore}</span> : null}
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <MatchTeamCrest team={match.away} competitionId={match.competition.id} size={20} />
          <span className={nameCls}>{hubTeamLabel(match.away)}</span>
          {awayScore ? <span className={scoreCls}>{awayScore}</span> : null}
        </span>
      </span>
      <span className="flex w-11 shrink-0 flex-col items-end justify-center gap-0.5 self-center">
        {hot ? (
          <span className="text-center text-[9px] font-black leading-tight text-rose-400">🔥 ça chauffe</span>
        ) : null}
        <span className={cn('text-[11px] font-bold leading-none', L ? 'text-tf-dark/55' : 'text-sky-200/80')}>
          {peopleLabel ? `💬 ${peopleLabel}` : '💬'}
        </span>
      </span>
    </Link>
  )
}
