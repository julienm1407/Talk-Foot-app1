import { createPortal } from 'react-dom'
import type { CSSProperties, ReactNode } from 'react'
import { useIsMobileComposerDock } from '../../hooks/useIsMobileTouchViewport'
import { cn } from '../../utils/cn'

/** Hauteur du dock saisie seul — la BottomNav est déjà réservée par le shell (`mb`). */
export const MOBILE_CHAT_COMPOSER_DOCK_HEIGHT = '7.25rem'

/**
 * Live match : hauteur réservée sous le fil pour la barre « Écrire… / Replay ».
 * Assez haute pour que le dernier message ne passe pas sous le composer (safe-area inclus côté CSS).
 */
export const CHANNEL_MOBILE_COMPOSER_STACK_HEIGHT = '6.75rem'

/** Hauteur FX (Applaudir / Fumigène…) au-dessus du composer. */
export const CHANNEL_MOBILE_FX_PANEL_EXTRA = '5.25rem'

/**
 * Sur mobile tactile : barre de saisie fixée au-dessus de la BottomNav (portail body).
 * Sur desktop : rendu inline classique.
 */
export function MobileChatComposerDock({
  children,
  className,
  gridRowClassName,
  ariaLabel = 'Écrire un message',
  variant = 'nav',
  /** Hauteur CSS supplémentaire (ex. panneau FX ouvert). */
  extraSpacerHeight,
}: {
  children: ReactNode
  className?: string
  gridRowClassName?: string
  ariaLabel?: string
  /** `channel` : au-dessus des onglets Match / Compo / Pronos (pas de BottomNav). */
  variant?: 'nav' | 'channel'
  extraSpacerHeight?: string
}) {
  const mobileTouch = useIsMobileComposerDock()
  const baseHeight =
    variant === 'channel' ? CHANNEL_MOBILE_COMPOSER_STACK_HEIGHT : MOBILE_CHAT_COMPOSER_DOCK_HEIGHT

  const spacerStyle: CSSProperties = {
    height: extraSpacerHeight
      ? `calc(${baseHeight} + ${extraSpacerHeight})`
      : baseHeight,
  }

  if (mobileTouch && typeof document !== 'undefined') {
    return (
      <>
        <div
          className={cn(
            'tf-chat-compose-spacer shrink-0 lg:hidden',
            variant === 'channel' && 'tf-chat-compose-spacer--channel',
            gridRowClassName,
          )}
          style={spacerStyle}
          aria-hidden
        />
        {createPortal(
          <div
            className={cn(
              'tf-chat-compose-mobile-shell pointer-events-auto touch-manipulation',
              variant === 'channel' && 'tf-chat-compose-mobile-shell--channel',
            )}
            data-tf-chat-compose={variant}
            role="region"
            aria-label={ariaLabel}
          >
            <div className={cn('border-t px-3 py-2.5 sm:px-4 sm:py-3', className)}>{children}</div>
          </div>,
          document.body,
        )}
      </>
    )
  }

  if (variant === 'channel') {
    return <>{children}</>
  }

  return (
    <div
      className={cn(
        'relative z-20 shrink-0 border-t px-3 py-2.5 sm:px-4 sm:py-3',
        gridRowClassName,
        className,
      )}
    >
      {children}
    </div>
  )
}
