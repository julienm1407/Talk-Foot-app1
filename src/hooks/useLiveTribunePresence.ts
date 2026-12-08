import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { ensureSupabaseChatSession } from '../lib/supabase/ensureSession'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import { postgresChangesEqFilter } from '../lib/supabase/realtimeEqFilter'
import { syncRealtimeAuth } from '../lib/supabase/syncRealtimeAuth'
import { fetchMatchTribuneAmbiance, recordMatchTribuneFx } from '../lib/supabase/tribuneAmbiance'
import {
  EMPTY_TRIBUNE_AMBIANCE,
  snapshotFromRow,
  type TribuneAmbianceState,
} from '../utils/tribuneAmbiance'
import type { TribuneCamp, TribuneFxKind } from '../utils/liveTribuneCamp'

export type TribuneFxBurst = {
  id: string
  kind: TribuneFxKind
  camp: TribuneCamp
  at: number
}

type CampCounts = { home: number; away: number; neutral: number }

const FX_EVENT = 'tribune_fx'
const REFRESH_MS = 15_000
const SNAP_KEY = 'tf-tribune-ambiance-v1'

function readCachedAmbiance(matchId: string): TribuneAmbianceState | null {
  try {
    const raw = sessionStorage.getItem(`${SNAP_KEY}:${matchId}`)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as TribuneAmbianceState
  } catch {
    return null
  }
}

function writeCachedAmbiance(matchId: string, snap: TribuneAmbianceState): void {
  try {
    sessionStorage.setItem(`${SNAP_KEY}:${matchId}`, JSON.stringify(snap))
  } catch {
    /* private mode */
  }
}

function channelName(matchId: string) {
  return `live_tribune:${matchId}`
}

function emptyCounts(): CampCounts {
  return { home: 0, away: 0, neutral: 0 }
}

function countsFromPresence(state: Record<string, Array<{ camp?: string }>>): CampCounts {
  const next = emptyCounts()
  for (const metas of Object.values(state)) {
    for (const meta of metas) {
      const c = meta.camp
      if (c === 'home' || c === 'away' || c === 'neutral') next[c] += 1
    }
  }
  return next
}

