import { Capacitor } from '@capacitor/core'
import { Browser } from '@capacitor/browser'
import { APP_STORE_ITMS_URL, APP_STORE_URL, PLAY_STORE_URL } from '../config/appStores'

/**
 * Ouvre la fiche FR Talk Foot. `AppUpdate.openAppStore` pointe vers
 * `https://apps.apple.com/app/id…` (sans /fr/) → « indisponible dans votre pays ».
 */
export async function openTalkFootIosAppStore(): Promise<void> {
  try {
    window.location.assign(APP_STORE_ITMS_URL)
    return
  } catch {
    /* WKWebView refuse parfois itms-apps */
  }
  try {
    await Browser.open({ url: APP_STORE_URL })
  } catch {
    window.open(APP_STORE_URL, '_blank', 'noopener,noreferrer')
  }
}

export async function openTalkFootPlayStore(): Promise<void> {
  if (Capacitor.getPlatform() === 'android') {
    try {
      await Browser.open({ url: PLAY_STORE_URL })
      return
    } catch {
      /* repli */
    }
  }
  window.open(PLAY_STORE_URL, '_blank', 'noopener,noreferrer')
}
