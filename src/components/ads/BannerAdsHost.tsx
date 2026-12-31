import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { hasAdMobBannerUnit } from '../../config/admob'
import {
  hideBannerAd,
  nativeAdsAvailable,
  removeBannerAd,
  showBannerAd,
} from '../../lib/ads/admobNative'
import { useSubscription } from '../../hooks/useSubscription'

function bannerAllowed(path: string): boolean {
  if (path.startsWith('/channel/')) return false
  if (path.startsWith('/login')) return false
  if (path === '/jeu' || path.startsWith('/jeu/')) return false
  if (path.startsWith('/formules') || path.startsWith('/abonnement')) return false
  if (path.startsWith('/boutique/medailles')) return false
  return true
}

function setBannerOffset(on: boolean) {
  document.documentElement.style.setProperty('--tf-banner-offset', on ? '54px' : '0px')
}

/** Petit bandeau AdMob au-dessus de la barre du bas. Pas de plein écran. */
export function BannerAdsHost() {
  const { pathname } = useLocation()
  const { showAds } = useSubscription()
  const visible = useRef(false)

  useEffect(() => {
    if (!nativeAdsAvailable() || !hasAdMobBannerUnit() || !showAds || !bannerAllowed(pathname)) {
      if (visible.current) {
        visible.current = false
        setBannerOffset(false)
        void hideBannerAd()
      }
      return
    }

    let cancelled = false
    let tries = 0
    const keyboardOpen = () => document.documentElement.classList.contains('tf-keyboard-open')

    const sync = () => {
      if (cancelled) return
      if (keyboardOpen()) {
        if (visible.current) {
          visible.current = false
          setBannerOffset(false)
          void hideBannerAd()
        }
        return
      }
      void showBannerAd().then((res) => {
        if (cancelled) return
        visible.current = res.ok
        setBannerOffset(res.ok)
        if (!res.ok && res.reason === 'unavailable' && tries < 8) {
          tries += 1
          window.setTimeout(sync, 700)
        }
      })
    }

    sync()
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [pathname, showAds])

  useEffect(() => {
    return () => {
      setBannerOffset(false)
      void removeBannerAd()
    }
  }, [])

  return null
}
