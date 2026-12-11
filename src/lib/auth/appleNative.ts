import { Capacitor } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'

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
    const token =
      (auth as { idToken?: unknown; id_token?: unknown }).idToken ??
      (auth as { id_token?: unknown }).id_token
    if (typeof token === 'string' && token.length > 20) return token
  }
  return null
}

/**
 * Sign in with Apple natif (AuthenticationServices) → id_token Supabase.
 * iOS / iPadOS uniquement. Requiert l’entitlement com.apple.developer.applesignin.
 */
export async function signInAppleWithIdToken(sb: SupabaseClient): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'ios') {
    throw new Error('Connexion Apple native réservée à l’app iOS.')
  }

  const mod = await import('@capgo/capacitor-social-login')
  const SocialLogin = mod.SocialLogin
  await SocialLogin.initialize({
    // iOS : redirectUrl vide (sheet AuthenticationServices, pas de web redirect).
    apple: { redirectUrl: '' },
  })
  const res = await SocialLogin.login({
    provider: 'apple',
    options: {
      scopes: ['email', 'name'],
    },
  })
  const idToken = extractIdToken(res)
  if (!idToken) {
    throw new Error(
      'Apple n’a pas renvoyé d’idToken. Active « Sign in with Apple » (Capabilities) pour com.talkfoot.app.',
    )
  }
  const { error } = await sb.auth.signInWithIdToken({
    provider: 'apple',
    token: idToken,
  })
  if (error) throw new Error(error.message)
}
