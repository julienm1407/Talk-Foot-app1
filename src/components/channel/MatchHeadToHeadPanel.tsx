import { useMatchHeadToHead } from '../../hooks/useMatchHeadToHead'
import type { ClubScheduleListItem } from '../../api/sportMonks'
import type { Match } from '../../types/match'
import { resolveTeamLogoUrl } from '../../utils/catalogLogos'
import { cn } from '../../utils/cn'

function fmtDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(+d)) return ''
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}

function parseScore(scoreLine?: string): { home: number; away: number } | null {
  const m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(String(scoreLine ?? '').trim())
  if (!m) return null
  return { home: Number(m[1]), away: Number(m[2]) }
}

function resultLabel(result?: 'V' | 'N' | 'D'): string | null {
  if (result === 'V') return 'Victoire'
  if (result === 'N') return 'Nul'
  if (result === 'D') return 'Défaite'
  return null
}

function TeamMark({
  name,
  logoUrl,
  clubId,
  sportMonksTeamId,
  color,
  bold,
  align,
  light,
}: {
  name: string
  logoUrl?: string
  clubId?: string
  sportMonksTeamId?: number
  color?: string
  bold?: boolean
  align: 'left' | 'right'
  light: boolean
}) {
  const resolved =
    resolveTeamLogoUrl(clubId ?? '', {
      apiLogoUrl: logoUrl,
      sportMonksTeamId,
    }) ?? logoUrl
  const initial = name.trim().slice(0, 1).toUpperCase() || '?'
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1.5',
        align === 'right' && 'flex-row-reverse text-right',
      )}
    >
      {resolved ? (
        <img src={resolved} alt="" className="h-5 w-5 shrink-0 object-contain" loading="lazy" />
      ) : (
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-white"
          style={{ backgroundColor: color || '#1d4e78' }}
        >
          {initial}
        </span>
      )}
      <span
        className={cn(
          'min-w-0 truncate text-[12px] leading-tight',
          bold ? 'font-black' : 'font-semibold',
          light ? (bold ? 'text-slate-900' : 'text-slate-600') : bold ? 'text-white' : 'text-sky-100/75',
        )}
      >
        {name}
      </span>
    </span>
  )
}

