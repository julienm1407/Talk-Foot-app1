import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import {
  ensureAnonymousChatSessionForSend,
  isAuthFailureMessage,
  recoverChatSessionAfterAuthFailure,
} from '../lib/supabase/ensureSession'
import { upsertCloudGroupMembership } from '../lib/supabase/groupMembership'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import { logChatSendError } from '../lib/supabase/logChatSendError'
import { postgresChangesEqFilter } from '../lib/supabase/realtimeEqFilter'
import { syncRealtimeAuth } from '../lib/supabase/syncRealtimeAuth'
import { useTalkFootCloudSession } from './useTalkFootCloudSession'
import type { Message } from '../types/chat'
import type { TribuneId } from '../types/tribune'
import { groupThreadMatchId } from '../utils/groupThreadMessages'
import { displayNameFromSession } from './useLiveMatchChatSync'
import { isSupabaseModerationError, validateOutgoingChatPayload } from '../utils/bannedWords'

type GroupMsgRow = {
  id: string
  group_id: string
  channel_id: string
  user_id: string
  display_name: string
  body: string
  metadata: Record<string, unknown> | null
  created_at: string
  updated_at?: string | null
}

const GROUP_MSG_COLUMNS =
  'id, group_id, channel_id, user_id, display_name, body, metadata, created_at, updated_at'

function pickTribune(v: unknown): TribuneId | undefined {
  if (v === 'virage' || v === 'analyse' || v === 'chill') return v
  return undefined
}

function rowToMessage(row: GroupMsgRow): Message {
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

  const displayName =
    typeof row.display_name === 'string' && row.display_name.trim() ? row.display_name.trim() : 'Supporteur'

  return {
    id: row.id,
    matchId: groupThreadMatchId(row.group_id, row.channel_id),
    userId: row.user_id,
    text: row.body,
    createdAt: new Date(row.created_at).getTime(),
    authorDisplayName: displayName,
    tribune: pickTribune(meta.tribune),
    supporterGroupId: typeof meta.supporterGroupId === 'string' ? meta.supporterGroupId : undefined,
    gifUrl: typeof meta.gifUrl === 'string' ? meta.gifUrl : undefined,
    emoteId: typeof meta.emoteId === 'string' ? meta.emoteId : undefined,
    groupScarf: scarfOk ? (groupScarf as NonNullable<Message['groupScarf']>) : undefined,
    editedAt:
      row.updated_at && row.updated_at !== row.created_at
        ? new Date(row.updated_at).getTime()
        : undefined,
  }
}

export type SupporterGroupRemoteOrigin = 'history' | 'live' | 'older'

export type SupporterGroupRemoteMeta = {
  /** Lot initial plein → il peut exister des messages plus anciens sur le serveur. */
  hasMoreOlder?: boolean
}

/** Derniers messages au chargement (ordre desc côté requête, puis chronologique côté app). */
export const GROUP_CLOUD_HISTORY_INITIAL = 400
/** Taille d’un lot « plus ancien ». */
export const GROUP_CLOUD_HISTORY_OLDER = 150

