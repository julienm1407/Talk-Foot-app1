import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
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
import { competitionHubPath, TALKFOOT_COMP_COUNTRY, TALKFOOT_COMP_FLAG } from '../data/talkFootCompetitions'
import { CompetitionMark } from '../components/brand/CompetitionMark'
import { CompactStandingsTable } from '../components/rankings/CompactStandingsTable'
import { projectLeagueStandingsFromTodayMatches } from '../utils/liveStandingsProjection'
import { cn } from '../utils/cn'
import { Card } from '../components/ui/Card'
import { CalendarMatchRow } from '../components/match/CalendarMatchRow'
import { matchCalendarDayKeyParis } from '../utils/time'

type HubTab = 'matchs' | 'classement' | 'tours' | 'resultats' | 'calendrier'
type ClassementSub = 'general' | 'buteurs' | 'domicile' | 'exterieur' | 'forme'

const TABS: { id: HubTab; label: string }[] = [
  { id: 'matchs', label: 'Matchs' },
  { id: 'classement', label: 'Classement' },
  { id: 'resultats', label: 'Résultats' },
  { id: 'calendrier', label: 'Calendrier' },
]

const CDF_TABS: { id: HubTab; label: string }[] = [
  { id: 'matchs', label: 'Matchs' },
  { id: 'tours', label: 'Tableau' },
  { id: 'resultats', label: 'Résultats' },
  { id: 'calendrier', label: 'Calendrier' },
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
    standingsSeasonMeta,
    standingsLoading,
    standingsError,
  } = useSportMonksLeagueStandings(rankingsId)

  const hasToken = Boolean(getSportMonksToken())
  const { topscorers, topscorersLoading } = useSportMonksSeasonTopscorers(
    rankingsId,
    Boolean(rankingsId) && hasToken && tab === 'classement' && sub === 'buteurs',
  )

  const mockStandings = useMemo(
    () => (rankingsId ? getStandingsForLeague(rankingsId) : []),
    [rankingsId],
  )
  const standings = useMemo(() => {
    if (!rankingsId) return []
    const base = standingsRows.length ? standingsRows : mockStandings
    return projectLeagueStandingsFromTodayMatches(base, matches, rankingsId)
  }, [rankingsId, standingsRows, mockStandings, matches])

  const pool = useMemo(
    () => matches.filter((m) => m.competition.id === competitionId),
    [matches, competitionId],
  )
  const todayKey = matchCalendarDayKeyParis(new Date())
  const matchsTab = useMemo(() => {
    const today = pool.filter((m) => matchCalendarDayKeyParis(m.kickoffAt) === todayKey)
    if (today.length) return today
    return [...pool]
      .filter((m) => m.status !== 'finished')
      .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
      .slice(0, 12)
  }, [pool, todayKey])
  const results = useMemo(
    () =>
      [...pool]
        .filter((m) => m.status === 'finished')
        .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt))
        .slice(0, 20),
    [pool],
  )
  const upcoming = useMemo(
    () =>
      [...pool]
        .filter((m) => m.status === 'upcoming')
        .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
        .slice(0, 24),
    [pool],
  )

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

  const seasonLabel = standingsSeasonMeta?.seasonName?.trim() || '2025-26'

  return (
    <div className="mx-auto w-full max-w-tf-wide space-y-3 pb-10">
      <header className="flex items-start gap-3">
        <CompetitionMark competitionId={competitionId} size={48} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-tf-2xl font-black tracking-tight text-tf-app-fg">{name}</h1>
          <p className="text-[12px] font-semibold text-tf-app-muted">
            {country ? `${TALKFOOT_COMP_FLAG[competitionId] ?? ''} ${country} · `.trim() : ''}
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

      <nav className="grid grid-cols-4 gap-1 rounded-2xl border border-white/12 bg-white/[0.04] p-1">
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
                    ? 'bg-white/18 text-white ring-1 ring-white/25'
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
              <div className="overflow-hidden rounded-2xl border border-white/12">
                <table className="w-full table-fixed text-[12px]">
                  <thead>
                    <tr className="text-[10px] font-black uppercase tracking-wide text-sky-200/70">
                      <th className="w-8 px-2 py-2 text-left">#</th>
                      <th className="px-2 py-2 text-left">Joueur</th>
                      <th className="w-10 px-2 py-2 text-right">Buts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topscorers.slice(0, 20).map((r) => (
                      <tr key={r.playerId} className="odd:bg-white/[0.03]">
                        <td className="px-2 py-1.5 font-black tabular-nums">{r.rank}</td>
                        <td className="min-w-0 truncate px-2 py-1.5 font-bold">{r.name}</td>
                        <td className="px-2 py-1.5 text-right font-black tabular-nums">{r.goals}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {topscorers.length === 0 ? (
                  <p className="px-3 py-4 text-center text-sm font-semibold text-tf-app-muted">
                    Buteurs indisponibles pour le moment.
                  </p>
                ) : null}
              </div>
            )
          ) : sub === 'domicile' || sub === 'exterieur' ? (
            <Card className="p-5 text-center" elevation="soft">
              <p className="text-sm font-bold">
                Split {sub === 'domicile' ? 'domicile' : 'extérieur'} bientôt — le général reste la référence.
              </p>
            </Card>
          ) : sub === 'forme' ? (
            <div className="overflow-hidden rounded-2xl border border-white/12">
              <table className="w-full table-fixed text-[12px]">
                <thead>
                  <tr className="text-[10px] font-black uppercase tracking-wide text-sky-200/70">
                    <th className="w-8 px-2 py-2 text-left">#</th>
                    <th className="px-2 py-2 text-left">Équipe</th>
                    <th className="w-[5.5rem] px-2 py-2 text-right">Forme</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((row) => (
                    <tr key={row.teamId} className="odd:bg-white/[0.03]">
                      <td className="px-2 py-1.5 font-black tabular-nums">{row.rank}</td>
                      <td className="truncate px-2 py-1.5 font-bold">{row.displayName ?? row.teamId}</td>
                      <td className="px-2 py-1.5 text-right font-black tracking-widest">
                        {row.form.join('')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : standingsLoading && standings.length === 0 ? (
            <p className="text-sm font-semibold text-tf-app-muted">Chargement du classement…</p>
          ) : standingsError && standings.length === 0 ? (
            <p className="text-sm font-semibold text-rose-300">{standingsError}</p>
          ) : (
            <>
              <CompactStandingsTable
                leagueId={rankingsId}
                rows={standings}
                highlightTeamIds={favoriteClubIds}
              />
              {competitionId === 'ucl' || competitionId === 'uel' || competitionId === 'uecl' ? null : (
              <p className="text-[10px] font-semibold text-tf-app-muted">
                Rail : LDC · Europa · Conference · barrage · relégation
              </p>
              )}
            </>
          )}
        </div>
      ) : null}

      {tab === 'matchs' ? (
        <section className="space-y-2">
          {matchsTab.length === 0 ? (
            <Card className="p-5 text-center" elevation="soft">
              <p className="text-sm font-bold">Aucun match à afficher</p>
            </Card>
          ) : (
            matchsTab.map((m) => <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />)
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
                const key = m.roundName || m.stageName || 'Tours'
                acc[key] = [...(acc[key] ?? []), m]
                return acc
              }, {}),
            ).map(([round, list]) => (
              <div key={round} className="space-y-2">
                <h2 className="text-[11px] font-black uppercase tracking-wider text-sky-200/80">{round}</h2>
                {list.map((m) => (
                  <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />
                ))}
              </div>
            ))
          )}
        </section>
      ) : null}

      {tab === 'resultats' ? (
        <section className="space-y-2">
          {results.length === 0 ? (
            <Card className="p-5 text-center" elevation="soft">
              <p className="text-sm font-bold">Pas encore de résultats</p>
            </Card>
          ) : (
            results.map((m) => <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />)
          )}
        </section>
      ) : null}

      {tab === 'calendrier' ? (
        <section className="space-y-2">
          {upcoming.length === 0 ? (
            <Card className="p-5 text-center" elevation="soft">
              <p className="text-sm font-bold">Calendrier vide pour l’instant</p>
            </Card>
          ) : (
            upcoming.map((m) => <CalendarMatchRow key={m.id} match={m} favoriteClubIds={favoriteClubIds} />)
          )}
        </section>
      ) : null}

      <p className="pt-2 text-center text-[11px] font-semibold text-tf-app-muted">
        <Link to={competitionHubPath('ligue-1', 'classement')} className="hover:underline">
          Plus de classements
        </Link>
        {' · '}
        <Link to="/rankings" className="hover:underline">
          Toutes les compétitions
        </Link>
      </p>
    </div>
  )
}
