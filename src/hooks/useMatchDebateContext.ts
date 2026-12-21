import { useEffect, useMemo } from 'react'
import { isRankingsLeagueId } from '../data/leagueStandings'
import type { Match } from '../types/match'
import {
  buildMatchDebateContext,
  rememberMatchDebateContext,
  type MatchDebateContext,
} from '../utils/matchDebateContext'
import { useMatchHeadToHead } from './useMatchHeadToHead'
import { useSportMonksFixtureLineups } from './useSportMonksFixtureLineups'
import { useSportMonksLeagueStandings } from './useSportMonksLeagueStandings'

export function useMatchDebateContext(match: Match | null | undefined): {
  context: MatchDebateContext | null
  loading: boolean
} {
  const fixtureId = match?.sportMonksFixtureId
  const status = match?.status ?? 'upcoming'
  const { lineupFixture, recentForm, lineupsLoading } = useSportMonksFixtureLineups(fixtureId, status)
  const h2hEnabled = Boolean(match?.home.sportMonksTeamId && match?.away.sportMonksTeamId)
  const { homeRecent, awayRecent, h2h, loading: h2hLoading } = useMatchHeadToHead(match ?? null, h2hEnabled)
  const standingsLeagueId =
    match && isRankingsLeagueId(match.competition.id) ? match.competition.id : null
  const { standingsRows: standingRows, standingsLoading } = useSportMonksLeagueStandings(
    standingsLeagueId,
    Boolean(standingsLeagueId),
  )

  const loading = Boolean(match) && (lineupsLoading || (h2hEnabled && h2hLoading) || (Boolean(standingsLeagueId) && standingsLoading))

  const context = useMemo(() => {
    if (!match || loading) return null
    return buildMatchDebateContext({
      match,
      fixture: lineupFixture,
      recentHome: homeRecent,
      recentAway: awayRecent,
      standings: standingRows,
      h2h,
      formHome: recentForm?.home,
      formAway: recentForm?.away,
    })
  }, [match, loading, lineupFixture, homeRecent, awayRecent, standingRows, h2h, recentForm])

  useEffect(() => {
    if (match && context) rememberMatchDebateContext(match.id, context)
  }, [match, context])

  return { context, loading }
}
