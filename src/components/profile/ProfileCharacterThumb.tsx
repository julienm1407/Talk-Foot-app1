import { useEffect, useRef, useState } from 'react'
import type { UserProfile } from '../../types/profile'
import { cn } from '../../utils/cn'
import { resolveModularAvatarState } from '../../features/avatar2d/modularAvatarState'
import { ModularAvatarHeadThumb } from './ModularAvatarCanvas'
import {
  MODULAR_PP_CHAT_COMPACT_FRAMING,
  MODULAR_PP_CHAT_FRAMING,
  MODULAR_PP_HEAD_RENDER_BASE_PX,
  MODULAR_PP_LEADERBOARD_FRAMING,
  MODULAR_PP_NAV_FRAMING,
  type ModularThumbCrop,
} from './modularPPFraming'

export {
  MODULAR_PP_CHAT_COMPACT_FRAMING,
  MODULAR_PP_CHAT_FRAMING,
  MODULAR_PP_LEADERBOARD_FRAMING,
  MODULAR_PP_NAV_FRAMING,
}

const PRESETS = {
  xs: 28,
  sm: 40,
  md: 56,
  chat: 72,
  lg: 96,
} as const

function fillsParentShell(className?: string) {
  return Boolean(className && /(?:^|\s)!?(?:h|w)-full/.test(className))
}

function resolveRenderSizes(
  shellPx: number,
  fallbackPx: number,
  framingMode: 'auto' | 'topbar',
): { shellSize: number; renderSize: number } {
  const shellSize = Math.max(16, shellPx || fallbackPx)
  let renderSize = shellSize
  if (framingMode === 'topbar') {
    renderSize =
      shellSize < MODULAR_PP_HEAD_RENDER_BASE_PX
        ? shellSize
        : Math.max(MODULAR_PP_HEAD_RENDER_BASE_PX, shellSize)
  } else if (shellSize < 32) {
    renderSize = fallbackPx
  }
  return { shellSize, renderSize }
}

export function ProfileCharacterThumb({
  profile,
  size = 'md',
  shellPx: shellPxProp,
  framingMode = 'auto',
  crop = 'head',
  headOffsetPx = 0,
  headScale = 1,
  imagePriority = false,
  className,
  'aria-label': ariaLabel,
}: {
  profile: UserProfile
  size?: keyof typeof PRESETS
  /** Taille réelle du cercle (px) — évite le décalage preset vs conteneur CSS. */
  shellPx?: number
  framingMode?: 'auto' | 'topbar'
  /** `bust` = tête + maillot (chat / tribune) ; `head` = visage (nav). */
  crop?: ModularThumbCrop
  headOffsetPx?: number
  headScale?: number
  /** Chargement immédiat des calques (vignette visible au-dessus de la ligne de flottaison). */
  imagePriority?: boolean
  peerFanClubId?: string | null
  className?: string
  'aria-label'?: string
}) {
  const thumbPx = shellPxProp ?? PRESETS[size]
  const fillParent = fillsParentShell(className)
  const profilePhotoUrl = profile.profilePhotoDataUrl?.trim()
  const shellRef = useRef<HTMLDivElement>(null)
  const [photoFailed, setPhotoFailed] = useState(false)
  const modularState = resolveModularAvatarState(profile.modularAvatar)
  const [renderState, setRenderState] = useState(() =>
    resolveRenderSizes(shellPxProp ?? PRESETS[size], PRESETS[size], framingMode),
  )

  useEffect(() => {
    setPhotoFailed(false)
  }, [profilePhotoUrl])

  useEffect(() => {
    if (shellPxProp != null) {
      setRenderState(resolveRenderSizes(shellPxProp, PRESETS[size], framingMode))
      return
    }

    const el = shellRef.current
    if (!el) return

    const update = () => {
      const measured = Math.round(Math.min(el.clientWidth, el.clientHeight))
      setRenderState(resolveRenderSizes(measured, thumbPx, framingMode))
    }

    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [thumbPx, framingMode, shellPxProp, size])

  const scale =
    framingMode === 'topbar' && renderState.renderSize > 0
      ? renderState.shellSize / renderState.renderSize
      : 1

  const shellClassName = cn(
    'relative shrink-0 overflow-hidden rounded-full border-2 border-tf-grey-pastel/50 bg-[color:color-mix(in_srgb,var(--tf-c30-surface)_70%,#1a2744)]',
    fillParent && 'h-full w-full min-h-0 min-w-0',
    className,
  )
  const shellStyle = fillParent
    ? undefined
    : { width: thumbPx, height: thumbPx, minWidth: thumbPx, minHeight: thumbPx }
  const resolvedAriaLabel =
    ariaLabel ??
    (profilePhotoUrl && !photoFailed
      ? 'Photo de profil'
      : crop === 'bust'
        ? 'Photo de profil — buste de mon avatar modulaire'
        : 'Photo de profil — tête de mon avatar modulaire')

  if (profilePhotoUrl && !photoFailed) {
    return (
      <div
        ref={shellRef}
        className={shellClassName}
        style={shellStyle}
        role="img"
        aria-label={resolvedAriaLabel}
      >
        <img
          src={profilePhotoUrl}
          alt=""
          className="h-full w-full object-cover object-top"
          decoding="async"
          loading={imagePriority ? 'eager' : 'lazy'}
          onError={() => setPhotoFailed(true)}
        />
      </div>
    )
  }

  return (
    <div
      ref={shellRef}
      className={shellClassName}
      style={shellStyle}
      role="img"
      aria-label={resolvedAriaLabel}
    >
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          style={{
            transform: `translateY(${headOffsetPx}px) scale(${scale * headScale})`,
            transformOrigin: 'center center',
          }}
        >
          <ModularAvatarHeadThumb
            state={modularState}
            size={renderState.renderSize}
            crop={crop}
            imagePriority={imagePriority}
          />
        </div>
      </div>
    </div>
  )
}
