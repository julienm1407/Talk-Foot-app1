import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMatches } from '../contexts/MatchesContext'
import { MatchSpotlightCard } from '../components/match/MatchSpotlightCard'
import { Card } from '../components/ui/Card'
import { HubEncartTopAccent } from '../components/ui/HubEncartTopAccent'
import { competitionThemes, themeForCompetition } from '../data/competitionThemes'
import { CalendarMatchRow } from '../components/match/CalendarMatchRow'
import type { Match } from '../types/match'
import { cn } from '../utils/cn'
import { getFootballCalendarWindow } from '../utils/footballCalendarWindow'
import { matchCalendarDayKeyParis, parisCalendarDayKeysInclusive } from '../utils/time'
import { useAppearance } from '../contexts/AppearanceContext'
import { competitionFullName } from '../utils/competitionRoundLabel'
import { competitionHubPath } from '../data/talkFootCompetitions'
import { CompetitionMark } from '../components/brand/CompetitionMark'
import { talkFootDayChipLabel } from '../utils/talkFootMatchWhen'
import { pickTalkFootHomeBoard } from '../utils/talkFootMatchOfTheDay'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { useOptionalSeasonMode } from '../contexts/SeasonModeContext'
import { useSupporterTintMode } from '../hooks/useSupporterTintMode'
import { useLocalStorageState } from '../hooks/useLocalStorage'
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
  /** Jour choisi gardé au retour d’une fiche match (sessionStorage, 2 h). */
  const [dayKey, setDayKeyState] = useState<string>(() => {
    const today = matchCalendarDayKeyParis(new Date())
    try {
      const raw = sessionStorage.getItem('tf-match-day')
      if (raw) {
        const saved = JSON.parse(raw) as { key?: string; at?: number }
        if (saved.key && saved.at && Date.now() - saved.at < 2 * 3600_000 && saved.key >= today) return saved.key
      }
    } catch {
      /* ignore */
    }
    return today
  })
  const setDayKey = (key: string) => {
    setDayKeyState(key)
    try {
      sessionStorage.setItem('tf-match-day', JSON.stringify({ key, at: Date.now() }))
    } catch {
      /* ignore */
    }
  }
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

  useEffect(() => {
    if (competitionId === 'all') return
    if (!matchesOnDay.some((m) => m.competition.id === competitionId)) setCompetitionId('all')
  }, [matchesOnDay, competitionId])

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
  const tesIds = useMemo(() => {
    const s = new Set<string>(starredIds)
    if (favoriteLeagueId) s.add(favoriteLeagueId)
    return s
  }, [starredIds, favoriteLeagueId])
  const tesBlocks = dayBlocks.filter((b) => tesIds.has(b.id))
  const autresBlocks = dayBlocks.filter((b) => !tesIds.has(b.id))

  const dayKeys = useMemo(() => {
    const fromWindow = parisCalendarDayKeysInclusive(calendarWindow.from, calendarWindow.to)
    const cdfDays = sorted
      .filter((m) => m.competition.id === 'cdf')
      .map((m) => matchCalendarDayKeyParis(m.kickoffAt))
    return [...new Set([...fromWindow, ...cdfDays])].sort()
  }, [calendarWindow.from, calendarWindow.to, sorted])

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

  const renderCompBlock = (
    block: { id: string; name: string; matches: Match[] },
    tes: boolean,
  ) => {
    const open = tes ? collapsed[block.id] !== true : collapsed[block.id] === false
    const th = themeForCompetition(block.id)
    return (
      <section key={block.id} className="space-y-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="shrink-0 px-1 text-sm"
            onClick={() =>
              setCollapsed((c) => ({
                ...c,
                [block.id]: tes ? c[block.id] !== true : c[block.id] === false,
              }))
            }
            aria-label={open ? 'Replier' : 'Déplier'}
          >
            {open ? '▾' : '▸'}
          </button>
          <Link
            to={competitionHubPath(block.id)}
            className={cn(
              'min-w-0 flex-1 text-left text-[12px] font-black uppercase tracking-wider hover:underline',
              L ? 'text-tf-dark' : 'text-sky-100',
            )}
            style={th ? { color: th.accent2 } : undefined}
          >
            <CompetitionMark competitionId={block.id} size={20} className="mr-2 inline-flex align-middle" />
            {block.name}
            <span className="ml-1 font-bold opacity-60">{block.matches.length}</span>
          </Link>
          <button
            type="button"
            className={cn('rounded-lg px-2 py-1 text-sm', tesIds.has(block.id) ? 'text-sky-300' : 'text-tf-app-muted')}
            aria-label={
              tesIds.has(block.id)
                ? `Retirer ${block.name} de Tes compètes`
                : `Ajouter ${block.name} à Tes compètes`
            }
            onClick={() => toggleStar(block.id)}
          >
            {tesIds.has(block.id) ? '★' : '☆'}
          </button>
        </div>
        {open
          ? block.matches.map((m) => (
              <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />
            ))
          : null}
      </section>
    )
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
            🔴 Ça joue{liveFeatured.length ? ` (${liveFeatured.length})` : ''}
          </button>
          <div
            ref={dayStripRef}
            className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            role="tablist"
            aria-label="Jours"
          >
            {dayKeys.map((key) => {
              const label = talkFootDayChipLabel(key)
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
                      ? 'bg-tf-cta text-white shadow-sm'
                      : isToday
                        ? 'border border-tf-cta/70 bg-tf-cta/15 text-tf-cta'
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
              <p className="mt-1 text-xs font-semibold text-tf-app-muted">Change de jour pour voir d’autres affiches.</p>
            </Card>
          ) : (
            <>
              {tesBlocks.length ? (
                <p className="pt-1 text-[11px] font-black uppercase tracking-wider text-tf-app-muted">Tes compètes</p>
              ) : null}
              {tesBlocks.map((block) => renderCompBlock(block, true))}
              {autresBlocks.length ? (
                <p className="pt-2 text-[11px] font-black uppercase tracking-wider text-tf-app-muted">Autres</p>
              ) : null}
              {autresBlocks.map((block) => renderCompBlock(block, false))}
            </>
          )}
        </>
      )}
    </div>
  )
}
