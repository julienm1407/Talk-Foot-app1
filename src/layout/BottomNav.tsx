import { useMemo, useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { cn } from '../utils/cn'
import {
  BOTTOM_NAV_MORE_ROUTES,
  BOTTOM_NAV_PRIMARY_ROUTES,
  getAppSectionTheme,
  isRouteActiveForSection,
} from '../theme/appSectionThemes'
import { useAppearance } from '../contexts/AppearanceContext'
import { TF_FOCUS_VISIBLE } from '../theme/designSystem'
import { BottomNavMoreSheet } from './BottomNavMoreSheet'
import { useIsMobileTouchViewport } from '../hooks/useIsMobileTouchViewport'
import { routerNavigateTo } from '../utils/hardNavigate'

function navActiveRing(section: (typeof BOTTOM_NAV_PRIMARY_ROUTES)[number]['section'], L: boolean) {
  if (section === 'matches') return L ? 'ring-tf-nav-match/50' : 'ring-tf-nav-match/55'
  if (section === 'pronostic') return L ? 'ring-tf-cta/50' : 'ring-tf-cta/55'
  if (section === 'groups') return L ? 'ring-tf-nav-groups/50' : 'ring-tf-nav-groups/55'
  return L ? 'ring-tf-dark/22' : 'ring-white/20'
}

export function BottomNav() {
  const location = useLocation()
  const navigate = useNavigate()
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const showMobileNav = useIsMobileTouchViewport()
  const [moreOpen, setMoreOpen] = useState(false)
  /** Un tap peut arriver deux fois (click natif + relance pointerup) : sans garde, « Plus » s’ouvrait puis se refermait. */
  const lastMoreToggleAt = useRef(0)
  const toggleMore = useCallback(() => {
    const now = Date.now()
    if (now - lastMoreToggleAt.current < 400) return
    lastMoreToggleAt.current = now
    setMoreOpen((v) => !v)
  }, [])

  useEffect(() => {
    setMoreOpen(false)
    document.body.style.overflow = ''
  }, [location.pathname, location.hash])

  /** Si le scroll profil vole le tap, le pointerup tombe hors du bouton : on rétablit le hit. */
  useEffect(() => {
    const onPointerUp = (event: PointerEvent) => {
      const shell = document.querySelector('.tf-app-bottomnav-mobile-shell')
      if (!(shell instanceof HTMLElement)) return
      const box = shell.getBoundingClientRect()
      if (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
      ) {
        return
      }
      const stack = document.elementsFromPoint(event.clientX, event.clientY)
      if (stack.some((el) => shell.contains(el))) return
      const btn = [...shell.querySelectorAll('button')].find((candidate) => {
        const r = candidate.getBoundingClientRect()
        return (
          event.clientX >= r.left &&
          event.clientX <= r.right &&
          event.clientY >= r.top &&
          event.clientY <= r.bottom
        )
      })
      if (!btn) return
      event.preventDefault()
      event.stopPropagation()
      btn.click()
    }
    document.addEventListener('pointerup', onPointerUp, true)
    return () => document.removeEventListener('pointerup', onPointerUp, true)
  }, [])

  const closeMore = () => setMoreOpen(false)

  const goTo = useCallback(
    (to: string) => {
      closeMore()
      const targetPath = to || '/'
      const normalizedPath = location.pathname || '/'
      const alreadyThere =
        normalizedPath === targetPath ||
        (targetPath === '/' && (normalizedPath === '/' || normalizedPath === ''))
      routerNavigateTo(navigate, targetPath, { replace: alreadyThere })
    },
    [location.pathname, navigate],
  )

  const moreActive = useMemo(
    () =>
      BOTTOM_NAV_MORE_ROUTES.some(({ section }) =>
        isRouteActiveForSection(section, location.pathname, location.hash),
      ),
    [location.pathname, location.hash],
  )

  if (!showMobileNav) return null

  const chrome = (
    <>
      <BottomNavMoreSheet open={moreOpen} onClose={closeMore} onNavigate={goTo} />
      <nav
        className={cn(
          'tf-app-bottomnav border-t pb-[var(--tf-sys-bottom-inset,env(safe-area-inset-bottom,0px))] backdrop-blur-xl',
          L
            ? 'border-tf-dark/12 bg-[color:var(--tf-page-bg-light)] shadow-[0_-8px_32px_rgba(2,52,88,0.08)]'
            : 'border-tf-dark-alt/50 bg-tf-dark shadow-[0_-12px_40px_rgba(0,0,0,0.35)]',
        )}
        aria-label="Bottom navigation"
      >
        <div className="mx-auto grid w-full max-w-tf-content grid-cols-5 gap-0.5 px-1.5 py-2 sm:gap-1 sm:px-2">
          {BOTTOM_NAV_PRIMARY_ROUTES.map(({ to, section, icon }) => {
            const th = getAppSectionTheme(section)
            const active = isRouteActiveForSection(section, location.pathname, location.hash)
            return (
              <button
                key={to}
                type="button"
                data-tf-nav-to={to}
                onClick={() => goTo(to)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'tf-nav-pill flex min-h-tf-touch flex-col items-center justify-center gap-1 rounded-tf-xl px-1.5 py-2 text-[11px] font-bold leading-tight outline-none active:scale-[0.96]',
                  th.nav.focus,
                  active
                    ? cn(
                        'ring-1 shadow-sm',
                        L ? 'bg-tf-white text-tf-dark' : 'bg-white/12 text-white',
                        navActiveRing(section, L),
                      )
                    : cn(
                        L ? 'text-tf-app-muted hover:text-tf-app-fg' : 'text-sky-200/92 hover:text-white',
                        L ? 'hover:bg-tf-dark/[0.06]' : 'hover:bg-white/12',
                      ),
                )}
              >
                <span className="text-lg leading-none" aria-hidden="true">
                  {icon}
                </span>
                <span className="max-w-full truncate text-center">{section === 'groups' ? 'Salons' : th.label}</span>
              </button>
            )
          })}

          <button
            type="button"
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            aria-label="Plus — boutique, formules, classements ligues"
            onClick={toggleMore}
            className={cn(
              TF_FOCUS_VISIBLE,
              'tf-nav-pill flex min-h-tf-touch flex-col items-center justify-center gap-1 rounded-tf-xl px-1.5 py-2 text-[11px] font-bold leading-tight outline-none active:scale-[0.96]',
              moreOpen || moreActive
                ? cn(
                    'ring-1 shadow-sm',
                    L ? 'bg-tf-white text-tf-dark ring-amber-400/45' : 'bg-white/12 text-white ring-amber-300/40',
                  )
                : cn(
                    L ? 'text-tf-app-muted hover:bg-tf-dark/[0.06] hover:text-tf-app-fg' : 'text-sky-200/92 hover:bg-white/12 hover:text-white',
                  ),
            )}
          >
            <span className="text-lg leading-none" aria-hidden="true">
              ⋯
            </span>
            <span className="max-w-full truncate text-center">Plus</span>
          </button>
        </div>
      </nav>
    </>
  )

  if (typeof document !== 'undefined') {
    return createPortal(<div className="tf-app-bottomnav-mobile-shell">{chrome}</div>, document.body)
  }

  return chrome
}
