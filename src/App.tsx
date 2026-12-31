import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { cdfManualChannelTarget } from './data/cdf32esFixtures'
import { AdsenseScriptLoader } from './components/ads/AdsenseScriptLoader'
import { AdsConsentHost } from './components/ads/AdsConsentHost'
import { InterstitialAdsHost } from './components/ads/InterstitialAdsHost'
import { BannerAdsHost } from './components/ads/BannerAdsHost'
import { PageLoader } from './components/ui/PageLoader'
import { AppShell } from './layout/AppShell'
import { LoginPage } from './pages/Login'
import { JeuPage } from './pages/Jeu'
import { JeuSessionPage } from './pages/JeuSession'
import { LoginSsoCallbackPage } from './pages/LoginSsoCallback'
import { LoginNativeOAuthBridgePage } from './pages/LoginNativeOAuthBridge'
import { AuthCallbackPage } from './pages/AuthCallback'
import { ResetPasswordPage } from './pages/ResetPassword'
import { PrivacyPage } from './pages/PrivacyPage'
import { TermsPage } from './pages/TermsPage'
import { AboutPage } from './pages/AboutPage'
import { DeleteAccountPage } from './pages/DeleteAccountPage'
import { ChildSafetyPage } from './pages/ChildSafetyPage'
import { ReportProblemPage } from './pages/ReportProblemPage'
import { SubscriptionPlansPage } from './pages/SubscriptionPlansPage'
import { HomePage } from './pages/Home'
import { PronoShareLandingPage } from './pages/PronoShareLanding'
import {
  AdminPage,
  ArticlePage,
  BoutiquePage,
  BoutiqueMedalPacksPage,
  BoutiquePurchaseSuccessPage,
  CalendarPage,
  ChannelPage,
  ChannelStadiumPage,
  ClubPage,
  PlayerPage,
  DataSourcesSettingsPage,
  DebateDetailPage,
  DebatesPage,
  GroupPage,
  GroupsHubPage,
  CdmHubPage,
  CdmGroupsPage,
  CdmBracketPage,
  CdmStatsPage,
  NationPage,
  NationsHubPage,
  ProfilePage,
  PronosticHubPage,
  RankingsPage,
  CompetitionPage,
  UserProfilePage,
  VideosPage,
} from './routes/lazyPages'
import { useAuth } from './contexts/AuthContext'
import { useSubscription } from './hooks/useSubscription'
import { useRevenueCatIdentity } from './hooks/useRevenueCatIdentity'
import { MatchesProvider } from './contexts/MatchesContext'
import { FanPreferencesProvider } from './contexts/FanPreferencesContext'
import { CloudUserStateGate, useOptionalCloudUserState } from './contexts/CloudUserStateContext'
import { MonEspaceDrawerProvider } from './contexts/MonEspaceDrawerContext'
import { SeasonModeProvider } from './contexts/SeasonModeContext'
import { Cdm2026DataProvider } from './contexts/Cdm2026DataContext'
import { AppShellProviders } from './providers/AppShellProviders'
import { FrenchSpellcheckRoot } from './components/FrenchSpellcheckRoot'
import { KickoffAlertsHost } from './lib/push/KickoffAlertsHost'
import { LiveMatchAlertsHost } from './lib/push/LiveMatchAlertsHost'
import { PlayerSearchIndexHost } from './components/search/PlayerSearchIndexHost'
import { OAuthCallbackCatch } from './components/auth/OAuthCallbackCatch'

function RouteSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>
}

function RevenueCatIdentityBridge() {
  useRevenueCatIdentity()
  return null
}

/** Ancienne tribune Coupe de France saisie à la main → tribune SportMonks (liens déjà partagés). */
function CdfManualChannelRedirect({ children }: { children: ReactNode }) {
  const { matchId } = useParams()
  const location = useLocation()
  const target = cdfManualChannelTarget(matchId)
  if (matchId && target && target !== matchId) {
    const nextPath = location.pathname.replace(`/channel/${matchId}`, `/channel/${target}`)
    return <Navigate to={`${nextPath}${location.search}${location.hash}`} replace />
  }
  return children
}

/** Ancienne URL Stripe (`/boutique/packs-medailles`) → page réelle, en gardant `?checkout=&session_id=`. */
function BoutiqueMedalPacksLegacyRedirect() {
  const [params] = useSearchParams()
  const q = params.toString()
  return <Navigate to={q ? `/boutique/medailles?${q}` : '/boutique/medailles'} replace />
}

