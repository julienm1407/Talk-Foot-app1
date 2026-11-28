import { Capacitor } from '@capacitor/core'
import { getPublicSiteOrigin } from '../../utils/sportMonksRelayOrigin'

/** Deep link déclaré dans AndroidManifest / Info.plist + dashboards Clerk/Supabase. */
export const NATIVE_APP_OAUTH_SCHEME = 'talkfoot://app'

/** Android : retour Google dans l’app (Custom Tabs → intent), pas dans la WebView. */
export const ANDROID_OAUTH_CALLBACK_URL = 'com.talkfoot.app://auth/callback'

/** Page HTTPS (Custom Tabs) qui renvoie vers le scheme natif — voir LoginNativeOAuthBridge. */
export const NATIVE_OAUTH_HTTPS_BRIDGE_PATH = '/login/native-oauth'

/** Filet HTTPS (App Link) si le scheme custom est bloqué — même chemin que le deep link. */
export const ANDROID_OAUTH_HTTPS_CALLBACK_PATH = '/auth/callback'

function publicHttpsOrigin(): string {
  const fromEnv = getPublicSiteOrigin()
  if (fromEnv) return fromEnv
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin
  return 'https://talk-foot.com'
}

/**
 * URL de retour OAuth (PKCE). Doit être **exactement** déclarée dans Supabase :
 * Authentication → URL Configuration → Redirect URLs.
 * Android : `com.talkfoot.app://auth/callback` (Custom Tabs, échange PKCE dans l’app).
 * iOS : HTTPS bridge (Custom Tabs) → deep link `talkfoot://app`.
 */
function authRedirectPath(suffix: string): string {
  const path = suffix.startsWith('/') ? suffix : `/${suffix}`
  if (Capacitor.getPlatform() === 'android') {
    if (
      path === '/' ||
      path === NATIVE_OAUTH_HTTPS_BRIDGE_PATH ||
      path === ANDROID_OAUTH_HTTPS_CALLBACK_PATH
    ) {
      return ANDROID_OAUTH_CALLBACK_URL
    }
    return `${publicHttpsOrigin()}${path}`
  }
  if (Capacitor.isNativePlatform()) {
    // Mot de passe / reset : deep link direct. OAuth Google : bridge HTTPS.
    if (path === '/' || path === NATIVE_OAUTH_HTTPS_BRIDGE_PATH) {
      return `${publicHttpsOrigin()}${NATIVE_OAUTH_HTTPS_BRIDGE_PATH}`
    }
    return `${NATIVE_APP_OAUTH_SCHEME}${path}`
  }
  const base = import.meta.env.BASE_URL ?? '/'
  const segment = typeof base === 'string' ? base.replace(/\/$/, '') : ''
  const origin = window.location.origin
  if (!segment || segment === '') return `${origin}${path}`
  return `${origin}${segment}${path}`
}

export function getSupabaseOAuthRedirectTo(): string {
  if (Capacitor.getPlatform() === 'android') {
    return ANDROID_OAUTH_CALLBACK_URL
  }
  if (Capacitor.isNativePlatform()) {
    return `${publicHttpsOrigin()}${NATIVE_OAUTH_HTTPS_BRIDGE_PATH}`
  }
  return authRedirectPath('/')
}

/** Confirmation email : toujours HTTPS (Gmail n’ouvre pas le scheme Android). */
export function getSupabaseEmailConfirmRedirectTo(): string {
  return `${publicHttpsOrigin()}/login`
}

/** Lien de retour après clic sur « mot de passe oublié » (à déclarer dans Supabase Redirect URLs). */
export function getSupabasePasswordResetRedirectTo(): string {
  return authRedirectPath('/login/reset-password')
}

/** Redirect Clerk SSO callback (natif = deep link dans la WebView Capacitor). */
export function getClerkOAuthRedirectUrl(): string {
  if (Capacitor.isNativePlatform()) {
    return `${NATIVE_APP_OAUTH_SCHEME}/login/sso-callback`
  }
  const base = window.location.origin + (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '')
  return `${base}/login/sso-callback`
}

/** Après OAuth Clerk réussi — renvoyer dans l’app (deep link natif). */
export function getClerkOAuthCompleteUrl(fallbackPath = '/'): string {
  const path = fallbackPath.startsWith('/') ? fallbackPath : `/${fallbackPath}`
  if (Capacitor.isNativePlatform()) {
    return path === '/' ? `${NATIVE_APP_OAUTH_SCHEME}/` : `${NATIVE_APP_OAUTH_SCHEME}${path}`
  }
  const publicSite = getPublicSiteOrigin()
  if (publicSite && /^https?:\/\/localhost(?::\d+)?$/i.test(window.location.origin)) {
    return `${publicSite}${path}`
  }
  return `${window.location.origin}${path}`
}
