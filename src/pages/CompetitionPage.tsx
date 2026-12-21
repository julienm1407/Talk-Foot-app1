import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { upsertPlayerSearchEntries } from '../data/playerSearchIndex'
import { useMatches } from '../contexts/MatchesContext'
import { useAppearance } from '../contexts/AppearanceContext'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { useLocalStorageState } from '../hooks/useLocalStorage'
import { useSportMonksLeagueStandings } from '../hooks/useSportMonksLeagueStandings'
import { useSportMonksSeasonTopscorers } from '../hooks/useSportMonksSeasonTopscorers'
import { getSportMonksToken } from '../utils/apiTokens'
import {
  getStandingsForLeague,
  isRankingsLeagueId,
  type RankingsLeagueId,
} from '../data/leagueStandings'
import { competitionThemes } from '../data/competitionThemes'
import { competitionFullName } from '../utils/competitionRoundLabel'
import { translateSportMonksPhaseLabel } from '../utils/sportMonksRoundFr'
import { TALKFOOT_COMP_COUNTRY, TALKFOOT_COMP_FLAG } from '../data/talkFootCompetitions'
import { CompetitionMark } from '../components/brand/CompetitionMark'
import { CompactStandingsTable } from '../components/rankings/CompactStandingsTable'
import { FormStandingsTable } from '../components/rankings/FormStandingsTable'
import { CompetitionTopscorersBoard } from '../components/rankings/CompetitionTopscorersBoard'
import { formBoardFromMatches, venueStandingsFromMatches } from '../utils/competitionBoardSplits'
import { projectLeagueStandingsFromTodayMatches } from '../utils/liveStandingsProjection'
import { cn } from '../utils/cn'
import { Card } from '../components/ui/Card'
import { CalendarMatchRow } from '../components/match/CalendarMatchRow'
import { footballSeasonLabel } from '../utils/talkFootMatchWhen'
import { groupMatchesByDay, matchRoundNumber, uniqueRoundNumbers } from '../utils/competitionMatchGroups'

type HubTab = 'matchs' | 'classement' | 'tours' | 'resultats'
type ClassementSub = 'general' | 'buteurs' | 'domicile' | 'exterieur' | 'forme'

const TABS: { id: HubTab; label: string }[] = [
  { id: 'matchs', label: 'Matchs' },
  { id: 'classement', label: 'Classement' },
  { id: 'resultats', label: 'Résultats' },
]

const CDF_TABS: { id: HubTab; label: string }[] = [
  { id: 'matchs', label: 'Matchs' },
  { id: 'tours', label: 'Tableau' },
  { id: 'resultats', label: 'Résultats' },
]

const SUBS: { id: ClassementSub; label: string }[] = [
  { id: 'general', label: 'Général' },
  { id: 'buteurs', label: 'Buteurs' },
  { id: 'domicile', label: 'Domicile' },
  { id: 'exterieur', label: 'Extérieur' },
  { id: 'forme', label: 'Forme' },
]

