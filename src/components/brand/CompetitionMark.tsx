import { useState } from 'react'
import { cn } from '../../utils/cn'
import { competitionThemes } from '../../data/competitionThemes'
import { resolveLeagueLogoUrl } from '../../data/leagueOfficialLogoUrls'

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
  const src = resolveLeagueLogoUrl(competitionId)
  const [broken, setBroken] = useState(false)
  const initials = (theme?.shortName ?? competitionId).replace(/[^A-Za-z0-9]/g, '').slice(0, 3) || 'TF'
  const pad = size >= 32 ? 4 : size >= 22 ? 3 : 2
  const radius = size >= 32 ? 10 : 8

  if (!src || broken) {
    return (
      <span
        className={cn(
          'inline-grid shrink-0 place-items-center bg-white font-black text-slate-800',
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
      className={cn('inline-flex shrink-0 items-center justify-center bg-white', className)}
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
        onError={() => setBroken(true)}
      />
    </span>
  )
}
