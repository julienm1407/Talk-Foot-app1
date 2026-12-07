import { Link } from 'react-router-dom'
import type { Debate } from '../../data/debates'
import { cn } from '../../utils/cn'
import { DebateQuickVote } from '../debate/DebateQuickVote'

export function HomeDebateCarousel({ debates }: { debates: Debate[] }) {
  const row = debates.filter(Boolean).slice(0, 2)
  if (!row.length) return null
  return (
    <div className="min-w-0">
      <p className="mb-1.5 px-0.5 text-[11px] font-black uppercase tracking-wider text-tf-app-muted">
        Autres débats
      </p>
      <div
        className="-mx-0.5 flex gap-2 overflow-x-auto px-0.5 pb-1 snap-x snap-mandatory [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden"
        role="list"
        aria-label="Autres débats"
      >
        {row.map((d) => {
          const to = d.matchId
            ? `/channel/${d.matchId}`
            : d.id.startsWith('d-motd-')
              ? `/channel/${d.id.slice('d-motd-'.length)}`
              : d.id.startsWith('d-bank-') || d.id.startsWith('d-admin-')
                ? '/debates'
                : `/debate/${d.id}`
          const choices = (d.choices ?? []).map((c) => c.trim()).filter(Boolean)
          return (
            <article
              key={d.id}
              role="listitem"
              className="w-[72%] min-w-[72%] max-w-[72%] shrink-0 snap-start rounded-2xl border border-white/12 bg-[#071422]/90 p-3 sm:w-[44%] sm:min-w-[44%] sm:max-w-[44%]"
            >
              <p className="text-[10px] font-black uppercase tracking-wide text-sky-200/70">Opinion</p>
              <h3 className="mt-1 line-clamp-3 text-sm font-black leading-snug text-white">{d.title}</h3>
              {d.excerpt ? (
                <p className="mt-1 line-clamp-2 text-[11px] font-semibold text-white/65">{d.excerpt}</p>
              ) : null}
              {choices.length >= 2 ? (
                <div className="mt-2">
                  <DebateQuickVote debateId={d.id} choices={choices} compact />
                </div>
              ) : null}
              <Link
                to={to}
                className={cn(
                  'mt-2 inline-flex text-[11px] font-black text-sky-300 hover:underline',
                )}
              >
                Commenter
              </Link>
            </article>
          )
        })}
      </div>
    </div>
  )
}
