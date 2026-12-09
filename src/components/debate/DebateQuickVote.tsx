import { useCallback, useEffect, useMemo, useState } from 'react'
import { cn } from '../../utils/cn'
import {
  castDebateVote as castDebateVoteLocal,
  readDebateVote,
  votePercents,
  type DebateVoteRecord,
} from '../../utils/debateVotes'
import { markGuestFirstAction } from '../../utils/guestFirstAction'
import { getSupabaseBrowserClient } from '../../lib/supabase/client'
import { isSupabaseConfigured } from '../../lib/supabase/isEnabled'
import { castDebateVoteCloud, fetchDebateVoteStats } from '../../lib/supabase/debateVotes'
import { ensureTalkFootSupabaseSession } from '../../lib/supabase/talkfootSession'
import { useAuth } from '../../contexts/AuthContext'

export function DebateQuickVote({
  debateId,
  choices,
  compact = false,
}: {
  debateId: string
  choices: string[]
  compact?: boolean
}) {
  const opts = choices.map((c) => c.trim()).filter(Boolean).slice(0, 3)
  const { user, isReady } = useAuth()
  const [rec, setRec] = useState<DebateVoteRecord | null>(() => readDebateVote(debateId))
  const [busy, setBusy] = useState(false)
  const [cloudError, setCloudError] = useState<string | null>(null)
  const voters = rec ? rec.counts.reduce((s, n) => s + Math.max(0, n), 0) : 0
  const hasPick = Boolean(rec && rec.picked >= 0)
  const pcts = useMemo(
    () => (rec && (hasPick || voters > 0) ? votePercents(rec.counts) : null),
    [rec, hasPick, voters],
  )

  const refreshCloud = useCallback(async () => {
    if (!isSupabaseConfigured() || opts.length < 2) return
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    const next = await fetchDebateVoteStats(sb, debateId, opts.length)
    if (next) {
      setRec(next)
      setCloudError(null)
    }
  }, [debateId, opts.length])

  useEffect(() => {
    if (!isReady) return
    void refreshCloud()
  }, [isReady, refreshCloud])

  useEffect(() => {
    if (!isSupabaseConfigured()) return
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    const ch = sb
      .channel(`debate_votes:${debateId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'debate_votes', filter: `debate_id=eq.${debateId}` },
        () => {
          void refreshCloud()
        },
      )
      .subscribe()
    return () => {
      void sb.removeChannel(ch)
    }
  }, [debateId, refreshCloud])

  if (opts.length < 2) return null

  const showResults = pcts != null

  const onVote = async (i: number) => {
    markGuestFirstAction()
    if (busy) return
    setBusy(true)
    setCloudError(null)
    try {
      const loggedIn = Boolean(user && !user.isAnonymous)
      if (isSupabaseConfigured() && loggedIn) {
        const sb = getSupabaseBrowserClient()
        if (sb) {
          await ensureTalkFootSupabaseSession(sb)
          const next = await castDebateVoteCloud(sb, debateId, i, opts.length)
          if (next) {
            setRec(next)
            return
          }
          setCloudError('Vote non synchronisé — réessaie.')
          // Optimistic local seulement en secours (ne remplace pas le cloud).
          setRec(castDebateVoteLocal(debateId, i, opts.length))
          return
        }
      }
      // Invité / non connecté : local uniquement.
      setRec(castDebateVoteLocal(debateId, i, opts.length))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-1.5">
      {showResults ? (
        <div className="space-y-1.5">
          {opts.map((label, i) => (
            <button
              key={`${debateId}-bar-${i}`}
              type="button"
              disabled={busy || !user || user.isAnonymous}
              onClick={() => void onVote(i)}
              className="block w-full text-left disabled:opacity-80"
              title={user && !user.isAnonymous ? 'Changer de vote' : 'Connecte-toi pour voter'}
            >
              <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px] font-black text-white">
                <span className="min-w-0">{label}</span>
                <span className="shrink-0 tabular-nums">{pcts![i]} %</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/15">
                <div
                  className={cn('h-full rounded-full bg-sky-300', rec?.picked === i && 'bg-white')}
                  style={{ width: `${pcts![i]}%` }}
                />
              </div>
            </button>
          ))}
          {voters > 0 ? (
            <p className="text-[10px] font-bold text-white/70">{voters} votant{voters > 1 ? 's' : ''}</p>
          ) : null}
          {cloudError ? <p className="text-[10px] font-bold text-amber-200">{cloudError}</p> : null}
        </div>
      ) : (
        <div className={cn('grid gap-1.5', opts.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
          {opts.map((label, i) => (
            <button
              key={`${debateId}-${i}`}
              type="button"
              disabled={busy}
              onClick={() => void onVote(i)}
              className={cn(
                'rounded-xl border border-white/20 bg-black/25 px-1.5 py-1.5 text-center font-black text-white/90 hover:bg-white/10 disabled:opacity-60',
                compact ? 'text-[10px] leading-tight' : 'text-[11px] sm:text-xs',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function debateVoteCount(debateId: string): number {
  const rec = readDebateVote(debateId)
  if (!rec) return 0
  return rec.counts.reduce((s, n) => s + Math.max(0, n), 0)
}
