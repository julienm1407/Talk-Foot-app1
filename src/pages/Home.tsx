import { useMatches } from '../contexts/MatchesContext'
import { useArticles } from '../contexts/ArticlesContext'
import { useDebates } from '../contexts/DebatesContext'
import { Link, useNavigate } from 'react-router-dom'
import { useSupporterGroups } from '../hooks/useSupporterGroups'
import { CreateGroupModal } from '../components/group/CreateGroupModal'
import { useEffect, useMemo, useState } from 'react'
import { useLiveEncartSimulation } from '../hooks/useLiveEncartSimulation'
import { cn } from '../utils/cn'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { sortGroupsByFanAffinity, filterDiscoverableGroups } from '../utils/groupAccess'
import { filterNewsForFan } from '../utils/filterNews'
import { pickTalkFootHomeBoard, rememberTalkFootFeaturedIds } from '../utils/talkFootMatchOfTheDay'
import { pickHomeDebatesOfTheDay } from '../utils/dailyDebateRotation'
import { useMatchDebateContext } from '../hooks/useMatchDebateContext'
import { toParisDayKey } from '../utils/dailyTokenBonus'
import { useSupporterTintMode } from '../hooks/useSupporterTintMode'
import { ALL_CLUBS_BY_ID } from '../data/allClubsCatalog'
import { HomeDesktopExperience } from '../components/home/HomeDesktopExperience'
import { HomeMobileExperience } from '../components/mobile/HomeMobileExperience'
import { useAppearance } from '../contexts/AppearanceContext'
import { useIsMobileTouchViewport } from '../hooks/useIsMobileTouchViewport'
import { getSportMonksTokenSource } from '../utils/apiTokens'
import { useOptionalSeasonMode } from '../contexts/SeasonModeContext'
import { CdmTodayMatches } from '../components/cdm/CdmTodayMatches'
import { CdmNationsRail } from '../components/cdm/CdmNationsRail'
import { FavoriteNationsHomeSection } from '../components/cdm/FavoriteNationsHomeSection'
import { TF_FOCUS_VISIBLE } from '../theme/designSystem'
import {
  sortLiveMatchesFavoriteFirst,
  sortUpcomingMatchesFavoriteFirst,
} from '../utils/sortMatchesFavoriteFirst'

