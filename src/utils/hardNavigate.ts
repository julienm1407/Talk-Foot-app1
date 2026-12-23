import type { NavigateFunction } from 'react-router-dom'

export function isProfilePath(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, '') || '/'
  return p === '/profile' || p.startsWith('/profile/')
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

/** Demande à AppShell de démonter la page profil immédiatement (avant la transition du routeur). */
export const TF_PROFILE_LEAVE_EVENT = 'tf-profile-leave'

/** Remonte l’écran si l’URL a quitté le profil mais la page profil est encore peinte. */
export const TF_FORCE_ROUTE_REMOUNT_EVENT = 'tf-force-route-remount'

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

/** Anti double-tap : un même tap peut arriver en click natif + relance pointerup/touchend. */
let lastNavTarget = ''
let lastNavAt = 0

/**
 * Navigation SPA via le routeur, sans rechargement.
 * Une seule entrée d’historique par tap (plus de double push qui cassait le bouton Retour).
 * En quittant le profil : si l’écran profil est encore là après 450 ms, on remonte la route ;
 * s’il y est toujours à 1,2 s, rechargement complet vers la cible (filet anti « bloqué sur le profil »).
 */
export function routerNavigateTo(
  navigate: NavigateFunction,
  path: string,
  opts?: { replace?: boolean },
): void {
  const target = normalizeAppPath(path)
  const now = Date.now()
  if (target === lastNavTarget && now - lastNavAt < 450) return
  lastNavTarget = target
  lastNavAt = now

  const leavingProfile =
    typeof window !== 'undefined' &&
    profileStillShowing() &&
    !isProfilePath(pathOnly(target))

  releaseProfileChrome()
  if (leavingProfile) {
    document.documentElement.classList.remove('tf-on-profile')
    window.dispatchEvent(new Event(TF_PROFILE_LEAVE_EVENT))
  }

  try {
    navigate(target, { replace: opts?.replace, state: { tfNavAt: now } })
  } catch {
    hardNavigateTo(target)
    return
  }

  if (!leavingProfile) return

  const stale = () => lastNavTarget !== target || lastNavAt !== now
  window.setTimeout(() => {
    if (stale()) return
    if (isProfilePath(window.location.pathname)) {
      hardNavigateTo(target)
      return
    }
    if (document.querySelector('[data-tf-profile-scroll]')) {
      window.dispatchEvent(new Event(TF_FORCE_ROUTE_REMOUNT_EVENT))
    }
  }, 450)
  window.setTimeout(() => {
    if (stale()) return
    if (isProfilePath(window.location.pathname) || document.querySelector('[data-tf-profile-scroll]')) {
      hardNavigateTo(target)
    }
  }, 1200)
}

/** Rechargement complet — OAuth, sorties store, et filet si le profil reste bloqué. */
export function hardNavigateTo(path: string): void {
  const target = normalizeAppPath(path)
  const base = import.meta.env.BASE_URL ?? '/'
  const prefix = base === '/' || base === '' ? '' : base.replace(/\/$/, '')
  window.location.assign(`${prefix}${target}`)
}
