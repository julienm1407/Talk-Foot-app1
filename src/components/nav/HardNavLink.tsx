import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { appNavigate } from '../../utils/appNavigate'

type HardNavLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: string
  children: ReactNode
  /** @deprecated Ignoré — toujours le routeur (Capacitor). */
  forceHard?: boolean
}

/**
 * Lien interne Capacitor-safe : toujours React Router (jamais window.location).
 */
export function HardNavLink({
  to,
  children,
  className,
  forceHard: _forceHard = false,
  onClick,
  ...rest
}: HardNavLinkProps) {
  const navigate = useNavigate()
  const href = to.startsWith('/') ? to : `/${to}`
  void _forceHard

  return (
    <a
      {...rest}
      href={href}
      className={cn(className)}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented) return
        e.preventDefault()
        appNavigate(navigate, href)
      }}
    >
      {children}
    </a>
  )
}
