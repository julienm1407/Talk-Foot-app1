import type { SupabaseClient } from '@supabase/supabase-js'

const LS_KEY = 'talkfoot.userBlocks.v1'

function readLocal(blockerId: string): string[] {
  try {
    const raw = localStorage.getItem(`${LS_KEY}:${blockerId}`)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeLocal(blockerId: string, ids: string[]) {
  try {
    localStorage.setItem(`${LS_KEY}:${blockerId}`, JSON.stringify([...new Set(ids)]))
  } catch {
    /* ignore */
  }
}

export async function fetchBlockedUserIds(sb: SupabaseClient | null, blockerId: string): Promise<string[]> {
  const local = readLocal(blockerId)
  if (!sb || !blockerId) return local
  const { data, error } = await sb.from('user_blocks').select('blocked_id').eq('blocker_id', blockerId)
  if (error || !data) return local
  const remote = (data as Array<{ blocked_id: string }>).map((r) => r.blocked_id)
  const merged = [...new Set([...local, ...remote])]
  writeLocal(blockerId, merged)
  return merged
}

export async function blockUser(
  sb: SupabaseClient | null,
  input: { blockerId: string; blockedId: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const blockerId = input.blockerId.trim()
  const blockedId = input.blockedId.trim()
  if (!blockerId || !blockedId) return { ok: false, error: 'Identifiants manquants.' }
  if (blockerId === blockedId) return { ok: false, error: 'Action impossible.' }

  const next = [...new Set([...readLocal(blockerId), blockedId])]
  writeLocal(blockerId, next)

  if (sb) {
    const { error } = await sb.from('user_blocks').upsert({ blocker_id: blockerId, blocked_id: blockedId })
    if (error) return { ok: false, error: error.message || 'Blocage impossible.' }
  }
  return { ok: true }
}

export async function unblockUser(
  sb: SupabaseClient | null,
  input: { blockerId: string; blockedId: string },
): Promise<boolean> {
  const blockerId = input.blockerId.trim()
  const blockedId = input.blockedId.trim()
  writeLocal(
    blockerId,
    readLocal(blockerId).filter((id) => id !== blockedId),
  )
  if (!sb) return true
  const { error } = await sb.from('user_blocks').delete().eq('blocker_id', blockerId).eq('blocked_id', blockedId)
  return !error
}

export function isUserBlockedLocally(blockerId: string | null | undefined, otherId: string): boolean {
  if (!blockerId) return false
  return readLocal(blockerId).includes(otherId)
}
