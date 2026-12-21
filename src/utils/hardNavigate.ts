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

function routeAlreadyThere(target: string): boolean {
  return pathOnly(window.location.pathname) === pathOnly(target)
}

function profileLayerStillPainted(): boolean {
  return Boolean(document.querySelector('[data-tf-profile-scroll]'))
}

function syncHistory(target: string, replace?: boolean): void {
  const state = { tfNavAt: Date.now() }
  if (replace) window.history.replaceState(state, '', target)
  else window.history.pushState(state, '', target)
  window.dispatchEvent(new PopStateEvent('popstate', { state }))
}

function repaintMain(): void {
  const main = document.getElementById('main-content')
  if (!main) return
  const previous = main.style.display
  main.style.display = 'none'
  void main.offsetHeight
  main.style.display = previous
}

function settleAndroidProfileLeave(
  navigate: NavigateFunction,
  target: string,
  replace?: boolean,
): void {
  if (!routeAlreadyThere(target)) {
    syncHistory(target, replace)
    try {
      navigate(target, { replace, state: { tfNavAt: Date.now() } })
    } catch {
      /* ignore */
    }
  }

  if (!isProfilePath(window.location.pathname) && profileLayerStillPainted()) {
    window.dispatchEvent(new Event(TF_FORCE_ROUTE_REMOUNT_EVENT))
  }

  if (!isProfilePath(window.location.pathname)) {
    repaintMain()
  }
}

/**
 * Navigation SPA via le routeur, sans rechargement.
 * Sur l’app native, quitter /profile passe aussi par AppShell et, si besoin,
 * par l’historique — le routeur seul peut laisser l’écran profil affiché.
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
    !isProfilePath(pathOnly(target))

  const go = () => {
    navigate(target, { replace: opts?.replace, state: { tfNavAt: Date.now() } })
  }

  if (!(leavingProfile && isNativeShell())) {
    go()
    return
  }

  releaseProfileChrome()

  window.setTimeout(() => {
    window.dispatchEvent(
      new CustomEvent<TfAppNavigateDetail>(TF_APP_NAVIGATE_EVENT, {
        detail: { path: target, replace: opts?.replace },
      }),
    )
    try {
      go()
    } catch {
      /* ignore */
    }
  }, 0)

  window.setTimeout(() => settleAndroidProfileLeave(navigate, target, opts?.replace), 48)
  window.setTimeout(() => settleAndroidProfileLeave(navigate, target, opts?.replace), 180)
}

/** Rechargement complet — OAuth et sorties store uniquement. */
export function hardNavigateTo(path: string): void {
  const target = normalizeAppPath(path)
  const base = import.meta.env.BASE_URL ?? '/'
  const prefix = base === '/' || base === '' ? '' : base.replace(/\/$/, '')
  window.location.assign(`${prefix}${target}`)
}
