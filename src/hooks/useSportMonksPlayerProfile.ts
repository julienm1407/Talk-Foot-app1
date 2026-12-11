import { useEffect, useState } from 'react'
import {
  fetchSportMonksPlayer,
  fetchSportMonksPlayerLineups,
  fetchSportMonksPlayerTransfers,
} from '../api/sportMonks/sportMonksApi'
import { mergeLineupPayloadIntoPlayerPayload } from '../api/sportMonks/aggregatePlayerCareerFromLineups'
import {
  extractPlayerProfileFromSmPayload,
  type PlayerProfile,
} from '../api/sportMonks/extractPlayerProfileFromSm'
import { getSportMonksToken } from '../utils/apiTokens'

const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const cache = new Map<string, { profile: PlayerProfile; at: number }>()

function transferRowCount(v: unknown): number {
  if (Array.isArray(v)) return v.length
  if (v && typeof v === 'object' && Array.isArray((v as { data?: unknown }).data)) {
    return ((v as { data: unknown[] }).data).length
  }
  return 0
}

function mergeTransfersIntoPlayerPayload(playerJson: unknown, transfersJson: unknown): unknown {
  const root = playerJson && typeof playerJson === 'object' ? (playerJson as Record<string, unknown>) : null
  if (!root) return playerJson
  const player =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : Array.isArray(root.data)
        ? (root.data[0] as Record<string, unknown> | undefined)
        : root
  if (!player) return playerJson
  const tRoot = transfersJson && typeof transfersJson === 'object' ? (transfersJson as Record<string, unknown>) : null
  const incoming = tRoot?.data
  const incomingN = transferRowCount(incoming)
  if (incomingN === 0) return playerJson
  // Toujours prendre la liste la plus complète (include player souvent tronqué).
  if (incomingN <= transferRowCount(player.transfers)) return playerJson
  return { ...root, data: { ...player, transfers: incoming } }
}

export function useSportMonksPlayerProfile(
  playerId: number | null | undefined,
  excludeFixtureId?: number | null,
) {
  const [profile, setProfile] = useState<PlayerProfile | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (playerId == null || playerId <= 0) {
      setProfile(null)
      setLoading(false)
      setError(null)
      return
    }
    const token = getSportMonksToken()
    if (!token) {
      setProfile(null)
      setLoading(false)
      setError('Fiche joueur indisponible.')
      return
    }
    const key = `${playerId}:${excludeFixtureId ?? 0}`
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      setProfile(hit.profile)
      setLoading(false)
      setError(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const json = await fetchSportMonksPlayer(token, playerId)
        if (cancelled) return
        let merged: unknown = json
        try {
          const transfers = await fetchSportMonksPlayerTransfers(token, playerId)
          if (!cancelled) merged = mergeTransfersIntoPlayerPayload(merged, transfers)
        } catch {
          /* endpoint transferts optionnel */
        }
        try {
          const lineups = await fetchSportMonksPlayerLineups(token, playerId)
          if (!cancelled) merged = mergeLineupPayloadIntoPlayerPayload(merged, lineups)
        } catch {
          /* lineups optionnels — repli statistics saison */
        }
        if (cancelled) return
        const next = extractPlayerProfileFromSmPayload(merged, {
          excludeFixtureId: excludeFixtureId ?? undefined,
          matchLimit: 20,
        })
        if (!next) {
          setProfile(null)
          setError('Fiche joueur introuvable.')
          return
        }
        cache.set(key, { profile: next, at: Date.now() })
        setProfile(next)
      } catch (err) {
        if (cancelled) return
        if (import.meta.env.DEV) console.warn('[Talk Foot] player profile', err)
        setError('Impossible de charger la fiche joueur.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [playerId, excludeFixtureId])

  return { profile, loading, error }
}
