import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { PageLoader } from '../components/ui/PageLoader'
import {
  TF_APP_NAVIGATE_EVENT,
  TF_FORCE_ROUTE_REMOUNT_EVENT,
  TF_PROFILE_LEAVE_EVENT,
  routerNavigateTo,
  type TfAppNavigateDetail,
} from '../utils/hardNavigate'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { BottomNav } from './BottomNav'
import { NativeChromeTapBridge } from './NativeChromeTapBridge'
import { TopBar } from './TopBar'
import { SkipLink } from './SkipLink'
import { useSwipeNavigate } from '../hooks/useSwipeNavigate'
import { FanOnboardingModal } from '../components/fan/FanOnboardingModal'
import { FirstVisitGuideModal } from '../components/onboarding/FirstVisitGuideModal'
import { StoreUpdateHost } from '../components/update/StoreUpdateHost'
import { OAuthProfileSetupModal } from '../components/auth/OAuthProfileSetupModal'
import { ActivityRouteLogger } from '../components/sync/ActivityRouteLogger'
import { FanSetupBanner } from '../components/fan/FanSetupBanner'
import { KickoffAlertsBanner } from '../components/fan/KickoffAlertsBanner'
import { PageAdRails } from './PageAdRails'
import { SiteLegalFooter } from '../components/legal/SiteLegalFooter'
import { cn } from '../utils/cn'
import { BetSettlementRunner } from '../components/bet/BetSettlementRunner'
import { PronoSettlementHost } from '../components/pronostic/PronoSettlementHost'
import { AskAppReviewHost } from '../components/feedback/AskAppReviewHost'
import { useIsMobileTouchViewport } from '../hooks/useIsMobileTouchViewport'
import { useRouteViewReset } from '../hooks/useRouteViewReset'

const mainBottomPadMobile =
  'max-xl:pb-[max(6rem,calc(6rem+var(--tf-sys-bottom-inset,0px)+var(--tf-banner-offset,0px)))] xl:pb-2'
const mainBottomPadChannel = 'pb-0'
/** Réserve la zone tactile BottomNav (hauteur réelle + safe-area) — hors de la hitbox du scroll. */
const mobileMainClearBottomNav =
  'max-xl:mb-[calc(5.25rem+var(--tf-sys-bottom-inset,0px)+var(--tf-banner-offset,0px))]'
/** Accueil desktop : pas de bottom nav — éviter le grand vide gris sous le hub. */
const mainBottomPadHomeDesktop = 'xl:pb-2 2xl:pb-3'