function RequireAuthRoute({ children }: { children: React.ReactNode }) {
  const { user, isReady } = useAuth()
  const location = useLocation()
  if (!isReady) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center">
        <div className="tf-page-backdrop" aria-hidden />
        <div className="relative text-sm font-semibold text-tf-grey">Chargement…</div>
      </div>
    )
  }
  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)
    return <Navigate to={`/login?next=${next}&gate=shared`} replace />
  }
  return <RouteSuspense>{children}</RouteSuspense>
}

function AccountRestoreScreen({ label }: { label: string }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center">
      <div className="tf-page-backdrop" aria-hidden />
      <div className="relative text-sm font-semibold text-tf-grey">{label}</div>
    </div>
  )
}

function AccountRestoreGate({ children }: { children: React.ReactNode }) {
  const { user, isReady } = useAuth()
  const cloud = useOptionalCloudUserState()
  const waitingCloud = Boolean(user && !user.isAnonymous && cloud && !cloud.syncReady)
  const [forceOpen, setForceOpen] = useState(false)

  useEffect(() => {
    if (!waitingCloud) {
      setForceOpen(false)
      return
    }
    const t = window.setTimeout(() => setForceOpen(true), 6_000)
    return () => window.clearTimeout(t)
  }, [waitingCloud, user?.id])

  if (!isReady) {
    return <AccountRestoreScreen label="Connexion à ton compte…" />
  }
  if (waitingCloud && !forceOpen) {
    return <AccountRestoreScreen label="Connexion à ton compte…" />
  }
  return <>{children}</>
}

function MainAppProviders({ children }: { children: React.ReactNode }) {
  return (
    <CloudUserStateGate>
      <AccountRestoreGate>
        <SeasonModeProvider>
          <Cdm2026DataProvider>
            <FanPreferencesProvider>
              <MatchesProvider>
                <AppShellProviders>{children}</AppShellProviders>
              </MatchesProvider>
            </FanPreferencesProvider>
          </Cdm2026DataProvider>
        </SeasonModeProvider>
      </AccountRestoreGate>
    </CloudUserStateGate>
  )
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, isReady } = useAuth()
  const { plan } = useSubscription()
  if (!isReady) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center">
        <div className="tf-page-backdrop" aria-hidden />
        <div className="relative text-sm font-semibold text-tf-grey">Chargement…</div>
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: '/admin' }} />
  }
  if (!user.isAdmin && !plan.flags.canWriteArticles) {
    return <Navigate to="/formules" replace />
  }
  return <RouteSuspense>{children}</RouteSuspense>
}

