import { Capacitor } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'

const WEB_CLIENT_ID = String(import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID ?? '').trim()
const IOS_CLIENT_ID = String(import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID ?? '').trim()

export const GOOGLE_IOS_CLIENT_MISSING = 'google_ios_client_missing'

function extractIdToken(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const root = payload as Record<string, unknown>
  const result = (root.result && typeof root.result === 'object' ? root.result : root) as Record<
    string,
    unknown
  >
  const direct = result.idToken ?? result.id_token
  if (typeof direct === 'string' && direct.length > 20) return direct
  const auth = result.authentication
  if (auth && typeof auth === 'object') {
    const token = (auth as { idToken?: unknown; id_token?: unknown }).idToken ?? (auth as { id_token?: unknown }).id_token
    if (typeof token === 'string' && token.length > 20) return token
  }
  return null
}

export async function signInGoogleWithIdToken(sb: SupabaseClient): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Connexion Google native réservée à l’appli.')
  }
  if (!WEB_CLIENT_ID) {
    throw new Error('VITE_GOOGLE_WEB_CLIENT_ID manquant dans le build.')
  }
  const ios = Capacitor.getPlatform() === 'ios'
  if (ios && !IOS_CLIENT_ID) {
    const err = new Error(GOOGLE_IOS_CLIENT_MISSING)
    err.name = GOOGLE_IOS_CLIENT_MISSING
    throw err
  }

  const mod = await import('@capgo/capacitor-social-login')
  const SocialLogin = mod.SocialLogin
  await SocialLogin.initialize({
    google: {
      webClientId: WEB_CLIENT_ID,
      iOSClientId: ios ? IOS_CLIENT_ID : undefined,
      iOSServerClientId: ios ? WEB_CLIENT_ID : undefined,
      mode: 'online',
    },
  })
  const res = await SocialLogin.login({
    provider: 'google',
    options: {
      scopes: ['email', 'profile'],
      forceRefreshToken: true,
    },
  })
  const idToken = extractIdToken(res)
  if (!idToken) {
    throw new Error(
      ios
        ? 'Google n’a pas renvoyé d’idToken. Vérifie le client OAuth iOS et le scheme d’URL inversé.'
        : 'Google n’a pas renvoyé d’idToken. Vérifie le client OAuth Android (SHA-1 Play).',
    )
  }
  const { error } = await sb.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
  })
  if (error) throw new Error(error.message)
}
