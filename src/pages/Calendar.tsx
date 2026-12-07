import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMatches } from '../contexts/MatchesContext'
import { MatchSpotlightCard } from '../components/match/MatchSpotlightCard'
import { Card } from '../components/ui/Card'
import { HubEncartTopAccent } from '../components/ui/HubEncartTopAccent'
import { MatchTeamCrest } from '../components/brand/MatchTeamCrest'
import { competitionThemes, themeForCompetition } from '../data/competitionThemes'
import type { Match } from '../types/match'
import { cn } from '../utils/cn'
import { getFootballCalendarWindow } from '../utils/footballCalendarWindow'
import {
  MATCH_DISPLAY_TIME_ZONE,
  formatKickoff,
  formatLiveMatchClock,
  matchCalendarDayKeyParis,
  addParisCalendarDays,
  parisCalendarDayAfter,
  parisCalendarDayKeysInclusive,
} from '../utils/time'
import { useAppearance } from '../contexts/AppearanceContext'
import { HomeSiteSearch } from '../components/search/HomeSiteSearch'
import { competitionFullName } from '../utils/competitionRoundLabel'
import { pickTalkFootHomeBoard } from '../utils/talkFootMatchOfTheDay'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { useOptionalSeasonMode } from '../contexts/SeasonModeContext'
import { useSupporterTintMode } from '../hooks/useSupporterTintMode'
import { useLocalStorageState } from '../hooks/useLocalStorage'
import { useLiveMatchSalonStats } from '../hooks/useLiveMatchSalonStats'
import { formatSocialCount } from '../utils/socialCountDisplay'
import { hubTeamLabel } from '../utils/teamCardLabel'

const CALENDAR_ALAUNE_MAX = 3
const COMP_IMPORTANCE = ['ucl', 'ligue-1', 'epl', 'laliga', 'serie-a', 'bund', 'cdf', 'uel', 'uecl']

function groupMatchesByCompetition(
  matches: Match[],
  favoriteLeagueId: string | null,
  favoriteClubIds: string[],
  starredIds: string[],
): Array<{ id: string; name: string; matches: Match[] }> {
  const map = new Map<string, Match[]>()
  for (const m of matches) {
    const id = m.competition.id
    const arr = map.get(id)
    if (arr) arr.push(m)
    else map.set(id, [m])
  }
  const starred = new Set(starredIds)
  const clubComps = new Set(
    matches
      .filter((m) => favoriteClubIds.includes(m.home.id) || favoriteClubIds.includes(m.away.id))
      .map((m) => m.competition.id),
  )
  return [...map.entries()]
    .map(([id, list]) => ({
      id,
      name: competitionFullName(id, list[0]?.competition.name),
      matches: [...list].sort((a, b) => {
        const rank = (s: Match['status']) => (s === 'live' ? 0 : s === 'finished' ? 1 : 2)
        const r = rank(a.status) - rank(b.status)
        if (r !== 0) return r
        return Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt)
      }),
    }))
    .sort((a, b) => {
      const sA = starred.has(a.id) ? 0 : 1
      const sB = starred.has(b.id) ? 0 : 1
      if (sA !== sB) return sA - sB
      const favA = a.id === favoriteLeagueId ? 0 : 1
      const favB = b.id === favoriteLeagueId ? 0 : 1
      if (favA !== favB) return favA - favB
      const cA = clubComps.has(a.id) ? 0 : 1
      const cB = clubComps.has(b.id) ? 0 : 1
      if (cA !== cB) return cA - cB
      const iA = COMP_IMPORTANCE.indexOf(a.id)
      const iB = COMP_IMPORTANCE.indexOf(b.id)
      return (iA < 0 ? 99 : iA) - (iB < 0 ? 99 : iB)
    })
}