function ResultRow({
  date,
  league,
  homeName,
  awayName,
  homeLogoUrl,
  awayLogoUrl,
  homeClubId,
  awayClubId,
  homeSportMonksTeamId,
  awaySportMonksTeamId,
  homeColor,
  awayColor,
  scoreLine,
  result,
  light,
}: {
  date: string
  league?: string
  homeName: string
  awayName: string
  homeLogoUrl?: string
  awayLogoUrl?: string
  homeClubId?: string
  awayClubId?: string
  homeSportMonksTeamId?: number
  awaySportMonksTeamId?: number
  homeColor?: string
  awayColor?: string
  scoreLine?: string
  result?: 'V' | 'N' | 'D'
  light: boolean
}) {
  const score = parseScore(scoreLine)
  const homeWon = score != null && score.home > score.away
  const awayWon = score != null && score.away > score.home
  const label = resultLabel(result)

  return (
    <li
      className={cn(
        'rounded-xl px-2.5 py-2',
        light ? 'bg-slate-50' : 'bg-[#0a1f35]/80',
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className={cn('text-[10px] font-bold', light ? 'text-slate-500' : 'text-sky-200/70')}>
          {date}
          {league ? ` · ${league}` : ''}
        </p>
        {label ? (
          <span
            className={cn(
              'rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide',
              result === 'V' && (light ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-500/20 text-emerald-200'),
              result === 'N' && (light ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-sky-100'),
              result === 'D' && (light ? 'bg-rose-100 text-rose-800' : 'bg-rose-500/20 text-rose-200'),
            )}
          >
            {label}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <TeamMark
          name={homeName}
          logoUrl={homeLogoUrl}
          clubId={homeClubId}
          sportMonksTeamId={homeSportMonksTeamId}
          color={homeColor}
          bold={homeWon}
          align="left"
          light={light}
        />
        <span
          className={cn(
            'min-w-[2.6rem] text-center text-[13px] font-black tabular-nums',
            light ? 'text-slate-900' : 'text-white',
          )}
        >
          {score ? `${score.home} – ${score.away}` : '—'}
        </span>
        <TeamMark
          name={awayName}
          logoUrl={awayLogoUrl}
          clubId={awayClubId}
          sportMonksTeamId={awaySportMonksTeamId}
          color={awayColor}
          bold={awayWon}
          align="right"
          light={light}
        />
      </div>
    </li>
  )
}

function RecentList({
  title,
  rows,
  light,
}: {
  title: string
  rows: ClubScheduleListItem[]
  light: boolean
}) {
  return (
    <div>
      <p className={cn('mb-1.5 text-[11px] font-black uppercase tracking-wide', light ? 'text-slate-600' : 'text-sky-100')}>
        {title}
      </p>
      {rows.length === 0 ? (
        <p className={cn('rounded-xl px-2.5 py-2 text-[12px] font-semibold', light ? 'bg-slate-50 text-slate-500' : 'bg-[#0a1f35]/70 text-sky-200/70')}>
          Pas encore de résultats.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((row) => (
            <ResultRow
              key={row.matchId}
              date={fmtDate(row.kickoffIso)}
              league={row.league}
              homeName={row.homeName}
              awayName={row.awayName}
              homeLogoUrl={row.homeLogoUrl}
              awayLogoUrl={row.awayLogoUrl}
              homeClubId={row.homeCrest.id}
              awayClubId={row.awayCrest.id}
              homeSportMonksTeamId={row.homeCrest.sportMonksTeamId}
              awaySportMonksTeamId={row.awayCrest.sportMonksTeamId}
              homeColor={row.homeCrest.colors.primary}
              awayColor={row.awayCrest.colors.primary}
              scoreLine={row.scoreLine}
              result={row.result}
              light={light}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

export function MatchHeadToHeadPanel({
  match,
  enabled,
  light,
}: {
  match: Match | null
  enabled: boolean
  light?: boolean
}) {
  const L = Boolean(light)
  const { homeRecent, awayRecent, h2h, loading } = useMatchHeadToHead(match, enabled)

  if (!match) return null

  return (
    <div className="space-y-3">
      <p className={cn('text-xs font-black uppercase tracking-wide', L ? 'text-slate-700' : 'text-sky-100')}>
        Dernières rencontres
      </p>
      {loading ? (
        <p className={cn('text-[12px] font-semibold', L ? 'text-slate-500' : 'text-sky-200/80')}>
          Chargement des dernières rencontres…
        </p>
      ) : null}
      <RecentList title={`5 derniers · ${match.home.shortName || match.home.name}`} rows={homeRecent} light={L} />
      <RecentList title={`5 derniers · ${match.away.shortName || match.away.name}`} rows={awayRecent} light={L} />
      <div>
        <p className={cn('mb-1.5 text-[11px] font-black uppercase tracking-wide', L ? 'text-slate-600' : 'text-sky-100')}>
          Confrontations
        </p>
        {h2h.length === 0 && !loading ? (
          <p className={cn('rounded-xl px-2.5 py-2 text-[12px] font-semibold', L ? 'bg-slate-50 text-slate-500' : 'bg-[#0a1f35]/70 text-sky-200/70')}>
            Pas de confrontations récentes trouvées.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {h2h.map((row) => (
              <ResultRow
                key={row.matchId}
                date={fmtDate(row.kickoffIso)}
                league={row.league}
                homeName={row.homeName}
                awayName={row.awayName}
                homeLogoUrl={row.homeLogoUrl}
                awayLogoUrl={row.awayLogoUrl}
                scoreLine={`${row.homeScore}-${row.awayScore}`}
                light={L}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
