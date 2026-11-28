import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  consumeOAuthCallbackInApp,
  handoffOAuthToNativeApp,
  hasPkceVerifierInStorage,
  isExternalMobileBrowser,
} from '../lib/supabase/oauthCallback'

/**
 * Filet HTTPS `/auth/callback` (Custom Tabs / App Link).
 * N’échange jamais le code PKCE hors de l’app : on le renvoie vers
 * `com.talkfoot.app://auth/callback`.
 */
export function AuthCallbackPage() {
  const [hint, setHint] = useState('Retour vers Talk Foot…')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (Capacitor.isNativePlatform()) {
        const ok = await consumeOAuthCallbackInApp()
        if (cancelled) return
        window.location.replace(ok ? '/' : '/login?oauth=retry')
        return
      }
      if (isExternalMobileBrowser() && !hasPkceVerifierInStorage()) {
        handoffOAuthToNativeApp()
        return
      }
      const ok = await consumeOAuthCallbackInApp()
      if (cancelled) return
      if (ok) {
        window.location.replace('/')
        return
      }
      setHint('Connexion incomplète — réessaie depuis l’app Talk Foot.')
      window.setTimeout(() => window.location.replace('/login?oauth=retry'), 1600)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-[#061222] px-6">
      <p className="relative text-center text-sm font-semibold text-white/80">{hint}</p>
    </div>
  )
}
