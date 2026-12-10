import type { NavigateFunction } from 'react-router-dom'
import { routerNavigateTo } from './hardNavigate'

/**
 * Navigation in-app Capacitor-safe : toujours le routeur React,
 * jamais window.location / <a> full reload.
 * Ferme d’abord les overlays (sync), puis navigue au frame suivant.
 */
export function appNavigate(
  navigate: NavigateFunction,
  path: string,
  opts?: {
    replace?: boolean
    /** Fermer panneau / overlay avant de naviguer. */
    beforeNavigate?: () => void
  },
): void {
  const target = path.startsWith('/') ? path : `/${path}`
  try {
    opts?.beforeNavigate?.()
  } catch {
    /* ignore */
  }
  window.requestAnimationFrame(() => {
    routerNavigateTo(navigate, target, { replace: opts?.replace })
  })
}
