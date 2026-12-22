import type { NavigateFunction } from 'react-router-dom'

export function isProfilePath(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, '') || '/'
  return p === '/profile' || p.startsWith('/profile/')
}

function isNativeShell(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('tf-native-shell')
  )
}

function normalizeAppPath(path: string): string {
  return path.startsWith('/') ? path : `/${path}`
}

function pathOnly(path: string): string {
  const raw = path.split('#')[0]?.split('?')[0] ?? '/'
  return raw.replace(/\/+$/, '') || '/'
}

export type TfAppNavigateDetail = {
  path: string
  replace?: boolean
}

/** AppShell navigue hors de la pile du clic portail. */
export const TF_APP_NAVIGATE_EVENT = 'tf-app-navigate'

function releaseProfileChrome(): void {
  try {
    document.body.style.overflow = ''
    document.documentElement.classList.remove('tf-keyboard-open', 'tf-keyboard-overlay')
    document.documentElement.style.setProperty('--tf-keyboard-offset', '0px')
    ;(document.activeElement as HTMLElement | null)?.blur?.()
  } catch {
    /* ignore */
  }
}

/** Le profil est encore à l’écran, même si l’URL a déjà bougé. */
function profileStillShowing(): boolean {
  if (typeof document === 'undefined') return false
  if (document.documentElement.classList.contains('tf-on-profile')) return true
  if (document.querySelector('[data-tf-profile-scroll]')) return true
  return typeof window !== 'undefined' && isProfilePath(window.location.pathname)
}

/**
 * Navigation SPA via le routeur.
 * Sur l’app native, quitter le profil recharge la page cible.
 * Le routeur ignore souvent ce changement depuis les barres du profil ;
 * le rechargement est le même mécanisme que la déconnexion, qui fonctionne.
 */
export function routerNavigateTo(
  navigate: NavigateFunction,
  path: string,
  opts?: { replace?: boolean },
): void {
  const target = normalizeAppPath(path)
  const leavingProfile =
    typeof window !== 'undefined' &&
    profileStillShowing() &&
    !isProfilePath(pathOnly(target))

  if (leavingProfile && isNativeShell()) {
    releaseProfileChrome()
    hardNavigateTo(target)
    return
  }

  releaseProfileChrome()
  navigate(target, { replace: opts?.replace, state: { tfNavAt: Date.now() } })
}

/** Rechargement complet — OAuth, sorties store, et sortie du profil natif. */
export function hardNavigateTo(path: string): void {
  const target = normalizeAppPath(path)
  const base = import.meta.env.BASE_URL ?? '/'
  const prefix = base === '/' || base === '' ? '' : base.replace(/\/$/, '')
  window.location.assign(`${prefix}${target}`)
}
