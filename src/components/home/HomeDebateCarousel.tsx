import { Link } from 'react-router-dom'
import type { Debate } from '../../data/debates'
import { debatePageHref } from '../../utils/debateAccess'
import { DebateQuickVote, debateVoteCount } from '../debate/DebateQuickVote'
import { useAppearance } from '../../contexts/AppearanceContext'
import { cn } from '../../utils/cn'

export function HomeDebateCarousel({ debates }: { debates: Debate[] }) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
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
          const choices = (d.choices ?? []).map((c) => c.trim()).filter(Boolean)
          const n = Math.max(d.messagesCount, debateVoteCount(d.id))
          return (
            <article
              key={d.id}
              role="listitem"
              className={cn(
                'w-[72%] min-w-[72%] max-w-[72%] shrink-0 snap-start rounded-2xl border p-3 sm:w-[44%] sm:min-w-[44%] sm:max-w-[44%]',
                L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-[#071422]/90',
              )}
            >
              <p className={cn('text-[10px] font-black uppercase tracking-wide', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>Opinion</p>
              <h3 className={cn('mt-1 line-clamp-3 text-sm font-black leading-snug', L ? 'text-[#0a223a]' : 'text-white')}>{d.title}</h3>
              {d.excerpt ? (
                <p className={cn('mt-1 line-clamp-2 text-[11px] font-semibold', L ? 'text-[#3d5670]' : 'text-white/65')}>{d.excerpt}</p>
              ) : null}
              {choices.length >= 2 ? (
                <div className="mt-2">
                  <DebateQuickVote debateId={d.id} choices={choices} compact tone={L ? 'light' : 'dark'} />
                </div>
              ) : null}
              <Link
                to={debatePageHref(d.id)}
                className={cn('mt-2 inline-flex text-[11px] font-black hover:underline', L ? 'text-sky-800' : 'text-sky-300')}
              >
                {n > 0 ? `Voir le débat · ${n} avis` : 'Voir le débat'}
              </Link>
            </article>
          )
        })}
      </div>
    </div>
  )
}