export function AppShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const [routeEpoch, setRouteEpoch] = useState(0)
  /** Sortie du profil : on retire la page profil tout de suite (rendu urgent), sans attendre la transition du routeur. */
  const [profileLeaving, setProfileLeaving] = useState(false)
  useRouteViewReset()
  const isMobileTouch = useIsMobileTouchViewport()
  const routeSurfaceKey = `${location.pathname || '/'}:${(location.state as { tfNavAt?: number } | null)?.tfNavAt ?? 0}:${routeEpoch}`
  const isHome = location.pathname === '/' || location.pathname === ''
  const isChannel = location.pathname.startsWith('/channel/')
  const isChannelStadium = /^\/channel\/[^/]+\/stade$/.test(location.pathname)
  const isGroupTribune = /^\/group\/[^/]+/.test(location.pathname)
  const isDebatePage = /^\/debate\/[^/]+/.test(location.pathname)
  const isProfile = location.pathname === '/profile' || location.pathname.startsWith('/profile/')
  const isPronostic = location.pathname.startsWith('/pronostic')
  /** Dock Match / Compo / Pronos / Tribune (portail fixe) — pas de footer légal en dessous. */
  const hideChannelLegalFooter = isChannel && !isChannelStadium && isMobileTouch

  useSwipeNavigate({
    enabled: !isChannel && !isGroupTribune,
    order: ['/', '/match', '/groups'],
  })

  useEffect(() => {
    const onLeave = () => {
      try {
        flushSync(() => setProfileLeaving(true))
      } catch {
        setProfileLeaving(true)
      }
    }
    window.addEventListener(TF_PROFILE_LEAVE_EVENT, onLeave)
    return () => window.removeEventListener(TF_PROFILE_LEAVE_EVENT, onLeave)
  }, [])

  useEffect(() => {
    setProfileLeaving(false)
  }, [location.pathname])

  /** Bridge natif : navigation hors pile clic portail, sans rechargement. */
  useEffect(() => {
    const onTfNavigate = (event: Event) => {
      const detail = (event as CustomEvent<TfAppNavigateDetail>).detail
      if (!detail?.path) return
      navigate(detail.path, { replace: detail.replace, state: { tfNavAt: Date.now() } })
    }
    const onForceRemount = () => setRouteEpoch((n) => n + 1)
    window.addEventListener(TF_APP_NAVIGATE_EVENT, onTfNavigate as EventListener)
    window.addEventListener(TF_FORCE_ROUTE_REMOUNT_EVENT, onForceRemount)
    return () => {
      window.removeEventListener(TF_APP_NAVIGATE_EVENT, onTfNavigate as EventListener)
      window.removeEventListener(TF_FORCE_ROUTE_REMOUNT_EVENT, onForceRemount)
    }
  }, [navigate])

  /**
   * iOS WKWebView : un <a href> peut recharger toute l’app (« Connexion à ton compte »).
   * On force la navigation interne, comme un changement d’onglet.
   */
  useEffect(() => {
    if (!document.documentElement.classList.contains('tf-native-shell')) return
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('button, [data-tf-back="true"]')) return
      const anchor = target.closest('a[href]')
      if (!(anchor instanceof HTMLAnchorElement)) return
      if (anchor.target && anchor.target !== '_self') return
      if (anchor.hasAttribute('download')) return
      let url: URL
      try {
        url = new URL(anchor.href, window.location.href)
      } catch {
        return
      }
      if (url.origin !== window.location.origin) return
      if (!url.pathname.startsWith('/')) return
      const next = `${url.pathname}${url.search}${url.hash}`
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
      event.preventDefault()
      if (next !== current) routerNavigateTo(navigate, next)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [navigate])

  /** Libère un éventuel `tf-keyboard-open` coincé (Android) qui masquait la BottomNav hors chat. */
  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('tf-keyboard-open', 'tf-keyboard-overlay')
    root.style.setProperty('--tf-keyboard-offset', '0px')
    document.body.style.overflow = ''
    root.classList.toggle('tf-on-profile', isProfile)
    return () => root.classList.remove('tf-on-profile')
  }, [location.pathname, isProfile])

  /** Précharger les chunks fréquents pour éviter un PageLoader long. */
  useEffect(() => {
    const id = window.setTimeout(() => {
      void import('../pages/Calendar')
      void import('../pages/Boutique')
      void import('../pages/Channel')
      void import('../pages/PronosticHub')
    }, 800)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <>
    <div className="flex h-dvh max-h-dvh min-h-0 w-full min-w-0 max-w-full flex-col overflow-hidden overflow-x-hidden tf-mobile-app-shell">
      <SkipLink />
      <ActivityRouteLogger />
      <BetSettlementRunner />
      <PronoSettlementHost />
      <AskAppReviewHost />
      <OAuthProfileSetupModal />
      <FanOnboardingModal />
      <FirstVisitGuideModal />
      <StoreUpdateHost />
      <NativeChromeTapBridge />
      <TopBar />
      <FanSetupBanner />
      <KickoffAlertsBanner />

      <main
        id="main-content"
        className={cn(
          'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden outline-none',
          isProfile && 'relative',
          !isChannel && mobileMainClearBottomNav,
        )}
        tabIndex={-1}
      >
        {isChannel ? (
          <div
            data-tf-route-scroll
            className={cn(
              'tf-channel-shell mx-auto flex w-full min-w-0 max-w-full flex-1 flex-col px-[var(--tf-page-gutter)] pt-3 sm:pt-4',
              /* Téléphone : scroll page. Tablette+ : hauteur cadrée, scroll dans les colonnes de la tribune. */
              'min-h-0 overflow-hidden',
              mainBottomPadChannel,
              isChannelStadium ? 'max-w-tf-channel-stadium' : 'max-w-tf-channel',
            )}
          >
            <ErrorBoundary key={routeSurfaceKey}>
              <Outlet key={routeSurfaceKey} />
            </ErrorBoundary>
            {!hideChannelLegalFooter ? (
              <div className="mt-4">
                <SiteLegalFooter compact className="rounded-t-2xl" />
              </div>
            ) : null}
          </div>
        ) : isGroupTribune || isDebatePage ? (
          <div
            data-tf-route-scroll
            className={cn(
              'mx-auto flex w-full min-w-0 max-w-full flex-1 flex-col min-h-0 px-[var(--tf-page-gutter)]',
              'max-xl:overflow-hidden max-xl:pt-1',
              'xl:min-h-0 xl:overflow-x-hidden xl:overflow-y-auto xl:overscroll-y-contain xl:pt-7',
              /* Dock chat fixe + marge BottomNav sur <main> : pas de grand padding bas en plus. */
              'max-xl:pb-[var(--tf-sys-bottom-inset,0px)]',
              'xl:pb-[max(1rem,var(--tf-sys-bottom-inset,env(safe-area-inset-bottom,0px)))]',
            )}
          >
            <div
              className={cn(
                'flex min-h-0 min-w-0 flex-col',
                'max-xl:flex-1 max-xl:overflow-hidden',
                'xl:rounded-tf-3xl xl:p-tf-6 tf-panel',
              )}
            >
              <ErrorBoundary key={routeSurfaceKey}>
                <Outlet key={routeSurfaceKey} />
              </ErrorBoundary>
            </div>
            <div className="mt-5 hidden shrink-0 xl:block">
              <SiteLegalFooter className="rounded-t-2xl" />
            </div>
          </div>
        ) : isHome ? (
          <div
            data-tf-route-scroll
            className={cn(
              'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain touch-pan-y [-webkit-overflow-scrolling:touch]',
              !isMobileTouch && 'xl:flex xl:min-h-0 xl:flex-col xl:overflow-y-auto xl:overscroll-y-contain',
              'w-full min-w-0 max-w-full px-[var(--tf-page-gutter)] pt-3 sm:pt-4 xl:pt-6',
              isMobileTouch
                ? 'pb-[max(6rem,calc(6rem+var(--tf-sys-bottom-inset,env(safe-area-inset-bottom,0px))+var(--tf-banner-offset,0px)))]'
                : 'max-xl:pb-[max(6rem,calc(6rem+var(--tf-sys-bottom-inset,env(safe-area-inset-bottom,0px))+var(--tf-banner-offset,0px)))]',
              mainBottomPadHomeDesktop,
            )}
          >
            <PageAdRails variant="centerOnly" centerMax="ultra">
              <ErrorBoundary key={routeSurfaceKey}>
                <Outlet key={routeSurfaceKey} />
              </ErrorBoundary>
            </PageAdRails>
            <div className={cn('mt-6 shrink-0', isMobileTouch ? 'block' : 'xl:hidden')}>
              <SiteLegalFooter className="rounded-t-2xl" />
            </div>
          </div>
        ) : (
          <div
            data-tf-route-scroll
            data-tf-profile-scroll={isProfile ? 'true' : undefined}
            className={cn(
              'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain touch-pan-y',
              isProfile
                ? 'tf-profile-page-scroll [-webkit-overflow-scrolling:auto]'
                : isPronostic
                  ? 'tf-pronostic-page-scroll'
                  : '[-webkit-overflow-scrolling:auto]',
              'w-full min-w-0 max-w-full px-[var(--tf-page-gutter)] pt-5 sm:pt-7',
              mainBottomPadMobile,
            )}
          >
            <PageAdRails>
              <div
                className={cn(
                  'tf-panel rounded-tf-3xl p-tf-4 sm:p-tf-6',
                  isProfile && 'relative z-0',
                )}
              >
                {isProfile && profileLeaving ? (
                  <PageLoader />
                ) : (
                  <ErrorBoundary key={routeSurfaceKey}>
                    <Outlet key={routeSurfaceKey} />
                  </ErrorBoundary>
                )}
              </div>
            </PageAdRails>
            <div className="mt-5">
              <SiteLegalFooter className="rounded-t-2xl" />
            </div>
          </div>
        )}
      </main>
    </div>

    {!isChannel ? <BottomNav /> : null}
    </>
  )
}
