import { Link } from 'react-router-dom'
import type { Match } from '../../types/match'
import { cn } from '../../utils/cn'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'
import { HomeMatchPosterCard } from './HomeMatchPosterCard'

const ROW_MAX = 5

export function CeSoirAussiStrip({
  matches,
  title = '🔥 Les chocs',
}: {
  matches: Match[]
  title?: string
}) {
  const row = matches.slice(0, ROW_MAX)
  if (!row.length) return null
  return (
    <div className="min-w-0 pt-1">
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <h3 className="text-[13px] font-black tracking-wide text-tf-app-fg">{title}</h3>
        <Link
          to="/match"
          className={cn(TF_FOCUS_VISIBLE, 'shrink-0 text-[12px] font-bold text-sky-400 hover:underline')}
        >
          Tout voir →
        </Link>
      </div>
      <div
        className="flex gap-2.5 overflow-x-auto pb-1 snap-x snap-mandatory [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden"
        role="list"
        aria-label={title}
      >
        {row.map((m) => (
          <div key={m.id} role="listitem" className="shrink-0 snap-start">
            <HomeMatchPosterCard match={m} />
          </div>
        ))}
      </div>
    </div>
  )
}
