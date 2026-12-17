import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'

/**
 * Ouvre une URL externe (OAuth Google, Stripe Checkout).
 * Sur natif : Custom Tabs / SFSafariViewController (évite le blocage WebView Google).
 * Sur web : navigation classique.
 */
export async function openExternalUrl(url: string): Promise<void> {
  if (!url) return
  if (Capacitor.isNativePlatform()) {
    try {
      // Plein écran : sur iPad, `popover` sans ancre ouvre une feuille blanche
      // (vu par App Review sur Sign in with Apple, iPad Air 11").
      await Browser.open({ url, presentationStyle: 'fullscreen' })
      return
    } catch {
      /* Android : ne jamais tomber dans la WebView (Google bloque OAuth). */
      if (Capacitor.getPlatform() === 'android') {
        throw new Error('Impossible d’ouvrir le navigateur système pour Google.')
      }
    }
  }
  window.location.assign(url)
}
