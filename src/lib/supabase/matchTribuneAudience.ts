import type { SupabaseClient } from '@supabase/supabase-js'

export type MatchTribuneAudienceRow = {
  matchId: string
  uniqueWriters: number
  messageCount: number
}

type MsgLite = {
  match_id: string
  user_id: string | null
  display_name: string | null
  body: string | null
}

/**
 * Audience tribune : personnes uniques (user_id) ayant écrit ≥ 1 message
 * (hors posts officiels « Talk Foot » / bots sans user).
 */
export function aggregateMatchTribuneAudience(rows: MsgLite[]): MatchTribuneAudienceRow[] {
  const byMatch = new Map<string, { users: Set<string>; messages: number }>()
  for (const row of rows) {
    const matchId = String(row.match_id ?? '').trim()
    if (!matchId) continue
    const uid = typeof row.user_id === 'string' ? row.user_id.trim() : ''
    const name = String(row.display_name ?? '').trim().toLowerCase()
    // Posts officiels RPC (souvent sans user_id ou libellé Talk Foot)
    if (!uid) continue
    if (name === 'talk foot' || name === 'talkfoot') continue
    const cur = byMatch.get(matchId) ?? { users: new Set<string>(), messages: 0 }
    cur.users.add(uid)
    cur.messages += 1
    byMatch.set(matchId, cur)
  }
  return [...byMatch.entries()]
    .map(([matchId, v]) => ({
      matchId,
      uniqueWriters: v.users.size,
      messageCount: v.messages,
    }))
    .sort((a, b) => b.uniqueWriters - a.uniqueWriters || b.messageCount - a.messageCount)
}

export async function fetchMatchTribuneAudience(
  sb: SupabaseClient,
  opts?: { matchId?: string; limitMatches?: number },
): Promise<MatchTribuneAudienceRow[]> {
  const matchId = opts?.matchId?.trim()
  let q = sb.from('live_match_messages').select('match_id, user_id, display_name, body')
  if (matchId) q = q.eq('match_id', matchId)
  // Cap volume : récents d’abord ; agrégation côté client.
  const { data, error } = await q.order('created_at', { ascending: false }).limit(matchId ? 5000 : 8000)
  if (error) throw new Error(error.message)
  const aggregated = aggregateMatchTribuneAudience((data ?? []) as MsgLite[])
  const cap = opts?.limitMatches ?? 40
  if (matchId) return aggregated.filter((r) => r.matchId === matchId)
  return aggregated.slice(0, cap)
}
