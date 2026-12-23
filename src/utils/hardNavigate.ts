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

function routeAlreadyThere(target: string): boolean {
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  return current === target || pathOnly(window.location.pathname) === pathOnly(target)
}

function spaNavigate(
  navigate: NavigateFunction,
  target: string,
  replace?: boolean,
): void {
  window.dispatchEvent(
    new CustomEvent<TfAppNavigateDetail>(TF_APP_NAVIGATE_EVENT, {
      detail: { path: target, replace },
    }),
  )
  try {
    navigate(target, { replace, state: { tfNavAt: Date.now() } })
  } catch {
    /* ignore */
  }
}

function settleNativeProfileLeave(
  navigate: NavigateFunction,
  target: string,
  replace?: boolean,
): void {
  if (isProfilePath(window.location.pathname) || !routeAlreadyThere(target)) {
    spaNavigate(navigate, target, replace)
  }
  if (!isProfilePath(window.location.pathname) && profileStillShowing()) {
    window.dispatchEvent(new Event(TF_FORCE_ROUTE_REMOUNT_EVENT))
  }
}

/**
 * Navigation SPA via le routeur, sans rechargement.
 * Sur l’app native, quitter le profil passe par AppShell, hors du clic.
 * Un rechargement n’intervient que si le profil est encore affiché après les relances.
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

  releaseProfileChrome()

  if (leavingProfile && isNativeShell()) {
    spaNavigate(navigate, target, opts?.replace)
    window.setTimeout(() => settleNativeProfileLeave(navigate, target, opts?.replace), 40)
    window.setTimeout(() => settleNativeProfileLeave(navigate, target, opts?.replace), 160)
    window.setTimeout(() => {
      if (isProfilePath(window.location.pathname)) {
        hardNavigateTo(target)
        return
      }
      if (profileStillShowing()) {
        window.dispatchEvent(new Event(TF_FORCE_ROUTE_REMOUNT_EVENT))
      }
    }, 700)
    return
  }

  navigate(target, { replace: opts?.replace, state: { tfNavAt: Date.now() } })
}

/** Rechargement complet — OAuth, sorties store, et filet si le profil reste bloqué. */
export function hardNavigateTo(path: string): void {
  const target = normalizeAppPath(path)
  const base = import.meta.env.BASE_URL ?? '/'
  const prefix = base === '/' || base === '' ? '' : base.replace(/\/$/, '')
  window.location.assign(`${prefix}${target}`)
}
