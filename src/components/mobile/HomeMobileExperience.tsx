import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Match } from '../../types/match'
import type { NewsItem } from '../../data/news'
import type { LiveEncartSimulation } from '../../types/liveSimulation'
import type { Debate } from '../../data/debates'
import type { SupporterGroup } from '../../types/group'
import { cn } from '../../utils/cn'
import { HomeGuestAccountBanner } from '../home/HomeGuestAccountBanner'
import { MatchTalkFootDuJour } from '../home/MatchTalkFootDuJour'
import { CeSoirAussiStrip } from '../home/CeSoirAussiStrip'
import { HomeMatchPosterCard } from '../home/HomeMatchPosterCard'
import { EuropeMultiplexCard } from '../home/EuropeMultiplexCard'
import type { TalkFootMultiplex } from '../../utils/talkFootMatchOfTheDay'
import { DebateOfTheDayCard } from '../home/DebateOfTheDayCard'
import { HomeDebateCarousel } from '../home/HomeDebateCarousel'
import { CdmHomeHero } from '../cdm/CdmHomeHero'
import { CdmHomeReminder } from '../cdm/CdmHomeReminder'
import { FavoriteNationsAlertBar } from '../cdm/FavoriteNationsAlertBar'
import { HomeSiteSearch, type HomeSiteSearchHandle } from '../search/HomeSiteSearch'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'
import { HubStripLive } from '../match/HubMatchEncart'

export type HomeMobileExperienceProps = {
  appearance: 'light' | 'dark'
  isCdm: boolean
  loading: boolean
  heroLiveMatch: Match | null
  matchOfTheDay?: Match | null
  clubMatch?: Match | null
  alsoTonight?: Match[]
  frenchInEurope?: Match[]
  europeMultiplex?: TalkFootMultiplex | null
  heroLiveSim: LiveEncartSimulation | null
  hubLiveMatches: Match[]
  heroSlide: number
  setHeroSlide: (i: number) => void
  upcomingSortedForHome: Match[]
  upcomingUnderLiveStrip: Match[]
  displayMatchesFull: Match[]
  displayMatches: Match[]
  debateOfTheDay: Debate | null
  moreDebates?: Debate[]
  debatesLoading: boolean
  trendingDebates: Debate[]
  activeGroupsRail: SupporterGroup[]
  personalizedNews: NewsItem[]
  articlesLoading: boolean
  supporterFocusUi: boolean
  clubFocusLabel: string
  team: { name: string; shortName: string } | null
  hideRivalSalons: boolean
  setHideRivalSalons: (v: boolean) => void
  onCreateGroup: () => void
  cdmTopBlockMobile: ReactNode
}

/**
 * Accueil mobile : recherche → gros bloc → Ton club → chocs → Français en Europe → débats.
 */
