import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { Keyboard } from '@capacitor/keyboard'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'
import { configureRevenueCat } from '../lib/payments/revenueCat'
import { consumeOAuthCallbackInApp } from '../lib/supabase/oauthCallback'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { resumeAnonymousSignIn } from '../lib/supabase/ensureSession'

function extractOAuthParams(raw: string): { code: string | null; error: string | null; path: string } {
  let path = '/'
  try {
    if (raw.startsWith('talkfoot://app')) {
      const url = new URL(raw.replace(/^talkfoot:\/\/app\/?/, 'https://talk-foot.com/'))
      path = `${url.pathname}${url.search}${url.hash}` || '/'
      return {
        path,
        code: url.searchParams.get('code') || new URLSearchParams(url.hash.replace(/^#/, '')).get('code'),
        error: url.searchParams.get('error'),
      }
    }
    if (raw.startsWith('com.talkfoot.app://oauth')) {
      const url = new URL(raw.replace(/^com\.talkfoot\.app:\/\/oauth\/?/, 'https://talk-foot.com/'))
      path = `${url.pathname}${url.search}${url.hash}` || '/'
      return {
        path,
        code: url.searchParams.get('code') || new URLSearchParams(url.hash.replace(/^#/, '')).get('code'),
        error: url.searchParams.get('error'),
      }
    }
    if (raw.startsWith('com.talkfoot.app://auth')) {
      const url = new URL(raw)
      const fromHash = new URLSearchParams(url.hash.replace(/^#/, ''))
      return {
        path: `${url.pathname}${url.search}${url.hash}` || '/callback',
        code: url.searchParams.get('code') || fromHash.get('code'),
        error: url.searchParams.get('error') || fromHash.get('error'),
      }
    }
    const url = new URL(raw)
    path = `${url.pathname}${url.search}${url.hash}` || '/'
    const fromHash = new URLSearchParams(url.hash.replace(/^#/, ''))
    return {
      path,
      code: url.searchParams.get('code') || fromHash.get('code'),
      error: url.searchParams.get('error') || fromHash.get('error'),
    }
  } catch {
    return { path, code: null, error: null }
  }
}

async function applyNativeOAuthUrl(raw: string): Promise<void> {
  const parsed = extractOAuthParams(raw)

  await Browser.close().catch(() => undefined)

  if (parsed.code) {
    const sb = getSupabaseBrowserClient()
    if (sb) {
      try {
        const { error } = await sb.auth.exchangeCodeForSession(parsed.code)
        if (!error) {
          resumeAnonymousSignIn()
          await sb.auth.getSession()
        }
      } catch {
        /* consumeOAuthCallbackInApp en secours */
      }
    }
    window.history.replaceState(null, '', '/')
    window.dispatchEvent(new PopStateEvent('popstate'))
    return
  }

  if (parsed.error) {
    window.history.replaceState(null, '', '/login?oauth=retry')
    window.dispatchEvent(new PopStateEvent('popstate'))
    return
  }

  const path = parsed.path
  if (path.includes('#')) {
    window.location.replace(path)
    return
  }
  if (path && path !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, '', path)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }
}

/** Initialise le shell natif Capacitor (status bar, splash, retour Android, deep links, IAP). */
export async function initCapacitorShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return

  document.documentElement.classList.add('tf-native-shell')
  if (Capacitor.getPlatform() === 'android') {
    document.documentElement.classList.add('tf-native-android')
  }
  if (Capacitor.getPlatform() === 'ios') {
    document.documentElement.classList.add('tf-native-ios')
  }

  const blockNativePinch = (e: Event) => {
    e.preventDefault()
  }
  document.addEventListener('gesturestart', blockNativePinch, { passive: false })
  document.addEventListener('gesturechange', blockNativePinch, { passive: false })

  try {
    // Overlay = une seule source de safe-area (CSS). Pas de barre opaque + padding.
    await StatusBar.setOverlaysWebView({ overlay: true })
    await StatusBar.setStyle({ style: Style.Dark })
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#061222' })
    }
  } catch {
    /* plugin indisponible en preview web */
  }

  try {
    await SplashScreen.hide()
  } catch {
    /* ignore */
  }

  const rc = await configureRevenueCat()
  if (!rc.ok && import.meta.env.DEV) {
    console.warn('[Talk Foot] RevenueCat non initialisé:', rc.error)
  }
  if (Capacitor.getPlatform() === 'android') {
    void CapApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back()
        return
      }
      void CapApp.exitApp()
    })
  }

  void CapApp.addListener('appUrlOpen', (event) => {
    try {
      const opened = new URL(event.url)
      if (opened.pathname.startsWith('/p/') || opened.pathname.startsWith('/channel/')) {
        const next = `${opened.pathname}${opened.search}`
        if (`${window.location.pathname}${window.location.search}` !== next) {
          window.history.pushState({}, '', next)
          window.dispatchEvent(new PopStateEvent('popstate'))
        }
      }
    } catch {
      /* ignore */
    }
    void applyNativeOAuthUrl(event.url).catch(() => undefined)
  })

  try {
    const launch = await CapApp.getLaunchUrl()
    if (launch?.url) {
      await applyNativeOAuthUrl(launch.url)
    }
  } catch {
    /* ignore */
  }

  void consumeOAuthCallbackInApp().catch(() => undefined)

  if (Capacitor.getPlatform() === 'ios') {
    try {
      await Keyboard.setAccessoryBarVisible({ isVisible: true })
    } catch {
      /* ignore */
    }
  }
}
