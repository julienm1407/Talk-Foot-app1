import { useMemo, useState, useEffect } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { playerPathForId } from '../../utils/playerRoute'
import { upsertPlayerSearchEntries } from '../../data/playerSearchIndex'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Card } from '../ui/Card'
import { competitionThemes } from '../../data/competitionThemes'
import {
  RANKINGS_LEAGUE_IDS,
  UEFA_CUP_LEAGUE_IDS,
  getStandingsForLeague,
  isRankingsLeagueId,
  type RankingsLeagueId,
} from '../../data/leagueStandings'
import { LeagueStandingsTable } from './LeagueStandingsTable'
import { LeagueTopscorersTable } from './LeagueTopscorersTable'
import { StandingsInsightsStrip } from './StandingsInsightsStrip'
import { RankingsScatterQuadrant } from './RankingsScatterQuadrant'
import { PointsVsRecentFormChart } from './PointsVsRecentFormChart'
import { RankingsCrossMatrix } from './RankingsCrossMatrix'
import { cn } from '../../utils/cn'
import { SectionIntro } from '../ui/SectionIntro'
import { useSportMonksLeagueStandings } from '../../hooks/useSportMonksLeagueStandings'
import { useSportMonksSeasonTopscorers } from '../../hooks/useSportMonksSeasonTopscorers'
import { getSportMonksToken } from '../../utils/apiTokens'
import { useAppearance } from '../../contexts/AppearanceContext'
import { useMatches } from '../../contexts/MatchesContext'
import { projectLeagueStandingsFromTodayMatches } from '../../utils/liveStandingsProjection'

type MainTab = 'ligues' | 'forme'
type LeagueBoardTab = 'table' | 'scorers'

/** Libellés courts pour les pastilles (les noms complets restent dans le thème / carte). */
const RANKINGS_PILL_LABEL: Partial<Record<RankingsLeagueId, string>> = {
  ucl: 'LDC',
  uel: 'Europa',
  uecl: 'Conference',
}

