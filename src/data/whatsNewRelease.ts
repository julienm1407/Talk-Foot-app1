/**
 * Pop-up « fais la mise à jour » — uniquement l’app native, et seulement
 * si le build installé est plus vieux que le store.
 * Web / WebView à jour : jamais de pop-up.
 * Après un nouvel AAB/IPA : augmenter requiredAndroidVersionCode / requiredIosBuild.
 */
export type WhatsNewRelease = {
  id: string
  versionLabel: string
  requiredAndroidVersionCode: number
  requiredIosBuild: number
  eyebrow: string
  title: string
  subtitle: string
  highlights: string[]
  cta: string
}

export const WHATS_NEW_RELEASE: WhatsNewRelease = {
  id: '1.0.29-store-update',
  versionLabel: '1.0.29',
  /** Après publication Play de ce code. iOS : 0 — l’invite iOS compare le lookup App Store FR. */
  requiredAndroidVersionCode: 30,
  requiredIosBuild: 0,
  eyebrow: 'Mise à jour dispo',
  title: 'Une mise à jour est disponible',
  subtitle: 'Une nouvelle version t’attend sur le store. Tu peux l’installer maintenant, ou plus tard.',
  highlights: [
    'Accueil plus clair : recherche, gros match, chocs, débats',
    'Page Matchs centrée sur aujourd’hui, lignes d’équipes',
    'Débats plus concrets (Villa–PSG, Mayulu…)',
  ],
  cta: 'Plus tard',
}

export function nativeBuildIsBehind(opts: {
  platform: string
  build: number
  requiredAndroidVersionCode: number
  requiredIosBuild: number
}): boolean {
  if (opts.platform === 'android') {
    if (opts.requiredAndroidVersionCode <= 0) return false
    return opts.build < opts.requiredAndroidVersionCode
  }
  if (opts.platform === 'ios') {
    if (opts.requiredIosBuild <= 0) return false
    return opts.build < opts.requiredIosBuild
  }
  return false
}

export function shouldShowWhatsNew(opts: {
  force: boolean
  native: boolean
  updateNeeded: boolean
  snoozed: boolean
  onboardingOpen: boolean
  isHome: boolean
  firstVisitHomePending: boolean
}): boolean {
  if (opts.force) return true
  if (!opts.native) return false
  if (!opts.updateNeeded) return false
  if (opts.snoozed) return false
  if (!opts.isHome) return false
  if (opts.onboardingOpen) return false
  if (opts.firstVisitHomePending) return false
  return true
}
