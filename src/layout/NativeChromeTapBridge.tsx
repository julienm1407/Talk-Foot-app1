import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { routerNavigateTo } from '../utils/hardNavigate'

const TOP_SHELL = '.tf-app-topbar-mobile-shell'
const BOTTOM_SHELL = '.tf-app-bottomnav-mobile-shell'

function isNativeShell(): boolean {
  return document.documentElement.classList.contains('tf-native-shell')
}

function isProfileOpen(): boolean {
  return document.documentElement.classList.contains('tf-on-profile')
}

function pointInRect(x: number, y: number, box: DOMRect): boolean {
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
}

function controlAtPoint(shell: HTMLElement, x: number, y: number): HTMLElement | null {
  const controls = [...shell.querySelectorAll('button, a[href]')]
  for (const node of controls) {
    if (!(node instanceof HTMLElement)) continue
    if (pointInRect(x, y, node.getBoundingClientRect())) return node
  }
  return null
}

function eventPoint(event: Event): { x: number; y: number; target: EventTarget | null } | null {
  if (event instanceof PointerEvent) {
    return { x: event.clientX, y: event.clientY, target: event.target }
  }
  if (event instanceof TouchEvent) {
    const touch = event.changedTouches[0]
    if (!touch) return null
    return { x: touch.clientX, y: touch.clientY, target: event.target }
  }
  return null
}

/**
 * App native : depuis le profil, le WebView peut envoyer le tap au scroll
 * alors que le doigt est sur TopBar / BottomNav. Le site n’a pas ce trou.
 * On rétablit l’action à partir des coordonnées, sans rechargement.
 */
export function NativeChromeTapBridge() {
  const navigate = useNavigate()

  useEffect(() => {
    let lastAt = 0

    const activate = (event: Event) => {
      if (!isNativeShell() || !isProfileOpen()) return
      const point = eventPoint(event)
      if (!point) return

      const shells = [TOP_SHELL, BOTTOM_SHELL]
        .map((sel) => document.querySelector(sel))
        .filter((node): node is HTMLElement => node instanceof HTMLElement)

      const shell = shells.find((node) => pointInRect(point.x, point.y, node.getBoundingClientRect()))
      if (!shell) return

      if (point.target instanceof Node && shell.contains(point.target)) return
      /* Le doigt était sur un vrai bouton d’un panneau au-dessus (recherche, notifications…) :
         ne pas relancer le bouton de la barre caché dessous (sinon « Annuler » ouvrait les notifications). */
      if (
        point.target instanceof Element &&
        point.target.closest('button, a[href], input, textarea, select, [role="dialog"], [aria-modal="true"]')
      ) {
        return
      }

      const control = controlAtPoint(shell, point.x, point.y)
      if (!control) return

      const now = Date.now()
      if (now - lastAt < 350) return
      lastAt = now

      event.preventDefault()
      event.stopPropagation()

      const to = control.getAttribute('data-tf-nav-to')
      if (to) {
        routerNavigateTo(navigate, to)
        return
      }
      control.click()
    }

    document.addEventListener('pointerup', activate, true)
    document.addEventListener('touchend', activate, { capture: true, passive: false })
    return () => {
      document.removeEventListener('pointerup', activate, true)
      document.removeEventListener('touchend', activate, true)
    }
  }, [navigate])

  return null
}
