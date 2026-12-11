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

export type TfAppNavigateDetail = {
  path: string
  replace?: boolean
}

/** Événement écouté dans AppShell (hors pile clic portail) pour quitter /profile sur Android. */
export const TF_APP_NAVIGATE_EVENT = 'tf-app-navigate'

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
   * Android natif : depuis /profile, navigate() synchrone depuis les portails
   * TopBar/BottomNav est souvent sans effet. On sort en différé (hors pile clic),
   * puis filet hard reload seulement si l’URL n’a pas bougé — évite de « rebooter »
   * la session (flash Connexion) à chaque Accueil / Matchs.
   */
  if (leavingProfile && isNativeAndroidShell()) {
    try {
      document.body.style.overflow = ''
      ;(document.activeElement as HTMLElement | null)?.blur?.()
    } catch {
      /* ignore */
    }

    const goSoft = () => {
      window.dispatchEvent(
        new CustomEvent<TfAppNavigateDetail>(TF_APP_NAVIGATE_EVENT, {
          detail: { path: target, replace: opts?.replace },
        }),
      )
      try {
        navigate(target, { replace: opts?.replace, state: { tfNavAt: Date.now() } })
      } catch {
        /* ignore */
      }
    }

    window.setTimeout(goSoft, 0)
    window.setTimeout(() => {
      if (isProfilePath(window.location.pathname) && !isProfilePath(target)) {
        hardNavigateTo(target)
      }
    }, 180)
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