function CalendarMatchRow({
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
  const hot = people >= 20 || (stats?.messagesCount ?? 0) >= 40
  const timeLabel = live
    ? formatLiveMatchClock(match.minute, match.liveClockPaused, match.liveInSecondHalf) || 'Live'
    : formatKickoff(match.kickoffAt)
  const score =
    live || finished
      ? `${match.score?.home ?? 0}–${match.score?.away ?? 0}`
      : null

  return (
    <Link
      to={`/channel/${match.id}`}
      className={cn(
        'flex min-h-[3rem] items-center gap-2 rounded-xl border px-2.5 py-1.5 outline-none transition',
        fav && (L ? 'border-sky-400/50 bg-sky-50' : 'border-sky-400/40 bg-sky-500/10'),
        !fav &&
          (L
            ? 'border-tf-dark/10 bg-white hover:border-tf-dark/20'
            : 'border-white/12 bg-white/[0.04] hover:border-white/22'),
        live && 'ring-1 ring-rose-500/40',
      )}
    >
      <span
        className={cn(
          'w-11 shrink-0 text-center text-[11px] font-black tabular-nums',
          live ? 'text-rose-500' : L ? 'text-tf-dark' : 'text-white',
        )}
      >
        {timeLabel}
      </span>
      <MatchTeamCrest team={match.home} competitionId={match.competition.id} size={22} />
      <span className={cn('min-w-0 flex-1 truncate text-[12px] font-black', L ? 'text-tf-dark' : 'text-white')}>
        {hubTeamLabel(match.home)}
        <span className="mx-1 font-semibold opacity-40">–</span>
        {hubTeamLabel(match.away)}
      </span>
      <MatchTeamCrest team={match.away} competitionId={match.competition.id} size={22} />
      {score ? (
        <span
          className={cn(
            'w-10 shrink-0 text-right text-[12px] font-black tabular-nums',
            live ? 'text-rose-500' : L ? 'text-tf-dark' : 'text-white',
          )}
        >
          {score}
        </span>
      ) : (
        <span className="w-10 shrink-0" />
      )}
      <span className="flex w-12 shrink-0 items-center justify-end gap-1">
        {hot ? (
          <span className="tf-live-badge-dot inline-block h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden />
        ) : null}
        {peopleLabel ? (
          <span className={cn('text-[10px] font-bold', L ? 'text-tf-dark/60' : 'text-sky-200/80')}>
            💬{peopleLabel}
          </span>
        ) : null}
      </span>
    </Link>
  )
}

export function CalendarPage() {
  const [searchParams] = useSearchParams()
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const { supporterTintActive, team } = useSupporterTintMode()
  const season = useOptionalSeasonMode()
  const isCdm = season?.isCdm2026 ?? false
  const { matches, loading, error: matchesError } = useMatches()
  const { favoriteLeagueId, favoriteClubIds } = useFanPreferences()
  const [starredIds, setStarredIds] = useLocalStorageState<string[]>(
    'talkfoot.starredCompetitions.v1',
    [],
    Array.isArray,
  )
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const calendarWindow = useMemo(() => getFootballCalendarWindow(new Date()), [matches])
  const todayKey = matchCalendarDayKeyParis(new Date())
  const yesterdayKey = addParisCalendarDays(todayKey, -1)
  const tomorrowKey = parisCalendarDayAfter(todayKey)

  const sorted = useMemo(() => {
    const w = calendarWindow
    return [...matches]
      .filter((m) => {
        if (m.competition.id === 'cdf') return true
        if (m.status === 'live') return true
        const t = new Date(m.kickoffAt).getTime()
        return t >= w.cutoffMs && t <= w.endMs
      })
      .sort((a, b) => +new Date(a.kickoffAt) - +new Date(b.kickoffAt))
  }, [calendarWindow, matches])

  const competitions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; shortName: string }>()
    for (const m of sorted) map.set(m.competition.id, m.competition)
    if (!map.has('cdf')) {
      map.set('cdf', { id: 'cdf', name: 'Coupe de France', shortName: 'CDF' })
    }
    return Array.from(map.values()).sort((a, b) => {
      const iA = COMP_IMPORTANCE.indexOf(a.id)
      const iB = COMP_IMPORTANCE.indexOf(b.id)
      return (iA < 0 ? 99 : iA) - (iB < 0 ? 99 : iB)
    })
  }, [sorted])

  const [competitionId, setCompetitionId] = useState<string>('all')
  const [dayKey, setDayKey] = useState<string>(() => matchCalendarDayKeyParis(new Date()))
  const [liveTab, setLiveTab] = useState(false)

  const compFromUrl = searchParams.get('comp')?.trim() ?? ''
  useEffect(() => {
    if (!compFromUrl) return
    if (compFromUrl === 'all' || competitionThemes[compFromUrl]) {
      setCompetitionId(compFromUrl)
    }
  }, [compFromUrl])

  useEffect(() => {
    if (competitionId !== 'cdf') return
    const cdfDays = [
      ...new Set(
        sorted.filter((m) => m.competition.id === 'cdf').map((m) => matchCalendarDayKeyParis(m.kickoffAt)),
      ),
    ].sort()
    if (!cdfDays.length) return
    setDayKey((current) => (cdfDays.includes(current) ? current : cdfDays[0]!))
  }, [competitionId, sorted])

  const poolFiltered = useMemo(() => {
    return competitionId === 'all' ? sorted : sorted.filter((m) => m.competition.id === competitionId)
  }, [competitionId, sorted])

  const liveFeatured = useMemo(
    () => [...poolFiltered.filter((m) => m.status === 'live')],
    [poolFiltered],
  )

  const upcomingSpotlightMatches = useMemo(() => {
    if (isCdm || liveTab || dayKey !== todayKey || liveFeatured.length > 0) return [] as Match[]
    const board = pickTalkFootHomeBoard(poolFiltered, new Date(), undefined, favoriteClubIds)
    const picked = [board.featured, board.clubMatch, ...board.weekChocs].filter(
      (m): m is Match => m != null && m.status === 'upcoming',
    )
    const uniq: Match[] = []
    for (const m of picked) {
      if (!uniq.some((x) => x.id === m.id)) uniq.push(m)
      if (uniq.length >= CALENDAR_ALAUNE_MAX) break
    }
    return uniq
  }, [isCdm, liveTab, dayKey, todayKey, liveFeatured.length, poolFiltered, favoriteClubIds])

  const dayMatches = useMemo(() => {
    return poolFiltered
      .filter((m) => matchCalendarDayKeyParis(m.kickoffAt) === dayKey)
      .sort((a, b) => {
        const rank = (s: Match['status']) => (s === 'live' ? 0 : s === 'finished' ? 1 : 2)
        const r = rank(a.status) - rank(b.status)
        if (r !== 0) return r
        return Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt)
      })
  }, [poolFiltered, dayKey])

  const dayBlocks = useMemo(
    () => groupMatchesByCompetition(dayMatches, favoriteLeagueId, favoriteClubIds, starredIds),
    [dayMatches, favoriteLeagueId, favoriteClubIds, starredIds],
  )

  const dayKeys = useMemo(() => {
    const fromWindow = parisCalendarDayKeysInclusive(calendarWindow.from, calendarWindow.to)
    const cdfDays = sorted
      .filter((m) => m.competition.id === 'cdf')
      .map((m) => matchCalendarDayKeyParis(m.kickoffAt))
    return [...new Set([...fromWindow, ...cdfDays])].sort()
  }, [calendarWindow.from, calendarWindow.to, sorted])

  const shortFmt = new Intl.DateTimeFormat('fr-FR', {
    timeZone: MATCH_DISPLAY_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
  })

  const filterChip = (selected: boolean) =>
    cn(
      'shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition',
      L
        ? selected
          ? 'bg-tf-dark text-white'
          : 'border border-tf-grey-pastel/60 bg-white text-tf-dark'
        : selected
          ? 'bg-white/18 text-white ring-1 ring-white/25'
          : 'border border-white/22 bg-white/[0.07] text-tf-app-fg',
    )

  const toggleStar = (id: string) => {
    setStarredIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  if (loading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
        <p className={cn('text-sm font-semibold', L ? 'text-tf-grey' : 'text-tf-app-muted')}>
          Chargement des matchs…
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-tf-wide space-y-3 pb-10">
      <header className={cn('space-y-2 border-b pb-3', L ? 'border-tf-nav-match/25' : 'border-white/15')}>
        <h1 className="font-display text-tf-2xl font-black tracking-tight text-tf-app-fg">
          {supporterTintActive && team ? `Match ${team.shortName}` : 'Match'}
        </h1>
        <HomeSiteSearch className="w-full max-w-xl" inputId="calendar-search" />
        {matchesError ? (
          <p className="rounded-2xl border border-rose-400/45 px-4 py-3 text-sm font-bold">{matchesError}</p>
        ) : null}
      </header>

      <div className="sticky top-0 z-20 -mx-1 border-b bg-[color:color-mix(in_srgb,var(--tf-c60-base)_92%,white)] py-2 backdrop-blur-md dark:border-white/10 dark:bg-[#071e33]/92">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={filterChip(liveTab)}
            onClick={() => setLiveTab((v) => !v)}
          >
            🔴 En direct{liveFeatured.length ? ` · ${liveFeatured.length}` : ''}
          </button>
          <div
            className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]"
            role="tablist"
            aria-label="Jours"
          >
            {dayKeys.map((key) => {
              const [gy, gm, gd] = key.split('-').map(Number)
              const labelAnchor = new Date(Date.UTC(gy, gm - 1, gd, 12, 0, 0))
              const label =
                key === yesterdayKey
                  ? 'Hier'
                  : key === todayKey
                    ? 'Aujourd’hui'
                    : key === tomorrowKey
                      ? 'Demain'
                      : shortFmt.format(labelAnchor)
              const selected = !liveTab && dayKey === key
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={cn(filterChip(selected), key === todayKey && 'uppercase')}
                  onClick={() => {
                    setLiveTab(false)
                    setDayKey(key)
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
        <div className="mt-2 flex gap-1.5 overflow-x-auto [scrollbar-width:thin]" role="group" aria-label="Compétitions">
          <button
            type="button"
            className={filterChip(competitionId === 'all')}
            onClick={() => setCompetitionId('all')}
          >
            Toutes
          </button>
          {competitions.map((c) => (
            <button
              key={c.id}
              type="button"
              className={filterChip(competitionId === c.id)}
              onClick={() => setCompetitionId(c.id)}
            >
              {starredIds.includes(c.id) ? '★ ' : ''}
              {competitionFullName(c.id, c.name)}
            </button>
          ))}
        </div>
      </div>

      {liveTab ? (
        <section className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-tf-app-muted">En direct</h2>
          {liveFeatured.length === 0 ? (
            <Card className="p-6 text-center" elevation="soft">
              <p className="text-sm font-bold">Aucun match en direct</p>
            </Card>
          ) : (
            liveFeatured.map((m) => (
              <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />
            ))
          )}
        </section>
      ) : (
        <>
          {dayKey === todayKey && upcomingSpotlightMatches.length > 0 ? (
            <section className="space-y-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-tf-app-muted">À la une</h2>
              <HubEncartTopAccent appearance={L ? 'light' : 'dark'} preset="upcoming" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {upcomingSpotlightMatches.map((m) => (
                  <MatchSpotlightCard key={m.id} match={m} density="grid" className="h-full min-w-0" />
                ))}
              </div>
            </section>
          ) : null}

          {dayBlocks.length === 0 ? (
            <Card className="p-6 text-center" elevation="soft">
              <p className="text-sm font-bold">Aucun match ce jour-là</p>
              <p className="mt-1 text-xs font-semibold text-tf-app-muted">
                Change de jour, ou choisis « Toutes » pour les compétitions.
              </p>
            </Card>
          ) : (
            dayBlocks.map((block) => {
              const open = !collapsed[block.id]
              const th = themeForCompetition(block.id)
              return (
                <section key={block.id} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => setCollapsed((c) => ({ ...c, [block.id]: !c[block.id] }))}
                    >
                      <h3
                        className={cn(
                          'text-[12px] font-black uppercase tracking-wider',
                          L ? 'text-tf-dark' : 'text-sky-100',
                        )}
                        style={th ? { color: th.accent2 } : undefined}
                      >
                        {open ? '▾' : '▸'} {block.name}
                        <span className="ml-2 font-bold opacity-60">{block.matches.length}</span>
                      </h3>
                    </button>
                    <button
                      type="button"
                      className={cn(
                        'rounded-lg px-2 py-1 text-sm',
                        starredIds.includes(block.id) ? 'text-amber-400' : 'text-tf-app-muted',
                      )}
                      aria-label={
                        starredIds.includes(block.id)
                          ? `Retirer ${block.name} des compétitions favorites`
                          : `Ajouter ${block.name} aux compétitions favorites`
                      }
                      onClick={() => toggleStar(block.id)}
                    >
                      {starredIds.includes(block.id) ? '★' : '☆'}
                    </button>
                  </div>
                  {open
                    ? block.matches.map((m) => (
                        <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />
                      ))
                    : null}
                </section>
              )
            })
          )}
        </>
      )}
    </div>
  )
}
