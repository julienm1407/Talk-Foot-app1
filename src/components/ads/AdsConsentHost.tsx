import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { startHomeAdsConsent } from '../../lib/ads/admobNative'

/** UMP puis ATT, une fois l’accueil affiché. Pas sur l’écran de connexion. */
export function AdsConsentHost() {
  const { pathname } = useLocation()
  const started = useRef(false)

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || started.current) return
    if (pathname !== '/') return
    started.current = true
    void startHomeAdsConsent()
  }, [pathname])

  return null
}
