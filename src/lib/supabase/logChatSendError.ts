import { getSupabaseBrowserClient } from './client'
import { isSupabaseConfigured } from './isEnabled'
import { getLastAnonymousSignInError } from './ensureSession'

export type ChatSendErrorLog = {
  matchId?: string | null
  errorCode?: string | null
  errorMessage?: string | null
  isAnonymous?: boolean
  path?: string | null
  metadata?: Record<string, unknown>
}

/** Journalise un échec d’envoi chat (RPC sécurité definer → visible côté Supabase). */
export async function logChatSendError(payload: ChatSendErrorLog): Promise<void> {
  if (!isSupabaseConfigured()) return
  const sb = getSupabaseBrowserClient()
  if (!sb) return
  try {
    const anonErr = getLastAnonymousSignInError()
    await sb.rpc('log_chat_send_error', {
      p_match_id: payload.matchId ?? null,
      p_error_code: payload.errorCode ?? (anonErr ? 'anonymous_sign_in' : 'unknown'),
      p_error_message: payload.errorMessage ?? anonErr ?? null,
      p_is_anonymous: payload.isAnonymous ?? true,
      p_path:
        payload.path ??
        (typeof window !== 'undefined' ? window.location.pathname : null),
      p_metadata: {
        ...(payload.metadata ?? {}),
        ...(anonErr ? { anonymousSignInError: anonErr } : {}),
        ua: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : undefined,
      },
    })
  } catch (err) {
    if (import.meta.env.DEV) {
      console.warn('[Talk Foot] log_chat_send_error', err)
    }
  }
}
