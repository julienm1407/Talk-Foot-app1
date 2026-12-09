import { useEffect } from 'react'
import { useMatches } from '../contexts/MatchesContext'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { warmPlayerSearchIndex } from '../data/playerSearchIndex'

/** Remplit en arrière-plan l’index local des joueurs (recherche 🔍). */
export function usePlayerSearchIndexWarmup() {
  const { matches } = useMatches()
  const { favoriteClubIds } = useFanPreferences()

  useEffect(() => {
    const matchClubIds = Array.from(
      new Set(
        matches
          .filter((m) => m.status === 'live' || m.status === 'upcoming' || m.status === 'finished')
          .slice(0, 40)
          .flatMap((m) => [m.home.id, m.away.id]),
      ),
    )
    const t = window.setTimeout(() => {
      void warmPlayerSearchIndex({ favoriteClubIds, matchClubIds })
    }, 1200)
    return () => window.clearTimeout(t)
  }, [favoriteClubIds, matches])
}
