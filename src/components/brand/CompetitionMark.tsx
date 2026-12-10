import { useState } from 'react'
import { cn } from '../../utils/cn'
import { competitionThemes } from '../../data/competitionThemes'
import { resolveLeagueLogoUrl } from '../../data/leagueOfficialLogoUrls'
import uelSvg from '../../assets/logos/uel.svg'
import ueclSvg from '../../assets/logos/uecl.svg'
import uclSvg from '../../assets/logos/ucl.svg'

const UEFA_SVG_FALLBACK: Record<string, string> = {
  uel: uelSvg,
  uecl: ueclSvg,
  ucl: uclSvg,
}

export function CompetitionMark({
  competitionId,
  size = 22,
  className,
}: {
  competitionId: string
  size?: number
  className?: string
}) {
  const theme = competitionThemes[competitionId]
  const id = competitionId.trim().toLowerCase()
  const pngSrc = resolveLeagueLogoUrl(competitionId)
  const [useSvgFallback, setUseSvgFallback] = useState(false)
  const [broken, setBroken] = useState(false)
  const src = useSvgFallback ? UEFA_SVG_FALLBACK[id] ?? pngSrc : pngSrc
  const initials = (theme?.shortName ?? competitionId).replace(/[^A-Za-z0-9]/g, '').slice(0, 3) || 'TF'
  const pad = size >= 32 ? 4 : size >= 22 ? 3 : 2
  const radius = size >= 32 ? 10 : 8

  // Logos UEFA (souvent blancs / clairs) : fond sombre pour rester visibles sur l’accueil.
  const needsDarkPlate = /^(uel|uecl|ucl)$/i.test(id)

  if (!src || broken) {
    return (
      <span
        className={cn(
          'inline-grid shrink-0 place-items-center font-black',
          needsDarkPlate ? 'bg-[#0b1c30] text-white' : 'bg-white text-slate-800',
          className,
        )}
        style={{ width: size, height: size, borderRadius: radius, fontSize: Math.max(8, size * 0.32) }}
        aria-hidden
      >
        {initials}
      </span>
    )
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        needsDarkPlate ? 'bg-[#0b1c30] ring-1 ring-white/15' : 'bg-white',
        className,
      )}
      style={{ width: size, height: size, borderRadius: radius, padding: pad }}
    >
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        className="size-full object-contain"
        loading="lazy"
        decoding="async"
        onError={() => {
          if (!useSvgFallback && UEFA_SVG_FALLBACK[id]) {
            setUseSvgFallback(true)
            return
          }
          setBroken(true)
        }}
      />
    </span>
  )
}