export function CompetitionPage() {
  const { competitionId = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const { matches, loading, hydrated } = useMatches()
  const { favoriteLeagueId, favoriteClubIds } = useFanPreferences()
  const [starredIds, setStarredIds] = useLocalStorageState<string[]>(
    'talkfoot.starredCompetitions.v1',
    [],
    Array.isArray,
  )

  const tabs = competitionId === 'cdf' ? CDF_TABS : TABS
  const tabRaw = searchParams.get('onglet') ?? 'matchs'
  const tab: HubTab = tabs.some((t) => t.id === tabRaw) ? (tabRaw as HubTab) : 'matchs'
  const [sub, setSub] = useState<ClassementSub>('general')

  const theme = competitionThemes[competitionId]
  const name = competitionFullName(competitionId, theme?.name)
  const country = TALKFOOT_COMP_COUNTRY[competitionId] ?? ''
  const starred = starredIds.includes(competitionId) || favoriteLeagueId === competitionId
  const rankingsId: RankingsLeagueId | null = isRankingsLeagueId(competitionId) ? competitionId : null

  const {
    standingsRows,
    standingsSource,
    standingsLoading,
    standingsError,
  } = useSportMonksLeagueStandings(rankingsId)

  const hasToken = Boolean(getSportMonksToken())
  const { topscorers, topscorersLoading } = useSportMonksSeasonTopscorers(
    rankingsId,
    Boolean(rankingsId) && hasToken && tab === 'classement' && sub === 'buteurs',
  )
  useEffect(() => {
    if (!topscorers.length) return
    upsertPlayerSearchEntries(
      topscorers.map((r) => ({
        playerId: r.playerId,
        name: r.name,
        photoUrl: r.photoUrl,
        teamId: r.teamId,
        teamName: r.team,
        teamLogoUrl: r.teamLogo,
        position: r.position,
        nationality: r.nationality,
      })),
    )
  }, [topscorers])

  const mockStandings = useMemo(
    () => (rankingsId ? getStandingsForLeague(rankingsId) : []),
    [rankingsId],
  )
  const standings = useMemo(() => {
    if (!rankingsId) return []
    const base = standingsRows.length ? standingsRows : mockStandings
    // Live SM = déjà à jour (sinon +1 PJ fantôme, ex. Barça à 7).
    if (standingsSource === 'live') return base
    return projectLeagueStandingsFromTodayMatches(base, matches, rankingsId)
  }, [rankingsId, standingsRows, standingsSource, mockStandings, matches])
  const formBoard = useMemo(
    () => formBoardFromMatches(standings, matches, competitionId),
    [standings, matches, competitionId],
  )
  const homeBoard = useMemo(
    () => venueStandingsFromMatches(standings, matches, competitionId, 'home'),
    [standings, matches, competitionId],
  )
  const awayBoard = useMemo(
    () => venueStandingsFromMatches(standings, matches, competitionId, 'away'),
    [standings, matches, competitionId],
  )

  const pool = useMemo(
    () => matches.filter((m) => m.competition.id === competitionId),
    [matches, competitionId],
  )
  const liveNow = useMemo(() => pool.filter((m) => m.status === 'live'), [pool])
  const upcomingAll = useMemo(
    () =>
      [...pool]
        .filter((m) => m.status !== 'finished')
        .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt)),
    [pool],
  )
  const results = useMemo(
    () =>
      [...pool]
        .filter((m) => m.status === 'finished')
        .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt)),
    [pool],
  )
  const upcomingRounds = useMemo(() => uniqueRoundNumbers(upcomingAll), [upcomingAll])
  const resultRounds = useMemo(() => uniqueRoundNumbers(results).sort((a, b) => b - a), [results])
  const defaultUpRound =
    (liveNow[0] ? matchRoundNumber(liveNow[0]) : 0) ||
    (upcomingAll[0] ? matchRoundNumber(upcomingAll[0]) : 0) ||
    upcomingRounds[0] ||
    0
  const defaultResRound = resultRounds[0] ?? 0
  const [upRound, setUpRound] = useState<number | null>(null)
  const [resRound, setResRound] = useState<number | null>(null)
  const selectedUp = upRound ?? defaultUpRound
  const selectedRes = resRound ?? defaultResRound
  const upcomingInRound = useMemo(() => {
    if (!upcomingRounds.length) return upcomingAll.filter((m) => m.status !== 'live')
    return upcomingAll.filter((m) => m.status !== 'live' && matchRoundNumber(m) === selectedUp)
  }, [upcomingAll, upcomingRounds.length, selectedUp])
  const resultsInRound = useMemo(() => {
    if (!resultRounds.length) return results
    return results.filter((m) => matchRoundNumber(m) === selectedRes)
  }, [results, resultRounds.length, selectedRes])

  const setTab = (next: HubTab) => {
    setSearchParams(next === 'matchs' ? {} : { onglet: next }, { replace: true })
  }

  const toggleStar = () => {
    setStarredIds((prev) =>
      prev.includes(competitionId) ? prev.filter((x) => x !== competitionId) : [...prev, competitionId],
    )
  }

  if (!theme && !pool.length && hydrated && !loading) {
    return (
      <div className="mx-auto max-w-tf-wide space-y-3 pb-10">
        <p className="text-sm font-bold">Compétition inconnue.</p>
        <Link to="/rankings" className="text-sm font-black text-tf-electric-deep">
          Voir les classements
        </Link>
      </div>
    )
  }

  const seasonLabel = footballSeasonLabel()
  const flag = TALKFOOT_COMP_FLAG[competitionId] ?? ''

  return (
    <div className="mx-auto w-full max-w-tf-wide space-y-3 pb-10">
      <header className="flex items-start gap-3">
        <CompetitionMark competitionId={competitionId} size={48} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-tf-2xl font-black tracking-tight text-tf-app-fg">{name}</h1>
          <p className="text-[12px] font-semibold text-tf-app-muted">
            {[flag, country].filter(Boolean).join(' ')}
            {country ? ' · ' : flag ? ' · ' : ''}
            {seasonLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleStar}
          className={cn(
            'min-h-11 rounded-xl px-3 text-lg',
            starred ? 'text-sky-300' : 'text-tf-app-muted',
          )}
          aria-label={starred ? 'Retirer de Tes compètes' : 'Ajouter à Tes compètes'}
        >
          {starred ? '★' : '☆'}
        </button>
      </header>

      <nav className={cn('grid grid-cols-3 gap-1 rounded-2xl border p-1', L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-white/[0.04]')}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'min-h-10 rounded-xl text-[11px] font-black uppercase tracking-wide',
              tab === t.id
                ? 'bg-tf-cta text-white'
                : L
                  ? 'text-tf-dark/70'
                  : 'text-sky-100/80',
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'classement' ? (
        <div className="space-y-3">
          <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SUBS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSub(s.id)}
                className={cn(
                  'shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold',
                  sub === s.id
                    ? L
                      ? 'bg-sky-100 text-[#0a223a] ring-1 ring-sky-300'
                      : 'bg-white/18 text-white ring-1 ring-white/25'
                    : L
                      ? 'border border-tf-dark/10 text-[#3d5670]'
                      : 'border border-white/15 text-tf-app-muted',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          {!rankingsId ? (
            <Card className="p-5 text-center" elevation="soft">
              <p className="text-sm font-bold">Pas de classement pour cette compétition.</p>
            </Card>
          ) : sub === 'buteurs' ? (
            topscorersLoading ? (
              <p className="text-sm font-semibold text-tf-app-muted">Chargement des buteurs…</p>
            ) : (
              <CompetitionTopscorersBoard leagueId={rankingsId} rows={topscorers} />
            )
          ) : sub === 'domicile' ? (
            <CompactStandingsTable
              leagueId={rankingsId}
              rows={homeBoard}
              highlightTeamIds={favoriteClubIds}
              showZones={false}
            />
          ) : sub === 'exterieur' ? (
            <CompactStandingsTable
              leagueId={rankingsId}
              rows={awayBoard}
              highlightTeamIds={favoriteClubIds}
              showZones={false}
            />
          ) : sub === 'forme' ? (
            <FormStandingsTable
              leagueId={rankingsId}
              rows={formBoard}
              highlightTeamIds={favoriteClubIds}
            />
          ) : standingsLoading && standings.length === 0 ? (
            <p className="text-sm font-semibold text-tf-app-muted">Chargement du classement…</p>
          ) : standingsError && standings.length === 0 ? (
            <p className="text-sm font-semibold text-rose-300">{standingsError}</p>
          ) : (
            <CompactStandingsTable
              leagueId={rankingsId}
              rows={standings}
              highlightTeamIds={favoriteClubIds}
            />
          )}
        </div>
      ) : null}

      {tab === 'matchs' ? (
        <section className="space-y-3">
          {liveNow.length ? (
            <div className="space-y-2">
              <h2 className="text-[11px] font-black uppercase tracking-wider text-rose-400">En direct</h2>
              {liveNow.map((m) => (
                <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />
              ))}
            </div>
          ) : null}
          <RoundNav
            rounds={upcomingRounds}
            selected={selectedUp}
            onChange={(n) => setUpRound(n)}
          />
          {upcomingInRound.length === 0 && liveNow.length === 0 ? (
            <Card className="p-5 text-center" elevation="soft">
              <p className="text-sm font-bold">Aucun match à afficher</p>
            </Card>
          ) : (
            <div className="space-y-3">
              {selectedUp > 0 ? (
                <h2 className="text-[13px] font-black text-tf-app-fg">Journée {selectedUp}</h2>
              ) : null}
              {groupMatchesByDay(upcomingInRound).map((day) => (
                <div key={day.dayKey} className="space-y-2">
                  <h3 className={cn('text-[12px] font-bold', L ? 'text-[#3d5670]' : 'text-sky-200/85')}>{day.heading}</h3>
                  {day.matches.map((m) => (
                    <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {tab === 'tours' ? (
        <section className="space-y-3">
          {pool.length === 0 ? (
            <Card className="p-5 text-center" elevation="soft">
              <p className="text-sm font-bold">Tableau des tours à venir.</p>
            </Card>
          ) : (
            Object.entries(
              pool.reduce<Record<string, typeof pool>>((acc, m) => {
                const key = translateSportMonksPhaseLabel(m.roundName || m.stageName) || 'Tours'
                acc[key] = [...(acc[key] ?? []), m]
                return acc
              }, {}),
            ).map(([round, list]) => (
              <div key={round} className="space-y-2">
                <h2 className={cn('text-[11px] font-black uppercase tracking-wider', L ? 'text-[#3d5670]' : 'text-sky-200/80')}>{round}</h2>
                {list.map((m) => (
                  <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />
                ))}
              </div>
            ))
          )}
        </section>
      ) : null}

      {tab === 'resultats' ? (
        <section className="space-y-3">
          <RoundNav rounds={resultRounds} selected={selectedRes} onChange={(n) => setResRound(n)} />
          {resultsInRound.length === 0 ? (
            <Card className="p-5 text-center" elevation="soft">
              <p className="text-sm font-bold">Pas encore de résultats</p>
            </Card>
          ) : (
            <div className="space-y-3">
              {selectedRes > 0 ? (
                <h2 className="text-[13px] font-black text-tf-app-fg">Journée {selectedRes}</h2>
              ) : null}
              {groupMatchesByDay(resultsInRound).map((day) => (
                <div key={day.dayKey} className="space-y-2">
                  <h3 className={cn('text-[12px] font-bold', L ? 'text-[#3d5670]' : 'text-sky-200/85')}>{day.heading}</h3>
                  {day.matches.map((m) => (
                    <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <p className="pt-2 text-center text-[11px] font-semibold text-tf-app-muted">
        <Link to="/rankings" className="hover:underline">
          Toutes les compétitions
        </Link>
      </p>
    </div>
  )
}

function RoundNav({
  rounds,
  selected,
  onChange,
}: {
  rounds: number[]
  selected: number
  onChange: (n: number) => void
}) {
  if (rounds.length === 0) return null
  const i = rounds.indexOf(selected)
  const idx = i >= 0 ? i : 0
  const prev = rounds[idx - 1]
  const next = rounds[idx + 1]
  return (
    <div className="flex items-center justify-center gap-4 py-1">
      <button
        type="button"
        disabled={prev == null}
        onClick={() => prev != null && onChange(prev)}
        className="min-h-10 min-w-10 rounded-xl text-lg font-black text-tf-app-fg disabled:opacity-30"
        aria-label="Journée précédente"
      >
        ‹
      </button>
      <span className="min-w-[4.5rem] text-center text-sm font-black tabular-nums text-tf-app-fg">
        J{selected || '—'}
      </span>
      <button
        type="button"
        disabled={next == null}
        onClick={() => next != null && onChange(next)}
        className="min-h-10 min-w-10 rounded-xl text-lg font-black text-tf-app-fg disabled:opacity-30"
        aria-label="Journée suivante"
      >
        ›
      </button>
    </div>
  )
}
