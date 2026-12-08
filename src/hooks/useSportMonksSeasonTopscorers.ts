import { useEffect, useState } from 'react'
import {
  extractSeasonAssistsFromSmPayload,
  extractSeasonTopscorersFromSmPayload,
  mergeTopscorerStats,
  type SeasonTopscorerRow,
} from '../api/sportMonks/extractSeasonTopscorersFromSm'
import {
  fetchSportMonksLeagueById,
  fetchSportMonksSeasonAssists,
  fetchSportMonksSeasonTopscorers,
} from '../api/sportMonks/sportMonksApi'
import { pickStandingSeasonFromSmLeaguePayload } from '../api/sportMonks/pickStandingSeasonIdFromSmLeague'
import { apiNameToOurId, SM_LEAGUE_ID_BY_TALKFOOT_COMP } from '../api/footballApi'
import type { RankingsLeagueId } from '../data/leagueStandings'
import { SPORTMONKS_STANDING_SEASON_ID_BY_LEAGUE } from '../data/sportMonksStandingSeasons'
import { teams } from '../data/teams'
import { getSportMonksToken } from '../utils/apiTokens'

const cache = new Map<string, SeasonTopscorerRow[]>()

function belongsToLeague(leagueId: RankingsLeagueId, teamName: string): boolean {
  const catalog = teams[leagueId as keyof typeof teams]
  if (!catalog?.length) return true
  const id = apiNameToOurId(teamName)
  return catalog.some((t) => t.id === id)
}

export function useSportMonksSeasonTopscorers(
  leagueId: RankingsLeagueId | null,
  enabled = true,
) {
  const [rows, setRows] = useState<SeasonTopscorerRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || !leagueId) {
      setRows([])
      setLoading(false)
      setError(null)
      return
    }
    const token = getSportMonksToken()
    if (!token) {
      setRows([])
      setLoading(false)
      setError(null)
      return
    }
    const cacheKey = `${leagueId}:season-current`
    const hit = cache.get(cacheKey)
    if (hit) {
      setRows(hit)
      setLoading(false)
      setError(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    setRows([])

    void (async () => {
      try {
        const smLid = SM_LEAGUE_ID_BY_TALKFOOT_COMP[leagueId]
        let seasonId = SPORTMONKS_STANDING_SEASON_ID_BY_LEAGUE[leagueId] ?? null
        if (smLid) {
          try {
            const leagueJson = await fetchSportMonksLeagueById(token, smLid)
            if (cancelled) return
            const pick = pickStandingSeasonFromSmLeaguePayload(leagueJson)
            if (pick?.seasonId) seasonId = pick.seasonId
          } catch {
            /* repli saison statique */
          }
        }
        if (seasonId == null) {
          if (!cancelled) {
            setRows([])
            setError('Saison indisponible pour les buteurs.')
          }
          return
        }
        const [goalsJson, assistsJson] = await Promise.all([
          fetchSportMonksSeasonTopscorers(token, seasonId),
          fetchSportMonksSeasonAssists(token, seasonId).catch(() => null),
        ])
        if (cancelled) return
        const goals = extractSeasonTopscorersFromSmPayload(goalsJson, smLid)
        const assists = assistsJson ? extractSeasonAssistsFromSmPayload(assistsJson, smLid) : []
        const merged = mergeTopscorerStats(goals, assists)
          .filter((r) => belongsToLeague(leagueId, r.team))
          .map((r) => ({ ...r, teamId: apiNameToOurId(r.team) }))
        const next = merged.map((r, i) => ({ ...r, rank: i + 1 }))
        cache.set(cacheKey, next)
        setRows(next)
        setError(next.length ? null : 'Aucun buteur pour cette saison.')
      } catch (e) {
        if (!cancelled) {
          setRows([])
          setError(e instanceof Error ? e.message : 'Impossible de charger les buteurs.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [leagueId, enabled])

  return { topscorers: rows, topscorersLoading: loading, topscorersError: error }
}
