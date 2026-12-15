import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useTalkFootChatActorId } from './useTalkFootChatActorId'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { fetchBlockedUserIds } from '../lib/supabase/userBlocks'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'

/** IDs bloqués par l’utilisateur courant (local + cloud). */
export function useBlockedUserIds(): {
  blockedIds: Set<string>
  refresh: () => void
  isBlocked: (userId: string | null | undefined) => boolean
} {
  const { user } = useAuth()
  const actorId = useTalkFootChatActorId()
  const blockerId = actorId || user?.id || null
  const [blockedIds, setBlockedIds] = useState<Set<string>>(() => new Set())

  const refresh = useCallback(() => {
    if (!blockerId) {
      setBlockedIds(new Set())
      return
    }
    const sb = isSupabaseConfigured() ? getSupabaseBrowserClient() : null
    void fetchBlockedUserIds(sb, blockerId).then((ids) => setBlockedIds(new Set(ids)))
  }, [blockerId])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const onBlocked = () => refresh()
    window.addEventListener('tf-user-blocked', onBlocked)
    return () => window.removeEventListener('tf-user-blocked', onBlocked)
  }, [refresh])

  return {
    blockedIds,
    refresh,
    isBlocked: (userId) => Boolean(userId && blockedIds.has(userId)),
  }
}