/** Classements Big 5 + coupes UEFA — affiché hors mode Coupe du Monde 2026. */
export function RankingsLeaguesView() {
  const { appearance } = useAppearance()
  const [searchParams] = useSearchParams()
  const L = appearance === 'light'
  const [mainTab, setMainTab] = useState<MainTab>('ligues')
  const [leagueId, setLeagueId] = useState<RankingsLeagueId>('ligue-1')
  const [boardTab, setBoardTab] = useState<LeagueBoardTab>('table')
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()

  const leagueFromUrl = searchParams.get('league')?.trim() ?? ''
  useEffect(() => {
    if (!leagueFromUrl) return
    if (isRankingsLeagueId(leagueFromUrl)) setLeagueId(leagueFromUrl)
  }, [leagueFromUrl])

  const {
    standingsRows,
    standingsSource,
    standingsSeasonMeta,
    standingsPreSeason,
    standingsLoading,
    standingsError,
  } = useSportMonksLeagueStandings(leagueId)

  const mockStandings = useMemo(() => getStandingsForLeague(leagueId), [leagueId])
  const hasToken = Boolean(getSportMonksToken())
  const { topscorers, topscorersLoading, topscorersError } = useSportMonksSeasonTopscorers(
    leagueId,
    hasToken && boardTab === 'scorers',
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
  const isUefaCup = (UEFA_CUP_LEAGUE_IDS as readonly string[]).includes(leagueId)
  const { matches } = useMatches()
  const standings = useMemo(() => {
    const base = hasToken ? standingsRows : isUefaCup ? standingsRows : mockStandings
    if (standingsSource === 'live') return base
    return projectLeagueStandingsFromTodayMatches(base, matches, leagueId)
  }, [hasToken, standingsRows, standingsSource, isUefaCup, mockStandings, matches, leagueId])
  const seasonStartLabel = standingsSeasonMeta?.seasonStartsAt
    ? new Date(`${standingsSeasonMeta.seasonStartsAt}T12:00:00`).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : undefined
  const dataSourceLabel =
    standingsRows.length
      ? standingsSeasonMeta?.seasonName?.trim() || 'Classement en direct'
      : hasToken
        ? 'Classement indisponible pour le moment'
        : 'Données d’illustration'

  const theme = competitionThemes[leagueId]

  const tabClass = (t: MainTab) =>
    cn(
      'min-h-11 flex-1 rounded-2xl px-3 py-2.5 text-center text-xs font-black transition sm:min-h-0 sm:flex-none sm:px-5 sm:text-sm',
      mainTab === t
        ? 'bg-tf-dark text-white shadow-sm'
        : 'border border-tf-dark/25 bg-white text-tf-dark hover:bg-tf-grey-pastel/40',
    )

  const matrixCaption = standingsRows.length
    ? 'Indicateurs dérivés du classement affiché.'
    : hasToken
      ? 'Classement indisponible pour le moment.'
      : 'Données d’illustration — le classement réel s’affiche avec une source API configurée.'

  const leaguePills = (compact: boolean) =>
    RANKINGS_LEAGUE_IDS.map((id) => {
      const th = competitionThemes[id]
      const active = leagueId === id
      return (
        <button
          key={id}
          type="button"
          onClick={() => setLeagueId(id)}
          className={cn(
            'rounded-2xl border-2 font-black transition',
            compact ? 'px-3 py-2 text-[11px] sm:px-4 sm:text-xs' : 'px-4 py-2 text-xs sm:text-sm',
            active
              ? L
                ? 'border-tf-dark bg-tf-dark text-white shadow-md'
                : 'border-sky-300/45 bg-sky-500/20 text-white shadow-md'
              : L
                ? 'border-tf-grey-pastel/60 bg-white text-tf-dark hover:border-tf-electric/35'
                : 'border-white/20 bg-white/[0.06] text-sky-100 hover:border-sky-300/40 hover:bg-white/[0.1]',
          )}
          style={
            active && th
              ? { borderColor: th.accent, backgroundColor: th.accent }
              : undefined
          }
        >
          {RANKINGS_PILL_LABEL[id] ?? th?.name ?? id}
        </button>
      )
    })

  return (
    <div className="space-y-6">
      <SectionIntro
        section="rankings"
        titleAs="h1"
        uppercaseTitle={false}
        eyebrow="Classements"
        title="Ligues & coupes · Forme"
        description="Big 5, Ligue des champions, Europa, Conference — classements et analyses de forme."
      />

      <p className="rounded-2xl border border-tf-electric/25 bg-tf-electric-soft/35 px-4 py-3 text-sm font-semibold text-tf-dark">
        Classement des pronostiqueurs (points, victoires) :{' '}
        <Link to="/pronostic?vue=classement" className="font-black text-tf-cta underline-offset-2 hover:underline">
          Pronostic → Classement pronostiqueurs
        </Link>
        .
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" role="tablist" aria-label="Sections classements">
        <button type="button" className={tabClass('ligues')} onClick={() => setMainTab('ligues')}>
          Ligues & coupes
        </button>
        <button type="button" className={tabClass('forme')} onClick={() => setMainTab('forme')}>
          Dashboard forme
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {mainTab === 'ligues' ? (
          <motion.div
            key="tab-ligues"
            className="space-y-4"
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
            exit={reducedMotion ? {} : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <div className="flex flex-wrap gap-2">{leaguePills(false)}</div>

            {!hasToken ? (
              <p className="rounded-2xl border border-sky-300/50 bg-sky-50 px-4 py-3 text-sm font-bold text-sky-950">
                Pour afficher les vrais classements :{' '}
                <Link to="/settings/donnees#tf-sportmonks-cle" className="underline underline-offset-2">
                  configure ta source de données
                </Link>
                . En attendant, le tableau ci-dessous reste une illustration (Big 5).
              </p>
            ) : null}

            {standingsError ? (
              <p className="rounded-2xl border border-amber-400/50 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">
                Classement temporairement indisponible. Réessaie dans un instant.
              </p>
            ) : null}

            {hasToken && standingsPreSeason ? (
              <p className="rounded-2xl border border-sky-300/50 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-950">
                Championnat en pause —{' '}
                {seasonStartLabel
                  ? `la saison reprend le ${seasonStartLabel}.`
                  : 'les championnats reprennent fin août.'}{' '}
                Le tableau liste les clubs inscrits (0 match joué pour l’instant).
              </p>
            ) : null}

            {hasToken && !standingsLoading && !standingsRows.length ? (
              <p className="rounded-2xl border border-sky-300/50 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-950">
                Aucun classement disponible pour cette compétition en ce moment.
              </p>
            ) : null}

            {standingsLoading ? (
              <p className="text-sm font-semibold text-tf-grey">Chargement du classement…</p>
            ) : null}

            {standings.length ? <StandingsInsightsStrip leagueId={leagueId} rows={standings} /> : null}

            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.04 }}
            >
              <Card className="overflow-hidden p-4 sm:p-5" elevation="soft" tone="solid">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-black text-tf-app-fg sm:text-xl">
                      {theme?.name ?? leagueId}
                    </h2>
                    <p className="text-xs font-semibold text-tf-app-muted">
                      {boardTab === 'scorers' ? 'Meilleurs buteurs · saison en cours' : dataSourceLabel}
                    </p>
                  </div>
                  <div
                    className="flex rounded-2xl border border-[color:var(--tf-c30-border)] bg-[color:rgb(var(--tf-app-fg-rgb)/0.04)] p-1"
                    role="tablist"
                    aria-label="Classement ou buteurs"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={boardTab === 'table'}
                      onClick={() => setBoardTab('table')}
                      className={cn(
                        'rounded-xl px-3 py-1.5 text-[11px] font-black sm:text-xs',
                        boardTab === 'table'
                          ? 'bg-tf-dark text-white shadow-sm'
                          : 'text-tf-app-muted hover:text-tf-app-fg',
                      )}
                    >
                      Classement
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={boardTab === 'scorers'}
                      onClick={() => setBoardTab('scorers')}
                      className={cn(
                        'rounded-xl px-3 py-1.5 text-[11px] font-black sm:text-xs',
                        boardTab === 'scorers'
                          ? 'bg-tf-dark text-white shadow-sm'
                          : 'text-tf-app-muted hover:text-tf-app-fg',
                      )}
                    >
                      Meilleur buteur
                    </button>
                  </div>
                </div>
                {boardTab === 'scorers' ? (
                  <>
                    {topscorersLoading ? (
                      <p className="text-sm font-semibold text-tf-grey">Chargement des buteurs…</p>
                    ) : null}
                    {topscorersError && !topscorers.length ? (
                      <p className="rounded-2xl border border-amber-400/50 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">
                        Buteurs temporairement indisponibles.
                      </p>
                    ) : null}
                    {topscorers.length ? (
                      <LeagueTopscorersTable
                        leagueId={leagueId}
                        rows={topscorers}
                        onPlayerClick={(row) => navigate(playerPathForId(row.playerId))}
                      />
                    ) : !topscorersLoading && !topscorersError ? (
                      <p className="text-sm font-semibold text-tf-grey">Aucun buteur pour cette compétition.</p>
                    ) : null}
                  </>
                ) : (
                  <LeagueStandingsTable leagueId={leagueId} rows={standings} dataSourceLabel={dataSourceLabel} />
                )}
              </Card>
            </motion.div>
          </motion.div>
        ) : null}

        {mainTab === 'forme' ? (
          <motion.div
            key="tab-forme"
            className="space-y-4"
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
            exit={reducedMotion ? {} : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <div className="flex flex-wrap gap-2">{leaguePills(true)}</div>

            {standings.length ? <StandingsInsightsStrip leagueId={leagueId} rows={standings} /> : null}

            {standingsError ? (
              <p className="rounded-2xl border border-amber-400/50 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">
                Classement temporairement indisponible.
              </p>
            ) : null}
            {standingsLoading ? (
              <p className="text-sm font-semibold text-tf-grey">Chargement du classement…</p>
            ) : null}

            <p className="text-xs font-semibold leading-relaxed text-tf-grey">
              <strong className="text-tf-dark">{theme?.name}</strong> — une matrice (tous les croisements utiles) et deux
              vues graphiques : profil buts et tension saison / forme récente. Le détail match par match reste dans l’onglet
              « Ligues & coupes ».
            </p>

            <RankingsCrossMatrix rows={standings} leagueId={leagueId} caption={matrixCaption} />

            <motion.div
              className="grid gap-3 lg:grid-cols-2"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.04 }}
            >
              <RankingsScatterQuadrant
                rows={standings}
                leagueId={leagueId}
                subtitle={standingsRows.length ? 'Relatif à cette ligue' : 'Illustration'}
                accent={theme?.accent2}
              />
              <PointsVsRecentFormChart rows={standings} leagueId={leagueId} accent={theme?.accent2} />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

    </div>
  )
}
