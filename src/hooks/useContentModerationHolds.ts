import { useCallback, useEffect, useState } from 'react'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { fetchActiveContentHolds } from '../lib/supabase/userReports'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'

/** Contenu masqué en attente de modération (CSAM). */
export function useContentModerationHolds() {
  const [heldUserIds, setHeldUserIds] = useState<Set<string>>(() => new Set())
  const [heldMessageIds, setHeldMessageIds] = useState<Set<string>>(() => new Set())
  const [heldDebateIds, setHeldDebateIds] = useState<Set<string>>(() => new Set())

  const applyRows = useCallback((rows: Array<{ targetType: string; targetId: string }>) => {
    const users = new Set<string>()
    const messages = new Set<string>()
    const debates = new Set<string>()
    for (const r of rows) {
      if (r.targetType === 'user') users.add(r.targetId)
      else if (r.targetType === 'message' || r.targetType === 'comment') messages.add(r.targetId)
      else if (r.targetType === 'debate') debates.add(r.targetId)
    }
    setHeldUserIds(users)
    setHeldMessageIds(messages)
    setHeldDebateIds(debates)
  }, [])

  const refresh = useCallback(() => {
    if (!isSupabaseConfigured()) return
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    void fetchActiveContentHolds(sb).then(applyRows)
  }, [applyRows])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const onHeld = (ev: Event) => {
      const detail = (ev as CustomEvent<{ targetType?: string; targetId?: string | null; reportedUserId?: string | null }>)
        .detail
      if (!detail) return
      if (detail.reportedUserId) {
        setHeldUserIds((prev) => new Set([...prev, detail.reportedUserId!]))
      }
      if (detail.targetId) {
        if (detail.targetType === 'message' || detail.targetType === 'comment') {
          setHeldMessageIds((prev) => new Set([...prev, detail.targetId!]))
        } else if (detail.targetType === 'debate') {
          setHeldDebateIds((prev) => new Set([...prev, detail.targetId!]))
        } else if (detail.targetType === 'user') {
          setHeldUserIds((prev) => new Set([...prev, detail.targetId!]))
        }
      }
    }
    window.addEventListener('tf-content-held', onHeld)
    return () => window.removeEventListener('tf-content-held', onHeld)
  }, [])

  return {
    refresh,
    isUserHeld: (id: string | null | undefined) => Boolean(id && heldUserIds.has(id)),
    isMessageHeld: (id: string | null | undefined) => Boolean(id && heldMessageIds.has(id)),
    isDebateHeld: (id: string | null | undefined) => Boolean(id && heldDebateIds.has(id)),
  }
}
