import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'
import { useAppearance } from '../../contexts/AppearanceContext'
import { useFanPreferences } from '../../contexts/FanPreferencesContext'
import { useLiveMatchSalonStats } from '../../hooks/useLiveMatchSalonStats'
import type { TalkFootMultiplex } from '../../utils/talkFootMatchOfTheDay'
import { formatSocialCount } from '../../utils/socialCountDisplay'
import { CalendarMatchRow } from '../match/CalendarMatchRow'

export function EuropeMultiplexCard({ multiplex }: { multiplex: TalkFootMultiplex | null }) {
  const { appearance } = useAppearance()
  const { favoriteClubIds } = useFanPreferences()
  const stats = useLiveMatchSalonStats(multiplex?.id)
  if (!multiplex) return null
  const L = appearance === 'light'
  const n = stats?.participantsCount ?? 0
  const nLabel = formatSocialCount(n) || String(n)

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
        Entrer dans la tribune de la soirée ({nLabel} supporters)
      </Link>
      <ul className="mt-3 space-y-2">
        {multiplex.matches.map((m) => (
          <li key={m.id}>
            <CalendarMatchRow match={m} favoriteClubIds={favoriteClubIds} showCompMeta={false} />
          </li>
        ))}
      </ul>
    </section>
  )
}
