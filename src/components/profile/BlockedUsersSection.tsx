import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useAppearance } from '../../contexts/AppearanceContext'
import { useTalkFootChatActorId } from '../../hooks/useTalkFootChatActorId'
import { getSupabaseBrowserClient } from '../../lib/supabase/client'
import { isSupabaseConfigured } from '../../lib/supabase/isEnabled'
import { fetchTalkfootPublicProfiles } from '../../lib/supabase/profileAppState'
import { fetchBlockedUserIds, unblockUser } from '../../lib/supabase/userBlocks'
import { cn } from '../../utils/cn'
import { Button } from '../ui/Button'

/**
 * Liste unique des comptes bloqués. Le filtrage des contenus est fait en base (RLS).
 */
export function BlockedUsersSection() {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const { user } = useAuth()
  const actorId = useTalkFootChatActorId()
  const blockerId = actorId || user?.id || null
  const [rows, setRows] = useState<Array<{ id: string; name: string }>>([])
  const [busyId, setBusyId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!blockerId) {
      setRows([])
      return
    }
    const sb = isSupabaseConfigured() ? getSupabaseBrowserClient() : null
    const ids = await fetchBlockedUserIds(sb, blockerId)
    if (!sb || ids.length === 0) {
      setRows(ids.map((id) => ({ id, name: 'Utilisateur bloqué' })))
      return
    }
    try {
      const profiles = await fetchTalkfootPublicProfiles(sb, ids)
      const byId = new Map(profiles.map((p) => [p.actorKey, p.displayName || p.profileId]))
      const byProfile = new Map(profiles.map((p) => [p.profileId, p.displayName || p.actorKey]))
      setRows(
        ids.map((id) => ({
          id,
          name: byId.get(id) || byProfile.get(id) || 'Utilisateur bloqué',
        })),
      )
    } catch {
      setRows(ids.map((id) => ({ id, name: 'Utilisateur bloqué' })))
    }
  }, [blockerId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const onChange = () => void refresh()
    window.addEventListener('tf-user-blocked', onChange)
    return () => window.removeEventListener('tf-user-blocked', onChange)
  }, [refresh])

  if (!blockerId) return null

  const unblock = async (id: string) => {
    if (!blockerId) return
    setBusyId(id)
    const sb = isSupabaseConfigured() ? getSupabaseBrowserClient() : null
    await unblockUser(sb, { blockerId, blockedId: id })
    setBusyId(null)
    window.dispatchEvent(new CustomEvent('tf-user-blocked', { detail: { blockedId: id, unblocked: true } }))
    await refresh()
  }

  return (
    <section
      className={cn(
        'rounded-2xl border px-4 py-3',
        L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-white/5',
      )}
    >
      <h3 className={cn('text-sm font-black', L ? 'text-tf-app-fg' : 'text-white')}>Utilisateurs bloqués</h3>
      <p className={cn('mt-1 text-xs font-medium', L ? 'text-tf-app-muted' : 'text-white/70')}>
        Tu ne vois plus leurs messages, commentaires ni messages privés. Ils ne peuvent plus t’écrire.
      </p>
      {rows.length === 0 ? (
        <p className={cn('mt-3 text-xs font-semibold', L ? 'text-tf-app-muted' : 'text-white/60')}>
          Aucun utilisateur bloqué.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3">
              <span className={cn('truncate text-sm font-bold', L ? 'text-tf-dark' : 'text-white')}>{row.name}</span>
              <Button
                type="button"
                variant="soft"
                className="shrink-0 text-xs"
                disabled={busyId === row.id}
                onClick={() => void unblock(row.id)}
              >
                {busyId === row.id ? '…' : 'Débloquer'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