export default function App() {
  return (
    <>
      <OAuthCallbackCatch />
      <RevenueCatIdentityBridge />
      <FrenchSpellcheckRoot />
      <AdsConsentHost />
      <InterstitialAdsHost />
      <BannerAdsHost />
      <AdsenseScriptLoader />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/jeu" element={<JeuPage />} />
        <Route path="/jeu-session" element={<JeuSessionPage />} />
        <Route path="/login/reset-password" element={<ResetPasswordPage />} />
        <Route path="/login/sso-callback" element={<LoginSsoCallbackPage />} />
        <Route path="/login/native-oauth" element={<LoginNativeOAuthBridgePage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/delete-account" element={<DeleteAccountPage />} />
        <Route path="/child-safety" element={<ChildSafetyPage />} />
        <Route path="/p/:shareId" element={<PronoShareLandingPage />} />
        <Route
          path="/"
          element={
            <MainAppProviders>
              <MonEspaceDrawerProvider>
                <KickoffAlertsHost />
                <LiveMatchAlertsHost />
                <PlayerSearchIndexHost />
                <AppShell />
              </MonEspaceDrawerProvider>
            </MainAppProviders>
          }
        >
          <Route index element={<HomePage />} />
          <Route
            path="article/:slug"
            element={
              <RouteSuspense>
                <ArticlePage />
              </RouteSuspense>
            }
          />
          <Route path="matches" element={<Navigate to="/match" replace />} />
          <Route
            path="debates"
            element={
              <RouteSuspense>
                <DebatesPage />
              </RouteSuspense>
            }
          />
          <Route
            path="debate/:debateId"
            element={
              <RouteSuspense>
                <DebateDetailPage />
              </RouteSuspense>
            }
          />
          <Route
            path="groups"
            element={
              <RouteSuspense>
                <GroupsHubPage />
              </RouteSuspense>
            }
          />
          <Route
            path="videos"
            element={
              <RouteSuspense>
                <VideosPage />
              </RouteSuspense>
            }
          />
          <Route
            path="rankings"
            element={
              <RouteSuspense>
                <RankingsPage />
              </RouteSuspense>
            }
          />
          <Route
            path="competition/:competitionId"
            element={
              <RouteSuspense>
                <CompetitionPage />
              </RouteSuspense>
            }
          />
          <Route
            path="channel/:matchId/stade"
            element={
              <CdfManualChannelRedirect>
                <RequireAuthRoute>
                  <ChannelStadiumPage />
                </RequireAuthRoute>
              </CdfManualChannelRedirect>
            }
          />
          <Route
            path="channel/:matchId"
            element={
              <CdfManualChannelRedirect>
                <RouteSuspense>
                  <ChannelPage />
                </RouteSuspense>
              </CdfManualChannelRedirect>
            }
          />
          <Route
            path="group/:groupId"
            element={
              <RequireAuthRoute>
                <GroupPage />
              </RequireAuthRoute>
            }
          />
          <Route
            path="match"
            element={
              <RouteSuspense>
                <CalendarPage />
              </RouteSuspense>
            }
          />
          <Route
            path="pronostic"
            element={
              <RequireAuthRoute>
                <PronosticHubPage />
              </RequireAuthRoute>
            }
          />
          <Route path="agenda" element={<Navigate to="/match" replace />} />
          <Route path="calendar" element={<Navigate to="/match" replace />} />
          <Route
            path="boutique"
            element={
              <RouteSuspense>
                <BoutiquePage />
              </RouteSuspense>
            }
          />
          <Route
            path="boutique/medailles"
            element={
              <RouteSuspense>
                <BoutiqueMedalPacksPage />
              </RouteSuspense>
            }
          />
          <Route path="boutique/packs-medailles" element={<BoutiqueMedalPacksLegacyRedirect />} />
          <Route
            path="boutique/achat-reussi"
            element={
              <RouteSuspense>
                <BoutiquePurchaseSuccessPage />
              </RouteSuspense>
            }
          />
          <Route
            path="profile"
            element={
              <RequireAuthRoute>
                <ProfilePage />
              </RequireAuthRoute>
            }
          />
          <Route path="mes-paris" element={<Navigate to="/pronostic" replace />} />
          <Route
            path="formules"
            element={
              <RouteSuspense>
                <SubscriptionPlansPage />
              </RouteSuspense>
            }
          />
          <Route
            path="signaler"
            element={
              <RouteSuspense>
                <ReportProblemPage />
              </RouteSuspense>
            }
          />
          <Route
            path="settings/donnees"
            element={
              <RequireAuthRoute>
                <DataSourcesSettingsPage />
              </RequireAuthRoute>
            }
          />
          <Route
            path="user/:userId"
            element={
              <RouteSuspense>
                <UserProfilePage />
              </RouteSuspense>
            }
          />
          <Route
            path="club/:clubSlug"
            element={
              <RouteSuspense>
                <ClubPage />
              </RouteSuspense>
            }
          />
          <Route
            path="joueur/:playerId"
            element={
              <RouteSuspense>
                <PlayerPage />
              </RouteSuspense>
            }
          />
          <Route
            path="cdm"
            element={
              <RouteSuspense>
                <CdmHubPage />
              </RouteSuspense>
            }
          />
          <Route
            path="cdm/groupes"
            element={
              <RouteSuspense>
                <CdmGroupsPage />
              </RouteSuspense>
            }
          />
          <Route
            path="cdm/bracket"
            element={
              <RouteSuspense>
                <CdmBracketPage />
              </RouteSuspense>
            }
          />
          <Route
            path="cdm/stats"
            element={
              <RouteSuspense>
                <CdmStatsPage />
              </RouteSuspense>
            }
          />
          <Route
            path="nations"
            element={
              <RouteSuspense>
                <NationsHubPage />
              </RouteSuspense>
            }
          />
          <Route
            path="nation/:iso"
            element={
              <RouteSuspense>
                <NationPage />
              </RouteSuspense>
            }
          />
          <Route
            path="admin"
            element={
              <AdminRoute>
                <AdminPage />
              </AdminRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  )
}