export function useLiveTribunePresence(opts: {
  matchId: string | undefined
  camp: TribuneCamp | null
  displayName: string
  enabled: boolean
}) {
  const { matchId, camp, displayName, enabled } = opts
  const [counts, setCounts] = useState<CampCounts>(emptyCounts())
  const [burst, setBurst] = useState<TribuneFxBurst | null>(null)
  const [ambiance, setAmbiance] = useState<TribuneAmbianceState>(EMPTY_TRIBUNE_AMBIANCE)
  const [butCries, setButCries] = useState({ home: 0, away: 0 })
  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowserClient>>['channel']> | null>(
    null,
  )
  const readyRef = useRef(false)
  const matchIdRef = useRef(matchId)
  matchIdRef.current = matchId

  const applyBurst = useCallback((fx: TribuneFxBurst) => {
    setBurst(fx)
    if (fx.kind === 'but' && (fx.camp === 'home' || fx.camp === 'away')) {
      const side: 'home' | 'away' = fx.camp
      setButCries((prev) => ({ ...prev, [side]: prev[side] + 1 }))
    }
    window.setTimeout(() => {
      setBurst((cur) => (cur?.id === fx.id ? null : cur))
    }, 3200)
  }, [])

  const applySnapshot = useCallback((next: TribuneAmbianceState, persistMatchId?: string) => {
    setAmbiance(next)
    if (persistMatchId) writeCachedAmbiance(persistMatchId, next)
    setButCries((prev) => ({
      home: Math.max(prev.home, next.liveButHome),
      away: Math.max(prev.away, next.liveButAway),
    }))
  }, [])

  useEffect(() => {
    if (!matchId || !isSupabaseConfigured()) {
      setAmbiance(EMPTY_TRIBUNE_AMBIANCE)
      return
    }
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    const cached = readCachedAmbiance(matchId)
    if (cached) applySnapshot(cached)
    else setAmbiance(EMPTY_TRIBUNE_AMBIANCE)
    let cancelled = false
    const loadSnapshot = async () => {
      const session = await ensureSupabaseChatSession(sb)
      if (!session || cancelled) return
      const snap = await fetchMatchTribuneAmbiance(sb, matchId)
      if (!cancelled && snap) applySnapshot(snap, matchId)
    }
    void loadSnapshot()
    const tick = window.setInterval(() => {
      void loadSnapshot()
    }, REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(tick)
    }
  }, [matchId, applySnapshot])

  useEffect(() => {
    if (!enabled || !matchId || !camp || !isSupabaseConfigured()) {
      setCounts(() => {
        if (!camp) return emptyCounts()
        const next = emptyCounts()
        next[camp] = 1
        return next
      })
      return
    }

    const sb = getSupabaseBrowserClient()
    if (!sb) return
    let cancelled = false
    readyRef.current = false

    const run = async () => {
      const session = await ensureSupabaseChatSession(sb)
      if (!session || cancelled) return
      await syncRealtimeAuth(sb)
      if (cancelled) return

      const topic = channelName(matchId)
      for (const existing of sb.getChannels()) {
        const t = existing.topic ?? ''
        if (t === topic || t === `realtime:${topic}` || t.endsWith(`:${topic}`)) {
          void sb.removeChannel(existing)
        }
      }
      const matchFilter = postgresChangesEqFilter('match_id', matchId)
      const ch = sb.channel(topic, {
        config: { presence: { key: session.user.id }, broadcast: { self: false } },
      })
      channelRef.current = ch
      ch.on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState() as Record<string, Array<{ camp?: string }>>
        setCounts(countsFromPresence(state))
      })
      ch.on('broadcast', { event: FX_EVENT }, ({ payload }) => {
        const p = payload as { id?: string; kind?: TribuneFxKind; camp?: TribuneCamp; at?: number }
        if (!p?.id || !p.kind || !p.camp) return
        applyBurst({ id: p.id, kind: p.kind, camp: p.camp, at: p.at ?? Date.now() })
      })
      ch.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'match_tribune_ambiance',
          filter: matchFilter,
        },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          if (matchIdRef.current !== matchId) return
          const row = payload.new as Record<string, unknown> | undefined
          if (row && typeof row === 'object') applySnapshot(snapshotFromRow(row), matchId)
        },
      )
      await ch.subscribe(async (status) => {
        if (status !== 'SUBSCRIBED' || cancelled) return
        readyRef.current = true
        await ch.track({ camp, name: displayName.slice(0, 24) })
      })
    }
    void run()

    return () => {
      cancelled = true
      readyRef.current = false
      const ch = channelRef.current
      channelRef.current = null
      if (ch) {
        const client = getSupabaseBrowserClient()
        if (client) void client.removeChannel(ch)
      }
    }
  }, [enabled, matchId, camp, displayName, applyBurst, applySnapshot])

  const publishFx = useCallback(
    async (kind: TribuneFxKind) => {
      if (!camp || !matchId) return false
      if (camp === 'neutral' && kind === 'but') return false
      const fx: TribuneFxBurst = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        kind,
        camp,
        at: Date.now(),
      }
      // Animation locale immédiate — même si le RPC ambiance échoue.
      applyBurst(fx)
      const ch = channelRef.current
      if (ch && readyRef.current) {
        void ch.send({
          type: 'broadcast',
          event: FX_EVENT,
          payload: fx,
        })
      }
      const sb = getSupabaseBrowserClient()
      if (sb && isSupabaseConfigured()) {
        try {
          const recorded = await recordMatchTribuneFx(sb, matchId, camp, kind)
          if (recorded.ambiance) applySnapshot(recorded.ambiance, matchId)
        } catch {
          /* FX déjà affiché localement + broadcast */
        }
      }
      return true
    },
    [applyBurst, applySnapshot, camp, matchId],
  )

  const displayCounts = camp && counts[camp] === 0 ? { ...counts, [camp]: 1 } : counts

  return { counts: displayCounts, burst, ambiance, butCries, publishFx }
}
