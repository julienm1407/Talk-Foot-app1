import { Link } from 'react-router-dom'
import { MatchTeamCrest } from '../brand/MatchTeamCrest'
import { CompetitionMark } from '../brand/CompetitionMark'
import { useAppearance } from '../../contexts/AppearanceContext'
import { useLiveMatchSalonStats } from '../../hooks/useLiveMatchSalonStats'
import type { Match } from '../../types/match'
import { cn } from '../../utils/cn'
import { formatKickoff, formatLiveMatchClock } from '../../utils/time'
import { formatSocialCount } from '../../utils/socialCountDisplay'
import { hubTeamLabel } from '../../utils/teamCardLabel'
import { formatMatchDateLine } from '../../utils/talkFootMatchWhen'
import { competitionFullName, compactJourneeLabel } from '../../utils/competitionRoundLabel'

export function CalendarMatchRow({
  match,
  favoriteClubIds,
  highlightClubId,
  resultBadge,
  showCompMeta = true,
}: {
  match: Match
  favoriteClubIds: string[]
  highlightClubId?: string
  resultBadge?: 'V' | 'N' | 'D' | null
  showCompMeta?: boolean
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
  const minuteLabel =
    formatLiveMatchClock(match.minute, match.liveClockPaused, match.liveInSecondHalf) || 'Live'
  const homeScore = live || finished ? String(match.score?.home ?? 0) : ''
  const awayScore = live || finished ? String(match.score?.away ?? 0) : ''
  const clubId = highlightClubId
  const nameCls = cn('min-w-0 flex-1 truncate text-[13px] font-black leading-tight', L ? 'text-tf-dark' : 'text-white')
  const scoreCls = (teamId: string) =>
    cn(
      'w-7 shrink-0 text-right tabular-nums leading-none',
      live ? 'text-[15px] font-black text-rose-500' : 'text-[17px] font-black',
      !live && (L ? 'text-tf-dark' : 'text-white'),
      clubId && teamId === clubId && 'font-black',
      clubId && teamId !== clubId && 'font-semibold opacity-80',
    )
  const journee = compactJourneeLabel(match.roundName, match.stageName)
  const compLine = [competitionFullName(match.competition.id, match.competition.name), journee]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="space-y-1">
      {showCompMeta ? (
        <p className={cn('flex min-w-0 items-center gap-1.5 px-0.5 text-[10px] font-bold', L ? 'text-[#3d5670]' : 'text-sky-200/80')}>
          <CompetitionMark competitionId={match.competition.id} size={16} />
          <span className="min-w-0 truncate">{compLine}</span>
        </p>
      ) : null}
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
        {resultBadge ? (
          <span
            className={cn(
              'grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-black',
              resultBadge === 'V' && (L ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-500/30 text-emerald-100'),
              resultBadge === 'N' && (L ? 'bg-slate-200 text-slate-700' : 'bg-white/15 text-white'),
              resultBadge === 'D' && (L ? 'bg-rose-100 text-rose-800' : 'bg-rose-500/30 text-rose-100'),
            )}
          >
            {resultBadge}
          </span>
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <MatchTeamCrest team={match.home} competitionId={match.competition.id} size={20} clickable={false} />
            <span className={nameCls}>{hubTeamLabel(match.home)}</span>
            {homeScore ? <span className={scoreCls(match.home.id)}>{homeScore}</span> : null}
          </span>
          <span className="flex min-w-0 items-center gap-1.5">
            <MatchTeamCrest team={match.away} competitionId={match.competition.id} size={20} clickable={false} />
            <span className={nameCls}>{hubTeamLabel(match.away)}</span>
            {awayScore ? <span className={scoreCls(match.away.id)}>{awayScore}</span> : null}
          </span>
        </span>
        <span className="flex w-[4.6rem] shrink-0 flex-col items-end justify-center gap-0.5 self-center text-right">
          {live ? (
            <span className="text-[12px] font-black tabular-nums text-rose-500">{minuteLabel}</span>
          ) : finished ? null : (
            <>
              <span className={cn('text-[10px] font-bold leading-tight', L ? 'text-tf-dark/60' : 'text-sky-200/80')}>
                {formatMatchDateLine(match.kickoffAt)}
              </span>
              <span className={cn('text-[13px] font-black tabular-nums leading-none', L ? 'text-tf-dark' : 'text-white')}>
                {formatKickoff(match.kickoffAt)}
              </span>
            </>
          )}
          {hot ? (
            <span className="text-center text-[9px] font-black leading-tight text-rose-400">🔥 ça chauffe</span>
          ) : null}
          <span className={cn('text-[11px] font-bold leading-none', L ? 'text-tf-dark/55' : 'text-sky-200/80')}>
            {peopleLabel ? `💬 ${peopleLabel}` : '💬'}
          </span>
        </span>
      </Link>
    </div>
  )
}
