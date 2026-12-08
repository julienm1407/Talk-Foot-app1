import type { NavigateFunction } from 'react-router-dom'

export function isProfilePath(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, '') || '/'
  return p === '/profile' || p.startsWith('/profile/')
}

/**
 * Navigation SPA via le routeur — pas de rechargement WKWebView / Capacitor.
 * (Ancien `window.location.assign` gardé uniquement pour OAuth / sorties store.)
 */
export function routerNavigateTo(
  navigate: NavigateFunction,
  path: string,
  opts?: { replace?: boolean },
): void {
  const target = path.startsWith('/') ? path : `/${path}`
  navigate(target, { replace: opts?.replace, state: { tfNavAt: Date.now() } })
}

/** @deprecated Prefer routerNavigateTo — ne plus utiliser pour le shell app. */
export function hardNavigateTo(path: string): void {
  const target = path.startsWith('/') ? path : `/${path}`
  const base = import.meta.env.BASE_URL ?? '/'
  const prefix = base === '/' || base === '' ? '' : base.replace(/\/$/, '')
  window.location.assign(`${prefix}${target}`)
}
