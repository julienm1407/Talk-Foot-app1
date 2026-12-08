import { useFanPreferences } from '../../contexts/FanPreferencesContext'
import type { TalkFootMultiplex } from '../../utils/talkFootMatchOfTheDay'
import { CalendarMatchRow } from '../match/CalendarMatchRow'

export function EuropeMultiplexScoreboard({
  multiplex,
}: {
  multiplex: TalkFootMultiplex
  light?: boolean
}) {
  const { favoriteClubIds } = useFanPreferences()
  return (
    <ul className="space-y-2">
      {multiplex.matches.map((m) => (
        <li key={m.id}>
          <CalendarMatchRow match={m} favoriteClubIds={favoriteClubIds} showCompMeta={false} />
        </li>
      ))}
    </ul>
  )
}
