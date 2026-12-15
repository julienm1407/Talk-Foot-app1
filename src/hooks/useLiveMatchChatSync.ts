import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { RealtimePostgresChangesPayload, Session, SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import {
  ensureAnonymousChatSessionForSend,
  ensureSupabaseChatSession,
  getLastAnonymousSignInError,
  isAuthFailureMessage,
  recoverChatSessionAfterAuthFailure,
} from '../lib/supabase/ensureSession'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import { logChatSendError } from '../lib/supabase/logChatSendError'
import { postgresChangesEqFilter } from '../lib/supabase/realtimeEqFilter'
import { syncRealtimeAuth } from '../lib/supabase/syncRealtimeAuth'
import type { Message, MatchTribuneZone } from '../types/chat'
import type { TribuneId } from '../types/tribune'
import { isSupabaseModerationError, validateOutgoingChatPayload } from '../utils/bannedWords'

type LiveMsgRow = {
  id: string
  match_id: string
  user_id: string
  display_name: string
  body: string
  metadata: Record<string, unknown> | null
  created_at: string
  updated_at?: string | null
}

function pickMatchTribune(v: unknown): MatchTribuneZone | undefined {
  if (v === 'home-ultras' || v === 'away-ultras' || v === 'analystes' || v === 'neutres') return v
  return undefined
}

function pickTribune(v: unknown): TribuneId | undefined {
  if (v === 'virage' || v === 'analyse' || v === 'chill') return v
  return undefined
}

function safeCreatedAtMs(iso: string | null | undefined): number {
  if (!iso) return Date.now()
  const t = new Date(iso).getTime()
  return Number.isFinite(t) ? t : Date.now()
}

function rowToMessage(row: LiveMsgRow): Message {
  const meta = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? row.metadata : {}
  const groupScarf = meta.groupScarf
  const scarfOk =
    groupScarf &&
    typeof groupScarf === 'object' &&
    !Array.isArray(groupScarf) &&
    typeof (groupScarf as { groupId?: unknown }).groupId === 'string' &&
    typeof (groupScarf as { groupName?: unknown }).groupName === 'string' &&
    typeof (groupScarf as { text?: unknown }).text === 'string' &&
    typeof (groupScarf as { colorA?: unknown }).colorA === 'string' &&
    typeof (groupScarf as { colorB?: unknown }).colorB === 'string' &&
    typeof (groupScarf as { colorC?: unknown }).colorC === 'string'

  return {
    id: typeof row.id === 'string' && row.id ? row.id : `msg-${Date.now()}`,
    matchId: typeof row.match_id === 'string' ? row.match_id : '',
    userId: typeof row.user_id === 'string' ? row.user_id : 'unknown',
    text: typeof row.body === 'string' ? row.body : '',
    createdAt: safeCreatedAtMs(row.created_at),
    authorDisplayName:
      typeof row.display_name === 'string' && row.display_name.trim()
        ? row.display_name.trim()
        : 'Supporteur',
    tribune: pickTribune(meta.tribune),
    matchTribune: pickMatchTribune(meta.matchTribune),
    supporterGroupId: typeof meta.supporterGroupId === 'string' ? meta.supporterGroupId : undefined,
    clerkActorKey: typeof meta.clerkActorKey === 'string' ? meta.clerkActorKey : undefined,
    gifUrl: typeof meta.gifUrl === 'string' ? meta.gifUrl : undefined,
    emoteId: typeof meta.emoteId === 'string' ? meta.emoteId : undefined,
    groupScarf: scarfOk ? (groupScarf as NonNullable<Message['groupScarf']>) : undefined,
    editedAt:
      row.updated_at && row.updated_at !== row.created_at
        ? safeCreatedAtMs(row.updated_at)
        : undefined,
  }
}

export function sortChatMessages(msgs: Message[]): Message[] {
  return [...msgs].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
}

export function displayNameFromSession(user: {
  user_metadata?: Record<string, unknown>
  email?: string | null
}): string {
  const meta = user.user_metadata
  const fromMeta =
    meta && typeof meta.display_name === 'string' ? meta.display_name.trim() : ''
  if (fromMeta) return fromMeta
  const email = user.email
  if (email && typeof email === 'string') {
    const part = email.split('@')[0]
    if (part) return part
  }
  return 'Supporteur'
}

function messageIdsSignature(rows: LiveMsgRow[]): string {
  if (!rows.length) return 'empty'
  const last = rows[rows.length - 1]
  const bodies = rows.reduce((n, r) => n + (r.body?.length ?? 0), 0)
  const updated = last.updated_at ?? ''
  return `${rows.length}:${last.id}:${last.created_at}:${updated}:${bodies}`
}

const LIVE_MSG_COLUMNS = 'id, match_id, user_id, display_name, body, metadata, created_at, updated_at'
export const LIVE_MATCH_CHAT_INITIAL = 30
export const LIVE_MATCH_CHAT_OLDER = 30

export function useLiveMatchChatSync(options: {
  matchId: string
  enabled: boolean
  onRemoteMessages: (msgs: Message[]) => void
  onRemoteDeleted?: (ids: string[]) => void
  onReset?: () => void
  getChatSession?: (sb: SupabaseClient) => Promise<Session | null>
}) {
  const { matchId, enabled, onRemoteMessages, onRemoteDeleted, onReset, getChatSession } = options
  const onRemoteMessagesRef = useRef(onRemoteMessages)
  const onRemoteDeletedRef = useRef(onRemoteDeleted)
  const onResetRef = useRef(onReset)
  const getChatSessionRef = useRef(getChatSession)
  const lastHistorySigRef = useRef('')
  const lastIdsRef = useRef<Set<string>>(new Set())
  const prevMatchIdRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    onRemoteMessagesRef.current = onRemoteMessages
  }, [onRemoteMessages])
  useLayoutEffect(() => {
    onRemoteDeletedRef.current = onRemoteDeleted
  }, [onRemoteDeleted])
  useLayoutEffect(() => {
    onResetRef.current = onReset
  }, [onReset])
  useLayoutEffect(() => {
    getChatSessionRef.current = getChatSession
  }, [getChatSession])

  const resolveChatSession = useCallback(async (sb: SupabaseClient) => {
    const fn = getChatSessionRef.current
    if (fn) return fn(sb)
    return ensureSupabaseChatSession(sb)
  }, [])

  const publishMessage = useCallback(
    async (
      msg: Pick<Message, 'matchId' | 'text'> &
        Partial<Message> & { displayName?: string },
    ) => {
      if (!isSupabaseConfigured()) return { ok: false as const, error: 'no_supabase' }
      const sb = getSupabaseBrowserClient()
      if (!sb) return { ok: false as const, error: 'no_client' }

      const preferredName = msg.displayName?.trim() || undefined

      let session = await resolveChatSession(sb)
      if (!session?.user) {
        session = await ensureAnonymousChatSessionForSend(sb, {
          displayName: preferredName,
          forceForSend: true,
        })
      }
      if (!session?.user) {
        const anonErr = getLastAnonymousSignInError()
        void logChatSendError({
          matchId: msg.matchId,
          errorCode:
            anonErr && /anonymous.*disabled/i.test(anonErr)
              ? 'anonymous_provider_disabled'
              : 'no_session',
          errorMessage: anonErr ?? 'ensureAnonymousChatSessionForSend returned null',
          isAnonymous: true,
          metadata: { step: 'pre_insert' },
        })
        if (anonErr && /anonymous.*disabled/i.test(anonErr)) {
          return { ok: false as const, error: 'anonymous_disabled' as const }
        }
        return { ok: false as const, error: 'no_session' }
      }

      const body = msg.text ?? ''
      if (!validateOutgoingChatPayload({ text: body, groupScarf: msg.groupScarf }).ok) {
        return { ok: false as const, error: 'moderation' as const }
      }
      const metadata: Record<string, unknown> = {}
      if (msg.tribune) metadata.tribune = msg.tribune
      if (msg.matchTribune) metadata.matchTribune = msg.matchTribune
      if (msg.supporterGroupId) metadata.supporterGroupId = msg.supporterGroupId
      if (msg.gifUrl) metadata.gifUrl = msg.gifUrl
      if (msg.emoteId) metadata.emoteId = msg.emoteId
      if (msg.groupScarf) metadata.groupScarf = msg.groupScarf
      if (msg.clerkActorKey) metadata.clerkActorKey = msg.clerkActorKey

      const displayName = preferredName || displayNameFromSession(session.user)

      const insertOnce = async (userId: string) =>
        sb
          .from('live_match_messages')
          .insert({
            match_id: msg.matchId,
            user_id: userId,
            display_name: displayName,
            body,
            metadata,
          })
          .select(LIVE_MSG_COLUMNS)
          .single()

      let { data, error } = await insertOnce(session.user.id)

      if ((error || !data) && isAuthFailureMessage(error?.message ?? error?.code)) {
        const recovered = await recoverChatSessionAfterAuthFailure(sb, preferredName)
        if (recovered?.user) {
          session = recovered
          ;({ data, error } = await insertOnce(recovered.user.id))
        }
      }

      if (error || !data) {
        if (isSupabaseModerationError(error?.message)) {
          return { ok: false as const, error: 'moderation' as const }
        }
        const code = error?.code ?? (error ? 'insert_failed' : 'insert_failed')
        const message = error?.message ?? 'insert_failed'
        void logChatSendError({
          matchId: msg.matchId,
          errorCode: code,
          errorMessage: message,
          isAnonymous: Boolean(session.user.is_anonymous),
          metadata: { step: 'insert', userId: session.user.id },
        })
        if (isAuthFailureMessage(message)) {
          return { ok: false as const, error: 'no_session' }
        }
        return { ok: false as const, error: message }
      }

      return { ok: true as const, message: rowToMessage(data as LiveMsgRow) }
    },
    [resolveChatSession],
  )

  const editMessage = useCallback(
    async (id: string, text: string) => {
      if (!isSupabaseConfigured()) return { ok: false as const, error: 'no_supabase' }
      const sb = getSupabaseBrowserClient()
      if (!sb) return { ok: false as const, error: 'no_client' }
      const session = await resolveChatSession(sb)
      if (!session) return { ok: false as const, error: 'no_session' }
      const body = text.trim()
      if (!validateOutgoingChatPayload({ text: body }).ok) {
        return { ok: false as const, error: 'moderation' as const }
      }
      const { data, error } = await sb
        .from('live_match_messages')
        .update({ body })
        .eq('id', id)
        .eq('user_id', session.user.id)
        .select(LIVE_MSG_COLUMNS)
        .single()
      if (error || !data) {
        if (isSupabaseModerationError(error?.message)) {
          return { ok: false as const, error: 'moderation' as const }
        }
        return { ok: false as const, error: error?.message ?? 'update_failed' }
      }
      return { ok: true as const, message: rowToMessage(data as LiveMsgRow) }
    },
    [resolveChatSession],
  )

  const deleteMessage = useCallback(
    async (id: string) => {
      if (!isSupabaseConfigured()) return { ok: false as const, error: 'no_supabase' }
      const sb = getSupabaseBrowserClient()
      if (!sb) return { ok: false as const, error: 'no_client' }
      const session = await resolveChatSession(sb)
      if (!session) return { ok: false as const, error: 'no_session' }
      const { error } = await sb.from('live_match_messages').delete().eq('id', id).eq('user_id', session.user.id)
      if (error) return { ok: false as const, error: error.message }
      return { ok: true as const }
    },
    [resolveChatSession],
  )

  const loadOlderMessages = useCallback(
    async (beforeCreatedAtIso: string) => {
      if (!isSupabaseConfigured() || !matchId) {
        return { ok: false as const, error: 'no_client', messages: [] as Message[], hasMoreOlder: false }
      }
      const sb = getSupabaseBrowserClient()
      if (!sb) {
        return { ok: false as const, error: 'no_client', messages: [] as Message[], hasMoreOlder: false }
      }
      const { data, error } = await sb
        .from('live_match_messages')
        .select(LIVE_MSG_COLUMNS)
        .eq('match_id', matchId)
        .lt('created_at', beforeCreatedAtIso)
        .order('created_at', { ascending: false })
        .limit(LIVE_MATCH_CHAT_OLDER)
      if (error) {
        return { ok: false as const, error: error.message, messages: [] as Message[], hasMoreOlder: false }
      }
      const chronological = ([...(data ?? [])] as LiveMsgRow[]).reverse()
      for (const row of chronological) lastIdsRef.current.add(row.id)
      return {
        ok: true as const,
        messages: chronological.map(rowToMessage),
        hasMoreOlder: chronological.length >= LIVE_MATCH_CHAT_OLDER,
      }
    },
    [matchId],
  )

  useEffect(() => {
    if (!enabled || !matchId || !isSupabaseConfigured()) return

    const sb = getSupabaseBrowserClient()
    if (!sb) return

    let cancelled = false
    const mountId = Date.now()
    const channelRef: { current: ReturnType<typeof sb.channel> | null } = { current: null }
    let lastWindowIds = new Set<string>()

    const fetchRecent = async () => {
      const session = await sb.auth.getSession().then((r) => r.data.session).catch(() => null)
      if (cancelled) return
      if (session?.user) await syncRealtimeAuth(sb)
      // Derniers N messages (pas les plus anciens) — évite de manquer le fil récent.
      const { data: rows, error: fetchErr } = await sb
        .from('live_match_messages')
        .select(LIVE_MSG_COLUMNS)
        .eq('match_id', matchId)
        .order('created_at', { ascending: false })
        .limit(LIVE_MATCH_CHAT_INITIAL)
      if (cancelled) return
      if (fetchErr) {
        if (import.meta.env.DEV) console.warn('[Talk Foot] live_match_messages fetch:', fetchErr.message)
        return
      }
      const typed = ([...(rows ?? [])] as LiveMsgRow[]).reverse()
      const nextIds = new Set(typed.map((row) => row.id))
      const removed: string[] = []
      for (const id of lastWindowIds) {
        if (!nextIds.has(id)) removed.push(id)
      }
      lastWindowIds = nextIds
      if (removed.length) onRemoteDeletedRef.current?.(removed)
      for (const row of typed) lastIdsRef.current.add(row.id)
      const sig = messageIdsSignature(typed)
      if (sig === lastHistorySigRef.current) return
      lastHistorySigRef.current = sig
      if (!typed.length) return
      onRemoteMessagesRef.current(typed.map(rowToMessage))
    }

    const run = async () => {
      await fetchRecent()
      if (cancelled) return

      const matchFilter = postgresChangesEqFilter('match_id', matchId)
      const channel = sb
        .channel(`live_match_chat:${matchId}:${mountId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'live_match_messages',
            filter: matchFilter,
          },
          (payload: RealtimePostgresChangesPayload<LiveMsgRow>) => {
            const row = payload.new
            if (!row || typeof row !== 'object' || !('id' in row)) return
            lastIdsRef.current.add((row as LiveMsgRow).id)
            onRemoteMessagesRef.current([rowToMessage(row as LiveMsgRow)])
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'live_match_messages',
            filter: matchFilter,
          },
          (payload: RealtimePostgresChangesPayload<LiveMsgRow>) => {
            const row = payload.new
            if (!row || typeof row !== 'object' || !('id' in row)) return
            const status = (row as LiveMsgRow & { moderation_status?: string }).moderation_status
            if (status && status !== 'visible') {
              onRemoteDeletedRef.current?.([String((row as LiveMsgRow).id)])
              return
            }
            onRemoteMessagesRef.current([rowToMessage(row as LiveMsgRow)])
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'DELETE',
            schema: 'public',
            table: 'live_match_messages',
            filter: matchFilter,
          },
          (payload: RealtimePostgresChangesPayload<LiveMsgRow>) => {
            const row = payload.old
            const id = row && typeof row === 'object' && 'id' in row ? String((row as LiveMsgRow).id ?? '') : ''
            if (!id) return
            lastIdsRef.current.delete(id)
            onRemoteDeletedRef.current?.([id])
          },
        )
        .subscribe((status) => {
          if (import.meta.env.DEV && status === 'CHANNEL_ERROR') {
            console.warn('[Talk Foot] live_match_messages realtime:', status)
          }
        })

      if (cancelled) {
        void sb.removeChannel(channel)
        return
      }
      channelRef.current = channel
    }

    if (prevMatchIdRef.current !== matchId) {
      prevMatchIdRef.current = matchId
      lastHistorySigRef.current = ''
      lastIdsRef.current = new Set()
      onResetRef.current?.()
    }
    void run()

    const pollId = window.setInterval(() => {
      void fetchRecent()
    }, 8_000)
    const retryIds = [400, 1200, 2800].map((ms) => window.setTimeout(() => void fetchRecent(), ms))

    const onVisible = () => {
      if (document.visibilityState === 'visible') void fetchRecent()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    window.addEventListener('pageshow', onVisible)

    return () => {
      cancelled = true
      window.clearInterval(pollId)
      for (const id of retryIds) window.clearTimeout(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      window.removeEventListener('pageshow', onVisible)
      if (channelRef.current) {
        void sb.removeChannel(channelRef.current)
        channelRef.current = null
      }
    }
  }, [matchId, enabled])

  return {
    publishMessage,
    editMessage,
    deleteMessage,
    loadOlderMessages,
    isCloudChatConfigured: isSupabaseConfigured(),
  }
}
