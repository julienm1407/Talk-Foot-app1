import { useEffect, useMemo, useRef, useState } from 'react'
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
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import { fetchLiveSalonStats } from '../lib/supabase/liveSalonStats'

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
        'flex min-h-[3.25rem] items-center gap-2 rounded-xl border px-2.5 py-1.5 outline-none transition',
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
          <span className="tf-live-badge-dot inline-block h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden />
        ) : null}
        <span className={cn('text-[11px] font-bold leading-none', L ? 'text-tf-dark/55' : 'text-sky-200/80')}>
          {peopleLabel ? `💬 ${peopleLabel}` : '💬'}
        </span>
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
  const { matches, loading, hydrated, error: matchesError } = useMatches()
  const { favoriteLeagueId, favoriteClubIds } = useFanPreferences()
  const [starredIds, setStarredIds] = useLocalStorageState<string[]>(
    'talkfoot.starredCompetitions.v1',
    [],
    Array.isArray,
  )
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const dayStripRef = useRef<HTMLDivElement>(null)
  const todayChipRef = useRef<HTMLButtonElement>(null)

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

  const [competitionId, setCompetitionId] = useState<string>('all')
  const [dayKey, setDayKey] = useState<string>(() => matchCalendarDayKeyParis(new Date()))
  const [liveTab, setLiveTab] = useState(false)
  const [liveHeat, setLiveHeat] = useState<Record<string, number>>({})

  const compFromUrl = searchParams.get('comp')?.trim() ?? ''
  useEffect(() => {
    if (!compFromUrl) return
    if (compFromUrl === 'all' || competitionThemes[compFromUrl]) {
      setCompetitionId(compFromUrl)
    }
  }, [compFromUrl])

  const matchesOnDay = useMemo(
    () => sorted.filter((m) => matchCalendarDayKeyParis(m.kickoffAt) === dayKey),
    [sorted, dayKey],
  )

  const competitions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>()
    for (const m of matchesOnDay) {
      const id = m.competition.id
      const row = map.get(id)
      if (row) row.count += 1
      else map.set(id, { id, name: competitionFullName(id, m.competition.name), count: 1 })
    }
    return [...map.values()].sort((a, b) => {
      const iA = COMP_IMPORTANCE.indexOf(a.id)
      const iB = COMP_IMPORTANCE.indexOf(b.id)
      return (iA < 0 ? 99 : iA) - (iB < 0 ? 99 : iB)
    })
  }, [matchesOnDay])

  useEffect(() => {
    if (competitionId === 'all') return
    if (!competitions.some((c) => c.id === competitionId)) setCompetitionId('all')
  }, [competitions, competitionId])

  const liveFeatured = useMemo(() => sorted.filter((m) => m.status === 'live'), [sorted])

  const liveFeaturedIds = liveFeatured.map((m) => m.id).join('|')
  useEffect(() => {
    if (!liveFeaturedIds || !isSupabaseConfigured()) {
      setLiveHeat({})
      return
    }
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    let cancelled = false
    const ids = liveFeaturedIds.split('|')
    void Promise.all(
      ids.map(async (id) => {
        const row = await fetchLiveSalonStats(sb, id)
        return [id, (row?.participantsCount ?? 0) * 2 + (row?.messagesCount ?? 0)] as const
      }),
    ).then((pairs) => {
      if (cancelled) return
      const next: Record<string, number> = {}
      for (const [id, heat] of pairs) next[id] = heat
      setLiveHeat(next)
    })
    return () => {
      cancelled = true
    }
  }, [liveFeaturedIds])

  const liveOrdered = useMemo(
    () =>
      [...liveFeatured].sort((a, b) => {
        const d = (liveHeat[b.id] ?? 0) - (liveHeat[a.id] ?? 0)
        if (d !== 0) return d
        return Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt)
      }),
    [liveFeatured, liveHeat],
  )

  const upcomingSpotlightMatches = useMemo(() => {
    if (isCdm || liveTab || dayKey !== todayKey || liveFeatured.length > 0) return [] as Match[]
    const board = pickTalkFootHomeBoard(sorted, new Date(), undefined, favoriteClubIds)
    const picked = [board.featured, board.clubMatch, ...board.weekChocs].filter(
      (m): m is Match => m != null && m.status === 'upcoming' && matchCalendarDayKeyParis(m.kickoffAt) === todayKey,
    )
    const uniq: Match[] = []
    for (const m of picked) {
      if (!uniq.some((x) => x.id === m.id)) uniq.push(m)
      if (uniq.length >= CALENDAR_ALAUNE_MAX) break
    }
    return uniq
  }, [isCdm, liveTab, dayKey, todayKey, liveFeatured.length, sorted, favoriteClubIds])

  const dayMatches = useMemo(() => {
    const pool =
      competitionId === 'all' ? matchesOnDay : matchesOnDay.filter((m) => m.competition.id === competitionId)
    return [...pool].sort((a, b) => {
      const rank = (s: Match['status']) => (s === 'live' ? 0 : s === 'finished' ? 1 : 2)
      const r = rank(a.status) - rank(b.status)
      if (r !== 0) return r
      return Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt)
    })
  }, [matchesOnDay, competitionId])

  const matchCountByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const m of sorted) {
      const k = matchCalendarDayKeyParis(m.kickoffAt)
      map.set(k, (map.get(k) ?? 0) + 1)
    }
    return map
  }, [sorted])

  const selectDay = (key: string) => {
    setLiveTab(false)
    setDayKey(key)
    setCompetitionId((prev) => {
      if (prev === 'all') return 'all'
      const stillPlays = sorted.some(
        (m) => m.competition.id === prev && matchCalendarDayKeyParis(m.kickoffAt) === key,
      )
      return stillPlays ? prev : 'all'
    })
  }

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

  useEffect(() => {
    const chip = todayChipRef.current
    const strip = dayStripRef.current
    if (!chip || !strip) return
    const left = chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2
    strip.scrollTo({ left: Math.max(0, left), behavior: 'auto' })
  }, [dayKeys, loading, hydrated])

  if (loading || !hydrated) {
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
          {supporterTintActive && team ? `Matchs ${team.shortName}` : 'Matchs'}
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
            ref={dayStripRef}
            className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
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
              const empty = (matchCountByDay.get(key) ?? 0) === 0
              const isToday = key === todayKey
              return (
                <button
                  key={key}
                  ref={isToday ? todayChipRef : undefined}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-disabled={empty}
                  className={cn(
                    'shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition',
                    isToday && selected
                      ? 'bg-rose-600 text-white shadow-sm uppercase'
                      : isToday
                        ? 'border border-rose-500/70 bg-rose-500/15 text-rose-700 uppercase dark:text-rose-200'
                        : filterChip(selected),
                    empty && 'opacity-40',
                  )}
                  onClick={() => selectDay(key)}
                >
                  {label}
                </button>
              )
            })}
          </div>
          <label className="relative shrink-0 cursor-pointer" title="Aller à une date">
            <span className="sr-only">Calendrier</span>
            <span
              className={cn(
                'flex size-9 items-center justify-center rounded-lg text-base',
                L ? 'border border-tf-grey-pastel/60 bg-white' : 'border border-white/22 bg-white/[0.07]',
              )}
              aria-hidden
            >
              📅
            </span>
            <input
              type="date"
              value={dayKey}
              min={dayKeys[0]}
              max={dayKeys[dayKeys.length - 1]}
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={(e) => {
                const next = e.target.value
                if (next) selectDay(next)
              }}
            />
          </label>
        </div>
        {!liveTab ? (
        <div className="mt-2 flex gap-1.5 overflow-x-auto [scrollbar-width:thin]" role="group" aria-label="Compétitions">
          <button
            type="button"
            className={filterChip(competitionId === 'all')}
            onClick={() => setCompetitionId('all')}
          >
            Toutes{matchesOnDay.length ? ` (${matchesOnDay.length})` : ''}
          </button>
          {competitions.map((c) => (
            <button
              key={c.id}
              type="button"
              className={filterChip(competitionId === c.id)}
              onClick={() => setCompetitionId(c.id)}
            >
              {starredIds.includes(c.id) ? '★ ' : ''}
              {c.name} ({c.count})
            </button>
          ))}
        </div>
        ) : null}
      </div>

      {liveTab ? (
        <section className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-tf-app-muted">En direct</h2>
          {liveOrdered.length === 0 ? (
            <Card className="p-6 text-center" elevation="soft">
              <p className="text-sm font-bold">Aucun match en direct</p>
            </Card>
          ) : (
            liveOrdered.map((m) => (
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
                          'flex items-center gap-2 text-[12px] font-black uppercase tracking-wider',
                          L ? 'text-tf-dark' : 'text-sky-100',
                        )}
                        style={th ? { color: th.accent2 } : undefined}
                      >
                        {open ? '▾' : '▸'}
                        <span
                          className="inline-block size-3.5 shrink-0 rounded-full border border-black/10"
                          style={{ backgroundColor: th?.accent2 ?? '#38bdf8' }}
                          aria-hidden
                        />
                        {block.name}
                        <span className="ml-1 font-bold opacity-60">{block.matches.length}</span>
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
