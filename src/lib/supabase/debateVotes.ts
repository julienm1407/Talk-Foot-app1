import type { SupabaseClient } from '@supabase/supabase-js'
import type { DebateVoteRecord } from '../../utils/debateVotes'

function parseCounts(raw: unknown, choiceCount: number): number[] {
  const n = Math.max(2, Math.min(3, choiceCount))
  const base = Array.from({ length: n }, () => 0)
  if (!Array.isArray(raw)) return base
  for (let i = 0; i < n; i += 1) {
    const v = raw[i]
    base[i] = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0
  }
  return base
}

export async function fetchDebateVoteStats(
  sb: SupabaseClient,
  debateId: string,
  choiceCount: number,
): Promise<DebateVoteRecord | null> {
  const { data, error } = await sb.rpc('get_debate_vote_stats', { p_debate_id: debateId })
  if (error || !data || typeof data !== 'object') return null
  const row = data as { picked?: number | null; counts?: unknown }
  const counts = parseCounts(row.counts, choiceCount)
  const picked =
    typeof row.picked === 'number' && row.picked >= 0 && row.picked < counts.length ? row.picked : -1
  return { picked, counts }
}

export async function castDebateVoteCloud(
  sb: SupabaseClient,
  debateId: string,
  choiceIndex: number,
  choiceCount: number,
): Promise<DebateVoteRecord | null> {
  const { data, error } = await sb.rpc('cast_debate_vote', {
    p_debate_id: debateId,
    p_option_index: choiceIndex,
  })
  if (error || !data || typeof data !== 'object') {
    if (import.meta.env.DEV || error) {
      console.warn('[Talk Foot] cast_debate_vote', debateId, error?.message ?? 'empty')
    }
    return null
  }
  const row = data as { picked?: number; counts?: unknown }
  const counts = parseCounts(row.counts, choiceCount)
  const picked =
    typeof row.picked === 'number' && row.picked >= 0 && row.picked < counts.length
      ? row.picked
      : Math.max(0, Math.min(counts.length - 1, choiceIndex))
  return { picked, counts }
}