export function useSupporterGroupChannelSync(options: {
  groupId: string
  channelId: string
  /** Scope débat pour la tribune `general` (null = fil général hors débat). */
  debateId?: string | null
  enabled: boolean
  /** Visiteur sur débat public (général) : pas d’upsert membre, le serveur filtre via metadata.tf_public_debate. */
  skipMembershipUpsert?: boolean
  /** `history` = lot initial ; `live` = temps réel ; `older` = pagination passée (voir merge côté page). */
  onRemoteMessages: (msgs: Message[], origin: SupporterGroupRemoteOrigin, meta?: SupporterGroupRemoteMeta) => void
  onRemoteDeleted?: (ids: string[]) => void
}) {
  const { groupId, channelId, debateId, enabled, skipMembershipUpsert, onRemoteMessages, onRemoteDeleted } = options
  const { ensureCloudSession } = useTalkFootCloudSession()
  const onRemoteMessagesRef = useRef(onRemoteMessages)
  const onRemoteDeletedRef = useRef(onRemoteDeleted)
  useLayoutEffect(() => {
    onRemoteMessagesRef.current = onRemoteMessages
  }, [onRemoteMessages])
  useLayoutEffect(() => {
    onRemoteDeletedRef.current = onRemoteDeleted
  }, [onRemoteDeleted])

  const rowMatchesDebateScope = useCallback(
    (row: GroupMsgRow): boolean => {
      if (channelId !== 'general') return true
      const meta = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? row.metadata : {}
      const rowDebateId = typeof meta.debate_id === 'string' && meta.debate_id.trim() ? meta.debate_id.trim() : null
      const wantedDebate = typeof debateId === 'string' && debateId.trim() ? debateId.trim() : null
      if (wantedDebate) return rowDebateId === wantedDebate
      return rowDebateId == null
    },
    [channelId, debateId],
  )

  const publishMessage = useCallback(
    async (
      msg: Pick<Message, 'matchId' | 'text'> &
        Partial<Message> & {
          groupId: string
          channelId: string
          debateId?: string | null
          tfPublicDebate?: boolean
          /** Pseudo affiché (ex. profil Clerk) si la session Supabase anonyme n’a pas de metadata. */
          displayName?: string
        },
    ) => {
      if (!isSupabaseConfigured()) return { ok: false as const, error: 'no_supabase' }
      const sb = getSupabaseBrowserClient()
      if (!sb) return { ok: false as const, error: 'no_client' }

      const preferredName = msg.displayName?.trim() || undefined
      let session = await ensureCloudSession()
      if (!session?.user) {
        session = await ensureAnonymousChatSessionForSend(sb, {
          displayName: preferredName,
          forceForSend: true,
        })
      }
      if (!session?.user) {
        void logChatSendError({
          matchId: msg.groupId,
          errorCode: 'no_session',
          errorMessage: 'group channel: no session after anonymous ensure',
          isAnonymous: true,
          metadata: { step: 'pre_insert', channelId: msg.channelId },
        })
        return { ok: false as const, error: 'no_session' }
      }

      const body = msg.text ?? ''
      if (!validateOutgoingChatPayload({ text: body, groupScarf: msg.groupScarf }).ok) {
        return { ok: false as const, error: 'moderation' as const }
      }
      const metadata: Record<string, unknown> = {}
      if (msg.tribune) metadata.tribune = msg.tribune
      if (msg.supporterGroupId) metadata.supporterGroupId = msg.supporterGroupId
      if (msg.gifUrl) metadata.gifUrl = msg.gifUrl
      if (msg.emoteId) metadata.emoteId = msg.emoteId
      if (msg.groupScarf) metadata.groupScarf = msg.groupScarf
      if (msg.tfPublicDebate) metadata.tf_public_debate = 'true'
      if (msg.channelId === 'general' && typeof msg.debateId === 'string' && msg.debateId.trim()) {
        metadata.debate_id = msg.debateId.trim()
      }

      const displayName = preferredName || displayNameFromSession(session.user)

      const insertOnce = async (userId: string) =>
        sb
          .from('supporter_group_channel_messages')
          .insert({
            group_id: msg.groupId,
            channel_id: msg.channelId,
            user_id: userId,
            display_name: displayName,
            body,
            metadata,
          })
          .select(GROUP_MSG_COLUMNS)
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
        const code = error?.code ?? 'insert_failed'
        const message = error?.message ?? 'insert_failed'
        void logChatSendError({
          matchId: msg.groupId,
          errorCode: code,
          errorMessage: message,
          isAnonymous: Boolean(session.user.is_anonymous),
          metadata: { step: 'insert', channelId: msg.channelId, userId: session.user.id },
        })
        if (isAuthFailureMessage(message)) {
          return { ok: false as const, error: 'no_session' }
        }
        return { ok: false as const, error: message }
      }

      return { ok: true as const, message: rowToMessage(data as GroupMsgRow) }
    },
    [ensureCloudSession],
  )

  const editMessage = useCallback(
    async (id: string, text: string) => {
      if (!isSupabaseConfigured()) return { ok: false as const, error: 'no_supabase' }
      const sb = getSupabaseBrowserClient()
      if (!sb) return { ok: false as const, error: 'no_client' }
      const session = await ensureCloudSession()
      if (!session) return { ok: false as const, error: 'no_session' }
      const body = text.trim()
      if (!validateOutgoingChatPayload({ text: body }).ok) {
        return { ok: false as const, error: 'moderation' as const }
      }
      const { data, error } = await sb
        .from('supporter_group_channel_messages')
        .update({ body })
        .eq('id', id)
        .eq('user_id', session.user.id)
        .select(GROUP_MSG_COLUMNS)
        .single()
      if (error || !data) {
        if (isSupabaseModerationError(error?.message)) {
          return { ok: false as const, error: 'moderation' as const }
        }
        return { ok: false as const, error: error?.message ?? 'update_failed' }
      }
      return { ok: true as const, message: rowToMessage(data as GroupMsgRow) }
    },
    [ensureCloudSession],
  )

  const deleteMessage = useCallback(
    async (id: string) => {
      if (!isSupabaseConfigured()) return { ok: false as const, error: 'no_supabase' }
      const sb = getSupabaseBrowserClient()
      if (!sb) return { ok: false as const, error: 'no_client' }
      const session = await ensureCloudSession()
      if (!session) return { ok: false as const, error: 'no_session' }
      const { error } = await sb
        .from('supporter_group_channel_messages')
        .delete()
        .eq('id', id)
        .eq('user_id', session.user.id)
      if (error) return { ok: false as const, error: error.message }
      return { ok: true as const }
    },
    [ensureCloudSession],
  )

  useEffect(() => {
    if (!enabled || !groupId || !channelId || !isSupabaseConfigured()) return

    const sb = getSupabaseBrowserClient()
    if (!sb) return

    let cancelled = false
    const mountId = Date.now()
    const channelRef: { current: ReturnType<typeof sb.channel> | null } = { current: null }

    const fetchHistory = async () => {
      const { data: rows, error: fetchErr } = await sb
        .from('supporter_group_channel_messages')
        .select(GROUP_MSG_COLUMNS)
        .eq('group_id', groupId)
        .eq('channel_id', channelId)
        .order('created_at', { ascending: false })
        .limit(GROUP_CLOUD_HISTORY_INITIAL)

      if (cancelled) return

      if (fetchErr) {
        console.warn('[Talk Foot] Fetch messages groupe:', fetchErr.message)
        return
      }

      const chronological = (rows ?? []).slice().reverse()
      const scoped = chronological.filter((row) => rowMatchesDebateScope(row as GroupMsgRow))
      onRemoteMessagesRef.current(
        scoped.map((row) => rowToMessage(row as GroupMsgRow)),
        'history',
        { hasMoreOlder: chronological.length >= GROUP_CLOUD_HISTORY_INITIAL },
      )
    }

    const run = async () => {
      await fetchHistory()
      if (cancelled) return
      const session = await ensureCloudSession()
      if (session?.user) {
        await syncRealtimeAuth(sb)
        if (!skipMembershipUpsert) {
          let memberOk = await upsertCloudGroupMembership(sb, groupId)
          for (let attempt = 0; !memberOk.ok && attempt < 4 && !cancelled; attempt++) {
            await new Promise((r) => setTimeout(r, 200 * (attempt + 1)))
            if (cancelled) return
            memberOk = await upsertCloudGroupMembership(sb, groupId)
          }
          if (!memberOk.ok) {
            console.warn(
              '[Talk Foot] Adhésion tribune Supabase impossible — sans ligne dans supporter_group_members, la RLS cache les messages des autres. Détail:',
              memberOk.error,
            )
          }
        }
      }
      if (cancelled) return

      const groupFilter = postgresChangesEqFilter('group_id', groupId)
      const channel = sb
        .channel(`group_ch:${groupId}:${channelId}:${mountId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'supporter_group_channel_messages',
            filter: groupFilter,
          },
          (payload: RealtimePostgresChangesPayload<GroupMsgRow>) => {
            const row = payload.new
            if (!row || typeof row !== 'object') return
            const r = row as GroupMsgRow
            if (r.group_id !== groupId || r.channel_id !== channelId) return
            if (!rowMatchesDebateScope(r)) return
            onRemoteMessagesRef.current([rowToMessage(r)], 'live', undefined)
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'supporter_group_channel_messages',
            filter: groupFilter,
          },
          (payload: RealtimePostgresChangesPayload<GroupMsgRow>) => {
            const row = payload.new
            if (!row || typeof row !== 'object') return
            const r = row as GroupMsgRow
            if (r.group_id !== groupId || r.channel_id !== channelId) return
            if (!rowMatchesDebateScope(r)) return
            const status = (r as GroupMsgRow & { moderation_status?: string }).moderation_status
            if (status && status !== 'visible') {
              onRemoteDeletedRef.current?.([String(r.id)])
              return
            }
            onRemoteMessagesRef.current([rowToMessage(r)], 'live', undefined)
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'DELETE',
            schema: 'public',
            table: 'supporter_group_channel_messages',
            filter: groupFilter,
          },
          (payload: RealtimePostgresChangesPayload<GroupMsgRow>) => {
            const row = payload.old
            const id = row && typeof row === 'object' && 'id' in row ? String((row as GroupMsgRow).id ?? '') : ''
            if (!id) return
            onRemoteDeletedRef.current?.([id])
          },
        )
        .subscribe((status) => {
          if (import.meta.env.DEV && status === 'CHANNEL_ERROR') {
            console.warn('[Talk Foot] supporter_group_channel_messages realtime:', status)
          }
        })

      if (cancelled) {
        void sb.removeChannel(channel)
        return
      }
      channelRef.current = channel
    }

    void run()

    const pollId = window.setInterval(() => {
      void fetchHistory()
    }, 5_000)

    const onVisible = () => {
      if (document.visibilityState === 'visible') void fetchHistory()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)

    return () => {
      cancelled = true
      window.clearInterval(pollId)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      if (channelRef.current) {
        void sb.removeChannel(channelRef.current)
        channelRef.current = null
      }
    }
  }, [groupId, channelId, enabled, skipMembershipUpsert, rowMatchesDebateScope, ensureCloudSession])

  const loadOlderMessages = useCallback(
    async (
      beforeCreatedAtIso: string,
    ): Promise<{ ok: true; messages: Message[]; hasMoreOlder: boolean } | { ok: false; error: string }> => {
      if (!isSupabaseConfigured() || !groupId || !channelId) return { ok: false, error: 'no_config' }
      const sb = getSupabaseBrowserClient()
      if (!sb) return { ok: false, error: 'no_client' }
      const session = await ensureCloudSession()
      if (!session) return { ok: false, error: 'no_session' }

      const { data, error } = await sb
        .from('supporter_group_channel_messages')
        .select(GROUP_MSG_COLUMNS)
        .eq('group_id', groupId)
        .eq('channel_id', channelId)
        .lt('created_at', beforeCreatedAtIso)
        .order('created_at', { ascending: false })
        .limit(GROUP_CLOUD_HISTORY_OLDER)

      if (error) {
        if (import.meta.env.DEV) console.warn('[Talk Foot] Fetch messages groupe (older):', error.message)
        return { ok: false, error: error.message }
      }
      const chronological = (data ?? []).slice().reverse()
      const scoped = chronological.filter((row) => rowMatchesDebateScope(row as GroupMsgRow))
      const messages = scoped.map((row) => rowToMessage(row as GroupMsgRow))
      return {
        ok: true,
        messages,
        hasMoreOlder: chronological.length >= GROUP_CLOUD_HISTORY_OLDER,
      }
    },
    [groupId, channelId, rowMatchesDebateScope, ensureCloudSession],
  )

  return { publishMessage, editMessage, deleteMessage, loadOlderMessages, isCloudChatConfigured: isSupabaseConfigured() }
}
