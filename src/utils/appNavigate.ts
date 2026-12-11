import type { NavigateFunction } from 'react-router-dom'
import { routerNavigateTo } from './hardNavigate'

/**
 * Navigation in-app Capacitor-safe : toujours le routeur React,
 * jamais window.location / <a> full reload (sauf filet Android profil).
 *
 * Important : naviguer AVANT de fermer l’overlay. Sinon le caller (search/inbox)
 * se démonte et le navigate() suivant est souvent un no-op.
 */
export function appNavigate(
  navigate: NavigateFunction,
  path: string,
  opts?: {
    replace?: boolean
    /** Fermer panneau / overlay après avoir lancé la navigation. */
    beforeNavigate?: () => void
  },
): void {
  const target = path.startsWith('/') ? path : `/${path}`
  routerNavigateTo(navigate, target, { replace: opts?.replace })
  try {
    opts?.beforeNavigate?.()
  } catch {
    /* ignore */
  }
}
