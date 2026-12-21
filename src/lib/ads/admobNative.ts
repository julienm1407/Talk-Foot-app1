import { Capacitor } from '@capacitor/core'
import { AdmobConsentStatus } from '@capacitor-community/admob'
import {
  ADMOB_BANNER_UNIT,
  ADMOB_INTERSTITIAL_UNIT,
  ADMOB_REWARDED_UNIT,
  hasAdMobBannerUnit,
  isAdMobTestUnit,
} from '../../config/admob'

type AdMobModule = typeof import('@capacitor-community/admob')

let admobMod: AdMobModule | null = null
let consentPromise: Promise<boolean> | null = null
let nonPersonalizedAds = true

async function loadPlugin(): Promise<AdMobModule | null> {
  if (!Capacitor.isNativePlatform()) return null
  if (admobMod) return admobMod
  try {
    admobMod = await import('@capacitor-community/admob')
    return admobMod
  } catch {
    return null
  }
}

export function nativeAdsAvailable(): boolean {
  return Capacitor.isNativePlatform()
}

export function adsAreNonPersonalized(): boolean {
  return nonPersonalizedAds
}

/**
 * UMP (RGPD) d’abord, puis ATT sur iOS, puis init du SDK.
 * À lancer une fois l’accueil affiché — pas au splash, pas avant Sign in with Apple.
 */
export function startHomeAdsConsent(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve(false)
  if (!consentPromise) consentPromise = runConsentThenInit()
  return consentPromise
}

async function runConsentThenInit(): Promise<boolean> {
  const mod = await loadPlugin()
  if (!mod) return false
  const { AdMob } = mod
  try {
    let consent = await AdMob.requestConsentInfo()
    const mustShowForm =
      consent.isConsentFormAvailable === true &&
      consent.status !== AdmobConsentStatus.OBTAINED &&
      consent.status !== AdmobConsentStatus.NOT_REQUIRED
    if (mustShowForm || consent.status === AdmobConsentStatus.REQUIRED) {
      consent = await AdMob.showConsentForm()
    }

    let trackingAllowed = true
    if (Capacitor.getPlatform() === 'ios') {
      const before = await AdMob.trackingAuthorizationStatus()
      if (before.status === 'notDetermined') {
        await AdMob.requestTrackingAuthorization()
      }
      const after = await AdMob.trackingAuthorizationStatus()
      trackingAllowed = after.status === 'authorized'
    }

    const consentAllowsPersonalized =
      consent.status === AdmobConsentStatus.OBTAINED ||
      consent.status === AdmobConsentStatus.NOT_REQUIRED
    nonPersonalizedAds = !trackingAllowed || !consentAllowsPersonalized || consent.canRequestAds === false

    await AdMob.initialize({ initializeForTesting: false })
    return true
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[Talk Foot] AdMob consent', err)
    nonPersonalizedAds = true
    return false
  }
}

/** Réouvre le formulaire RGPD (Profil → Gérer mes choix publicitaires). */
export async function reopenAdsPrivacyOptions(): Promise<{ ok: boolean; message?: string }> {
  const mod = await loadPlugin()
  if (!mod || !Capacitor.isNativePlatform()) {
    return { ok: false, message: 'Disponible dans l’application iOS ou Android.' }
  }
  try {
    await mod.AdMob.showPrivacyOptionsForm()
    return { ok: true }
  } catch {
    try {
      await mod.AdMob.showConsentForm()
      return { ok: true }
    } catch {
      return {
        ok: false,
        message:
          'Formulaire pas encore publié. AdMob → Confidentialité et messages → RGPD, message européen publié pour Talk Foot.',
      }
    }
  }
}

export async function initializeAdMob(): Promise<boolean> {
  if (!consentPromise) return false
  return consentPromise
}

function adRequestExtras(adId: string): { adId: string; isTesting: boolean; npa: boolean } {
  return {
    adId,
    isTesting: isAdMobTestUnit(adId),
    npa: nonPersonalizedAds,
  }
}

function bannerBottomMargin(): number {
  if (typeof document === 'undefined') return 64
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--tf-sys-bottom-inset').trim()
  const inset = Number.parseFloat(raw)
  const safe = Number.isFinite(inset) ? inset : 0
  return Math.round(58 + safe)
}

export async function showBannerAd(): Promise<{ ok: boolean; reason?: string }> {
  if (!hasAdMobBannerUnit()) return { ok: false, reason: 'missing-unit' }
  const ready = await initializeAdMob()
  const mod = await loadPlugin()
  if (!ready || !mod) return { ok: false, reason: 'unavailable' }
  try {
    const { BannerAdPosition, BannerAdSize } = mod
    await mod.AdMob.showBanner({
      adId: ADMOB_BANNER_UNIT,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: bannerBottomMargin(),
      isTesting: isAdMobTestUnit(ADMOB_BANNER_UNIT),
      npa: nonPersonalizedAds,
    })
    return { ok: true }
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[Talk Foot] banner', err)
    return { ok: false, reason: 'failed' }
  }
}

export async function hideBannerAd(): Promise<void> {
  const mod = await loadPlugin()
  if (!mod) return
  try {
    await mod.AdMob.hideBanner()
  } catch {
    /* déjà masquée */
  }
}

export async function removeBannerAd(): Promise<void> {
  const mod = await loadPlugin()
  if (!mod) return
  try {
    await mod.AdMob.removeBanner()
  } catch {
    /* déjà retirée */
  }
}

export async function showInterstitialAd(): Promise<{ ok: boolean; reason?: string }> {
  const ready = await initializeAdMob()
  const mod = await loadPlugin()
  if (!ready || !mod) return { ok: false, reason: 'unavailable' }
  try {
    await mod.AdMob.prepareInterstitial(adRequestExtras(ADMOB_INTERSTITIAL_UNIT))
    await mod.AdMob.showInterstitial()
    return { ok: true }
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[Talk Foot] interstitial', err)
    return { ok: false, reason: 'failed' }
  }
}

/** Affiche une vidéo récompensée. `ok` seulement si l’utilisateur a vu jusqu’à la récompense. */
export async function showRewardedAd(): Promise<{ ok: boolean; reason?: string }> {
  const ready = await initializeAdMob()
  const mod = await loadPlugin()
  if (!ready || !mod) return { ok: false, reason: 'unavailable' }

  const { AdMob, RewardAdPluginEvents } = mod
  let rewarded = false
  const handles = await Promise.all([
    AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
      rewarded = true
    }),
  ])

  try {
    const timed = <T,>(p: Promise<T>, ms: number) =>
      Promise.race([
        p,
        new Promise<T>((_, reject) => {
          window.setTimeout(() => reject(new Error('timeout')), ms)
        }),
      ])
    await timed(AdMob.prepareRewardVideoAd(adRequestExtras(ADMOB_REWARDED_UNIT)), 12_000)
    await timed(AdMob.showRewardVideoAd(), 18_000)
    await new Promise((r) => window.setTimeout(r, 400))
    return rewarded ? { ok: true } : { ok: false, reason: 'skipped' }
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[Talk Foot] rewarded', err)
    return { ok: false, reason: 'failed' }
  } finally {
    await Promise.all(handles.map((h) => h.remove()))
  }
}
