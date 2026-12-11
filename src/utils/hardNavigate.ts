import type { NavigateFunction } from 'react-router-dom'

export function isProfilePath(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, '') || '/'
  return p === '/profile' || p.startsWith('/profile/')
}

function isNativeAndroidShell(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('tf-native-android')
  )
}

function normalizeAppPath(path: string): string {
  return path.startsWith('/') ? path : `/${path}`
}

/**
 * Navigation SPA via le routeur — pas de rechargement WKWebView / Capacitor.
 * (Ancien `window.location.assign` gardé uniquement pour OAuth / sorties store / filet Android profil.)
 */
export function routerNavigateTo(
  navigate: NavigateFunction,
  path: string,
  opts?: { replace?: boolean },
): void {
  const target = normalizeAppPath(path)
  const leavingProfile =
    typeof window !== 'undefined' &&
    isProfilePath(window.location.pathname) &&
    !isProfilePath(target)

  /**
   * Android natif : depuis /profile, les navigate() lancés depuis les portails
   * TopBar/BottomNav/search/inbox sont souvent sans effet (UI bloquée, setState OK).
   * Sortie forcée = seul moyen fiable de débloquer Accueil / Matchs / fiche joueur.
   */
  if (leavingProfile && isNativeAndroidShell()) {
    hardNavigateTo(target)
    return
  }

  navigate(target, { replace: opts?.replace, state: { tfNavAt: Date.now() } })
}

/** Rechargement complet — utilisé pour OAuth / filet Android profil. */
export function hardNavigateTo(path: string): void {
  const target = normalizeAppPath(path)
  const base = import.meta.env.BASE_URL ?? '/'
  const prefix = base === '/' || base === '' ? '' : base.replace(/\/$/, '')
  window.location.assign(`${prefix}${target}`)
}