export function HomePage() {
  const navigate = useNavigate()
  const { carouselMatches, matches, loading, hydrated } = useMatches()
  const { groups, createGroup, isJoined } = useSupporterGroups()
  const { articles: publishedArticles, loading: articlesLoading } = useArticles()
  const { debates, trendingDebates, loading: debatesLoading } = useDebates()
  const {
    favoriteLeagueId,
    favoriteClubIds,
    hideRivalSalons,
    setHideRivalSalons,
  } = useFanPreferences()
  const { supporterTintActive, team } = useSupporterTintMode()
  const { appearance } = useAppearance()
  const isMobileTouch = useIsMobileTouchViewport()
  const season = useOptionalSeasonMode()
  const isCdm = season?.isCdm2026 ?? false

  const accessPrefs = useMemo(
    () => ({
      favoriteClubIds,
      favoriteLeagueId,
      hideRivalSalons,
    }),
    [favoriteClubIds, favoriteLeagueId, hideRivalSalons],
  )

  const joinedGroupIds = useMemo(() => {
    const ids = new Set<string>()
    for (const g of groups) {
      if (isJoined(g.id) || g.createdBy === 'me') ids.add(g.id)
    }
    return ids
  }, [groups, isJoined])

  const visibleGroups = useMemo(
    () =>
      sortGroupsByFanAffinity(
        filterDiscoverableGroups(groups, accessPrefs, joinedGroupIds),
        accessPrefs,
      ),
    [groups, accessPrefs, joinedGroupIds],
  )

  const myCreatedGroups = useMemo(
    () => groups.filter((g) => isJoined(g.id) || g.createdBy === 'me'),
    [groups, isJoined],
  )

  const activeGroupsRail = visibleGroups.slice(0, 2)

  /**
   * En mode CDM 2026, on remplace les flux matchs nationaux par les seuls matchs
   * Coupe du Monde (`competition.id === 'wc-2026'`). Pendant la fenêtre du Mondial,
   * les championnats sont en pause — on ne veut pas montrer un encart vide.
   */
  const displayMatches = useMemo(
    () => (isCdm ? carouselMatches.filter((m) => m.competition.id === 'wc-2026') : carouselMatches),
    [carouselMatches, isCdm],
  )
  const displayMatchesFull = useMemo(
    () => (isCdm ? matches.filter((m) => m.competition.id === 'wc-2026') : matches),
    [matches, isCdm],
  )

  /** Teinte supporter ≠ fil messages : seul le fil équipe de cœur (Profil) filtre chats / top com. */
  const personalizedNews = useMemo(
    () =>
      filterNewsForFan(publishedArticles, favoriteLeagueId, favoriteClubIds, {
        demoteWorldCup: !isCdm,
      }),
    [publishedArticles, favoriteClubIds, favoriteLeagueId, isCdm],
  )

  const [createOpen, setCreateOpen] = useState(false)
  const [heroSlide, setHeroSlide] = useState(0)

  /** Hub : lives avec club de cœur en premier. */
  const hubLiveMatches = useMemo(
    () => sortLiveMatchesFavoriteFirst(
      displayMatches.filter((m) => m.status === 'live'),
      favoriteClubIds,
    ),
    [displayMatches, favoriteClubIds],
  )

  const hubLiveIds = hubLiveMatches.map((m) => m.id).join('|')
  useEffect(() => {
    // Réinitialiser l’index du hero quand le live mis en avant change.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset contrôlé du carousel multi-live
    setHeroSlide(0)
  }, [hubLiveIds])

  const talkFootBoard = useMemo(
    () => pickTalkFootHomeBoard(displayMatchesFull, new Date(), undefined, favoriteClubIds),
    [displayMatchesFull, favoriteClubIds],
  )
  const matchOfTheDay = talkFootBoard.featured
  const clubMatch = talkFootBoard.clubMatch
  const weekChocs = talkFootBoard.weekChocs
  const frenchInEurope = talkFootBoard.frenchInEurope
  const { context: matchDebateContext, loading: matchDebateContextLoading } =
    useMatchDebateContext(matchOfTheDay)
  const homeDebates = useMemo(() => {
    if (matchOfTheDay && matchDebateContextLoading) return []
    return pickHomeDebatesOfTheDay(
      debates,
      talkFootBoard,
      toParisDayKey(),
      new Date(),
      matchDebateContext,
    )
  }, [debates, talkFootBoard, matchOfTheDay, matchDebateContext, matchDebateContextLoading])
  const homeDebateOfTheDay = homeDebates[0] ?? null
  const moreHomeDebates = homeDebates.slice(1, 3)
  const alsoTonight = weekChocs.length ? weekChocs : talkFootBoard.alsoTonight
  const europeMultiplex = talkFootBoard.multiplex

  useEffect(() => {
    rememberTalkFootFeaturedIds([
      talkFootBoard.featured?.id,
      talkFootBoard.clubMatch?.id,
      ...talkFootBoard.weekChocs.map((m) => m.id),
      ...talkFootBoard.frenchInEurope.map((m) => m.id),
      talkFootBoard.weekMatch?.id,
      talkFootBoard.multiplex?.id,
    ])
  }, [talkFootBoard])

  const heroLiveMatch = useMemo(() => {
    if (matchOfTheDay?.status === 'live') return matchOfTheDay
    return hubLiveMatches[heroSlide] ?? hubLiveMatches[0] ?? null
  }, [matchOfTheDay, hubLiveMatches, heroSlide])
  const heroLiveSim = useLiveEncartSimulation(heroLiveMatch)

  const clubFocusLabel = useMemo(() => {
    if (favoriteClubIds.length === 0) return ''
    return favoriteClubIds
      .map((id) => ALL_CLUBS_BY_ID[id]?.shortName ?? id)
      .join(' · ')
  }, [favoriteClubIds])

  const supporterFocusUi = Boolean(supporterTintActive && team && favoriteClubIds.length > 0)

  /** Prochains matchs : créneau le plus proche d’abord, club de cœur prioritaire dans ce créneau. */
  const upcomingSortedForHome = useMemo(
    () => sortUpcomingMatchesFavoriteFirst(displayMatchesFull, favoriteClubIds),
    [displayMatchesFull, favoriteClubIds],
  )

  /** Sous le live : 2 lignes compactes rail, sans scroll horizontal */
  const upcomingUnderLiveStrip = useMemo(() => upcomingSortedForHome.slice(0, 2), [upcomingSortedForHome])

  /**
   * Bloc CDM 2026 complémentaire : matchs du jour + rail nations.
   *
   * Le hero CDM est affiché DANS le hub central (à la place des live championnats
   * en mode CDM). Ici on ajoute juste le contenu enrichi autour.
   */
  const cdmTopBlockMobile = isCdm ? (
    <div className="space-y-4">
      <FavoriteNationsHomeSection />
      <CdmTodayMatches />
      <CdmNationsRail variant="tile" title="Sélections CDM" hint="Drapeau + fiche pays" />
    </div>
  ) : null

  const smKeyBanner =
    getSportMonksTokenSource() === 'none' ? (
      <div className="mx-auto w-full max-w-[min(100%,112.5rem)] px-4 pt-2 lg:px-6">
        <Link
          to="/settings/donnees#tf-sportmonks-cle"
          className={cn(
            TF_FOCUS_VISIBLE,
            'flex w-full flex-col items-center justify-center gap-1 rounded-2xl border px-4 py-3 text-center shadow-sm transition',
            appearance === 'light'
              ? 'border-tf-electric/40 bg-sky-50 text-tf-dark hover:border-tf-electric/60 hover:shadow-md'
              : 'border-sky-400/35 bg-sky-950/40 text-sky-100 hover:border-sky-300/50 hover:shadow-md',
          )}
        >
          <span className="flex items-center gap-2 text-sm font-black">
            Ajouter la clé SportMonks (ce navigateur)
            <span aria-hidden>→</span>
          </span>
          {import.meta.env.PROD ? (
            <span className="max-w-xl text-[11px] font-semibold leading-snug opacity-90">
              Pour tous les visiteurs du site : variable <span className="font-mono">VITE_SPORTMONKS_TOKEN</span> sur
              Vercel + redeploy — voir Profil → Données.
            </span>
          ) : null}
        </Link>
      </div>
    ) : null

  return (
    <div
      className={cn(
        'w-full min-w-0 space-y-6 sm:space-y-8',
        !isMobileTouch && 'lg:flex lg:h-full lg:min-h-0 lg:flex-1 lg:flex-col lg:space-y-0 lg:gap-0',
      )}
    >
      {smKeyBanner}
      {!isMobileTouch ? (
        <div className="mx-auto flex h-full min-h-0 w-full max-w-[min(100%,112.5rem)] flex-1 flex-col gap-3 px-4 pb-0 lg:gap-3 xl:gap-4 xl:px-6">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <HomeDesktopExperience
            liveMatches={hubLiveMatches}
            matchOfTheDay={matchOfTheDay}
            clubMatch={clubMatch}
            alsoTonight={alsoTonight}
            frenchInEurope={frenchInEurope}
            europeMultiplex={europeMultiplex}
            upcomingMatches={displayMatchesFull}
            tribuneGroups={visibleGroups.slice(0, 4)}
            supporterGroupsPool={visibleGroups}
            myCreatedGroups={myCreatedGroups}
            allDebates={debates}
            trendingDebates={trendingDebates}
            debateOfTheDay={homeDebateOfTheDay}
            moreDebates={moreHomeDebates}
            debatesLoading={(debatesLoading || matchDebateContextLoading) && !homeDebateOfTheDay}
            matchesLoading={!hydrated || loading}
            onCreateTribune={() => setCreateOpen(true)}
          />
          </div>
        </div>
      ) : null}

      {isMobileTouch ? (
        <HomeMobileExperience
          appearance={appearance}
          isCdm={isCdm}
          loading={!hydrated || loading}
          heroLiveMatch={heroLiveMatch}
          matchOfTheDay={matchOfTheDay}
          clubMatch={clubMatch}
          alsoTonight={alsoTonight}
          frenchInEurope={frenchInEurope}
          europeMultiplex={europeMultiplex}
          heroLiveSim={heroLiveSim}
          hubLiveMatches={hubLiveMatches}
          heroSlide={heroSlide}
          setHeroSlide={setHeroSlide}
          upcomingSortedForHome={upcomingSortedForHome}
          upcomingUnderLiveStrip={upcomingUnderLiveStrip}
          displayMatchesFull={displayMatchesFull}
          displayMatches={displayMatches}
          debateOfTheDay={homeDebateOfTheDay}
          moreDebates={moreHomeDebates}
          debatesLoading={(debatesLoading || matchDebateContextLoading) && !homeDebateOfTheDay}
          trendingDebates={trendingDebates}
          activeGroupsRail={activeGroupsRail}
          personalizedNews={personalizedNews}
          articlesLoading={articlesLoading}
          supporterFocusUi={supporterFocusUi}
          clubFocusLabel={clubFocusLabel}
          team={team}
          hideRivalSalons={hideRivalSalons}
          setHideRivalSalons={setHideRivalSalons}
          onCreateGroup={() => setCreateOpen(true)}
          cdmTopBlockMobile={cdmTopBlockMobile}
        />
      ) : null}

      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={async (g) => {
          const r = await createGroup(g)
          if (!r.ok) return r
          navigate(`/group/${r.group.id}`)
          return { ok: true as const }
        }}
      />
    </div>
  )
}
