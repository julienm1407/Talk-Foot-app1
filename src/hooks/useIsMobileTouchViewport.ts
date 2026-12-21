import { useSyncExternalStore } from 'react'

/**
 * Téléphone / tablette tactile (composer dock, etc.).
 * Safari « Site bureau » sur iPhone : hover none + pointer coarse.
 */
const TOUCH_QUERY = '(hover: none) and (pointer: coarse)'
/**
 * Chrome compact (onglets Tribune/Compos, bottom nav) :
 * téléphone + tablette jusqu’à xl (couvre 768×1024 et 1024×1366).
 * Aligné sur Tailwind `max-xl` / `xl:` (1280 px).
 */
const COMPACT_QUERY = '(max-width: 1279px)'
/** Tribune : chrome compact sous 1000px (desktop large = grille 3 cols plus tôt). */
const CHANNEL_COMPACT_QUERY = '(max-width: 999px)'
/** Tablette portrait / paysage (hors téléphone étroit). */
const TABLET_QUERY = '(min-width: 768px) and (max-width: 1279px)'

function isNativeShell(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('tf-native-shell')
  )
}

function subscribeCompact(cb: () => void) {
  const mq = window.matchMedia(COMPACT_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

function subscribeTouchOrCompact(cb: () => void) {
  const touchMq = window.matchMedia(TOUCH_QUERY)
  const compactMq = window.matchMedia(COMPACT_QUERY)
  touchMq.addEventListener('change', cb)
  compactMq.addEventListener('change', cb)
  return () => {
    touchMq.removeEventListener('change', cb)
    compactMq.removeEventListener('change', cb)
  }
}

function subscribeTablet(cb: () => void) {
  const mq = window.matchMedia(TABLET_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

/**
 * Chrome match compact (onglets Tribune/Compos/…) — téléphone + tablette (< 1280).
 * Au-delà : grille desktop 3 colonnes.
 */
export function useIsMobileTouchViewport() {
  return useSyncExternalStore(
    subscribeCompact,
    () => isNativeShell() || window.matchMedia(COMPACT_QUERY).matches,
    () => true,
  )
}

/** Composer dock fixe : appareil tactile ou viewport compact. */
export function useIsMobileComposerDock() {
  return useSyncExternalStore(
    subscribeTouchOrCompact,
    () =>
      window.matchMedia(TOUCH_QUERY).matches || window.matchMedia(COMPACT_QUERY).matches,
    () => true,
  )
}

export function useIsTabletViewport() {
  return useSyncExternalStore(
    subscribeTablet,
    () => window.matchMedia(TABLET_QUERY).matches,
    () => false,
  )
}

function subscribeChannelCompact(cb: () => void) {
  const narrow = window.matchMedia(CHANNEL_COMPACT_QUERY)
  const touch = window.matchMedia(TOUCH_QUERY)
  narrow.addEventListener('change', cb)
  touch.addEventListener('change', cb)
  return () => {
    narrow.removeEventListener('change', cb)
    touch.removeEventListener('change', cb)
  }
}

/** Chrome tribune compact : < 1000px ou appareil tactile (pas toute la plage < 1280). */
export function useIsChannelCompactViewport() {
  return useSyncExternalStore(
    subscribeChannelCompact,
    () =>
      window.matchMedia(CHANNEL_COMPACT_QUERY).matches || window.matchMedia(TOUCH_QUERY).matches,
    () => true,
  )
}
