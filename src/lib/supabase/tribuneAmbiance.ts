import type { SupabaseClient } from '@supabase/supabase-js'
import {
  EMPTY_TRIBUNE_AMBIANCE,
  snapshotFromRow,
  type TribuneAmbianceState,
} from '../../utils/tribuneAmbiance'
import type { TribuneCamp, TribuneFxKind } from '../../utils/liveTribuneCamp'

function asRow(data: unknown): Record<string, unknown> | null {
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data) as unknown
    } catch {
      return null
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  return data as Record<string, unknown>
}

export function parseTribuneAmbiancePayload(data: unknown): TribuneAmbianceState {
  const row = asRow(data)
  if (!row) return EMPTY_TRIBUNE_AMBIANCE
  if (row.live_home_score != null || row.match_id != null) return snapshotFromRow(row)
  const nested = asRow(row.snapshot)
  if (nested) return snapshotFromRow(nested)
  return EMPTY_TRIBUNE_AMBIANCE
}

export async function fetchMatchTribuneAmbiance(
  sb: SupabaseClient,
  matchId: string,
): Promise<TribuneAmbianceState | null> {
  const { data, error } = await sb.rpc('get_match_tribune_ambiance', { p_match_id: matchId })
  if (error) return null
  return parseTribuneAmbiancePayload(data)
}

export async function recordMatchTribuneFx(
  sb: SupabaseClient,
  matchId: string,
  camp: TribuneCamp,
  kind: TribuneFxKind,
): Promise<{ ok: boolean; reason?: string; ambiance: TribuneAmbianceState | null }> {
  const { data, error } = await sb.rpc('record_match_tribune_fx', {
    p_match_id: matchId,
    p_camp: camp,
    p_kind: kind,
  })
  if (error) return { ok: false, reason: error.message, ambiance: null }
  const row = asRow(data)
  const ok = row?.ok === true
  const reason = typeof row?.reason === 'string' ? row.reason : undefined
  return { ok, reason, ambiance: parseTribuneAmbiancePayload(data) }
}
