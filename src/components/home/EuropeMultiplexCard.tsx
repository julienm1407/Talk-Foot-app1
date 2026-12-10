import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'
import { useAppearance } from '../../contexts/AppearanceContext'
import { useFanPreferences } from '../../contexts/FanPreferencesContext'
import { useLiveMatchSalonStats } from '../../hooks/useLiveMatchSalonStats'
import type { TalkFootMultiplex } from '../../utils/talkFootMatchOfTheDay'
import { teams } from '../../data/teams'
import { CalendarMatchRow } from '../match/CalendarMatchRow'
import type { Match } from '../../types/match'

const LIGUE1_IDS = new Set((teams['ligue-1'] ?? []).map((t) => t.id))

function hasFrenchClub(m: Match): boolean {
  return LIGUE1_IDS.has(m.home.id) || LIGUE1_IDS.has(m.away.id)
}

function multiplexMatchScore(m: Match, favoriteClubIds: string[]): number {
  let s = 0
  if (favoriteClubIds.some((id) => m.home.id === id || m.away.id === id)) s += 100
  if (hasFrenchClub(m)) s += 40
  if (m.status === 'live') s += 20
  return s
}

export function EuropeMultiplexCard({ multiplex }: { multiplex: TalkFootMultiplex | null }) {
  const { appearance } = useAppearance()
  const { favoriteClubIds } = useFanPreferences()
  const stats = useLiveMatchSalonStats(multiplex?.id)
  const [showAll, setShowAll] = useState(false)
  const L = appearance === 'light'

  const ranked = useMemo(() => {
    if (!multiplex) return []
    return [...multiplex.matches].sort(
      (a, b) => multiplexMatchScore(b, favoriteClubIds) - multiplexMatchScore(a, favoriteClubIds),
    )
  }, [multiplex, favoriteClubIds])

  if (!multiplex) return null

  const total = ranked.length
  const visible = showAll ? ranked : ranked.slice(0, 5)
  const n = stats?.participantsCount ?? 0
  const ctaLabel =
    n < 5
      ? 'Entrer dans la tribune de la soirée'
      : `Entrer dans la tribune de la soirée (${n} supporters)`

  return (
    <section
      className={cn(
        'overflow-hidden rounded-2xl border p-3',
        L ? 'border-tf-dark/10 bg-white/90' : 'border-white/12 bg-white/[0.04]',
      )}
    >
      <h3 className="font-display text-base font-black leading-snug text-tf-app-fg">⚡ {multiplex.title}</h3>
      <p className={cn('mt-1 text-[12px] font-semibold leading-snug', L ? 'text-tf-dark/65' : 'text-sky-200/80')}>
        Tous les matchs en même temps, une seule tribune pour tout suivre.
      </p>
      <Link
        to={`/channel/${multiplex.id}`}
        className={cn(
          TF_FOCUS_VISIBLE,
          'mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl bg-tf-cta px-3 text-center text-[13px] font-black text-white',
        )}
      >
        {ctaLabel}
      </Link>
      <ul className="mt-3 space-y-2">
        {visible.map((m) => (
          <li key={m.id}>
            <CalendarMatchRow match={m} favoriteClubIds={favoriteClubIds} showCompMeta={false} />
          </li>
        ))}
      </ul>
      {!showAll && total > 5 ? (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className={cn(
            TF_FOCUS_VISIBLE,
            'mt-2 w-full rounded-xl border px-3 py-2 text-[12px] font-black',
            L ? 'border-tf-dark/15 text-tf-dark' : 'border-white/15 text-sky-100',
          )}
        >
          Voir les {total} matchs
        </button>
      ) : null}
    </section>
  )
}