export function HomeMobileExperience({
  appearance,
  isCdm,
  loading,
  heroLiveMatch: _heroLiveMatch,
  matchOfTheDay = null,
  clubMatch = null,
  alsoTonight = [],
  frenchInEurope = [],
  europeMultiplex = null,
  heroLiveSim: _heroLiveSim,
  hubLiveMatches = [],
  heroSlide: _heroSlide,
  setHeroSlide: _setHeroSlide,
  upcomingSortedForHome: _upcomingSortedForHome,
  upcomingUnderLiveStrip: _upcomingUnderLiveStrip,
  displayMatchesFull: _displayMatchesFull,
  displayMatches: _displayMatches,
  debateOfTheDay,
  moreDebates = [],
  debatesLoading,
  trendingDebates: _trendingDebates,
  activeGroupsRail: _activeGroupsRail,
  personalizedNews: _personalizedNews,
  articlesLoading: _articlesLoading,
  supporterFocusUi,
  clubFocusLabel,
  team,
  hideRivalSalons: _hideRivalSalons,
  setHideRivalSalons: _setHideRivalSalons,
  onCreateGroup: _onCreateGroup,
  cdmTopBlockMobile,
}: HomeMobileExperienceProps) {
  const L = appearance === 'light'
  const mobileSearchRef = useRef<HomeSiteSearchHandle>(null)

  const matchesLoadingShell = (
    <div
      className={cn(
        'space-y-2 rounded-2xl border p-4',
        L ? 'border-slate-200/80 bg-white/90' : 'border-white/12 bg-white/[0.04]',
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className={cn('h-3 w-24 rounded-full animate-pulse', L ? 'bg-slate-200' : 'bg-white/15')} />
      <div className={cn('h-36 rounded-xl animate-pulse', L ? 'bg-slate-100' : 'bg-white/10')} />
      <div className={cn('h-24 rounded-xl animate-pulse', L ? 'bg-slate-100' : 'bg-white/10')} />
    </div>
  )

  const livePool = hubLiveMatches.filter((m) => m.id !== matchOfTheDay?.id)
  const liveNow = livePool.slice(0, 3)
  const liveHidden = Math.max(0, livePool.length - liveNow.length)

  const heroBlock = loading ? (
    matchesLoadingShell
  ) : matchOfTheDay || alsoTonight.length || frenchInEurope.length || europeMultiplex || liveNow.length ? (
    <div className="space-y-3">
      {matchOfTheDay ? <MatchTalkFootDuJour match={matchOfTheDay} /> : null}
      {clubMatch && clubMatch.id !== matchOfTheDay?.id ? (
        <div className={cn('min-w-0 border-t pt-2', L ? 'border-tf-dark/10' : 'border-white/10')}>
          <h3 className="mb-1.5 px-0.5 text-[13px] font-black tracking-wide text-tf-app-fg">
            Ton club
          </h3>
          <HomeMatchPosterCard match={clubMatch} fullWidth />
        </div>
      ) : null}
      {liveNow.length ? (
        <div className={cn('min-w-0 border-t pt-2', L ? 'border-tf-dark/10' : 'border-white/10')}>
          <h3 className="mb-1.5 px-0.5 text-[11px] font-black uppercase tracking-wider text-tf-app-fg">
            En direct
          </h3>
          <div className="flex flex-col gap-2">
            {liveNow.map((m) => (
              <HubStripLive key={m.id} match={m} visualSize="compact" className="min-w-0" />
            ))}
            {liveHidden > 0 ? (
              <Link
                to="/match"
                className={cn(TF_FOCUS_VISIBLE, 'px-0.5 text-[11px] font-black text-tf-electric-deep')}
              >
                Voir tout
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
      <CeSoirAussiStrip matches={alsoTonight} title="🔥 Les chocs" />
      <CeSoirAussiStrip matches={frenchInEurope} title="🇫🇷 Les Français en Europe" />
      <EuropeMultiplexCard multiplex={europeMultiplex} />
    </div>
  ) : isCdm ? (
    <CdmHomeHero />
  ) : (
    matchesLoadingShell
  )

  return (
    <div className="tf-mobile-home mx-auto w-full max-w-tf-content space-y-4 pb-2 sm:space-y-5">
      <div
        className={cn(
          'sticky top-0 z-30 -mx-[var(--tf-page-gutter,0px)] border-b px-[var(--tf-page-gutter,0.75rem)] py-2.5 backdrop-blur-md sm:rounded-none',
          L
            ? 'border-tf-dark/10 bg-[#f3f7fb]/95'
            : 'border-white/10 bg-[#071422]/92',
        )}
      >
        <HomeSiteSearch
          ref={mobileSearchRef}
          inputId="home-mobile-search-v2"
          className="w-full [&_input]:min-h-tf-touch [&_input]:text-base"
        />
      </div>

      <HomeGuestAccountBanner />

      {isCdm ? <CdmHomeReminder /> : null}
      {isCdm ? <FavoriteNationsAlertBar /> : null}

      {supporterFocusUi && team ? (
        <p
          role="status"
          className={cn(
            'rounded-xl px-3 py-2 text-[11px] font-semibold leading-snug',
            L ? 'bg-sky-50 text-tf-dark ring-1 ring-sky-200/80' : 'bg-sky-950/50 text-sky-100 ring-1 ring-sky-400/20',
          )}
        >
          Mode supporter · <strong className="font-black">{clubFocusLabel || team.name}</strong>
        </p>
      ) : null}

      <section aria-label="Prochain match" className="min-w-0">
        {heroBlock}
      </section>

      <div className="space-y-3 sm:space-y-4 [&_.font-display]:tracking-tight">
        <DebateOfTheDayCard debate={debateOfTheDay} loading={debatesLoading} />
        <HomeDebateCarousel debates={moreDebates} />
        {isCdm ? cdmTopBlockMobile : null}
      </div>
    </div>
  )
}
