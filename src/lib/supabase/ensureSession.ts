import type { Session, SupabaseClient, User } from '@supabase/supabase-js'
import { hasAuthCallbackInLocation } from './oauthCallbackLocation'
import { hasPersistedRealSupabaseUser } from './persistedAuth'
import { readGuestChatPseudo } from '../../utils/guestChatPseudo'

function isAnonymousUser(user: User | null | undefined): boolean {
  return user?.is_anonymous === true
}

/** Évite plusieurs signInAnonymously() en parallèle (sessions Supabase conflictuelles). */
let anonymousSessionInFlight: Promise<Session | null> | null = null

/** Session chat en mémoire — évite refresh/sign-in répétés (Safari ITP, live lourd). */
let cachedChatSession: Session | null = null
let cachedChatSessionAt = 0
let chatSessionInFlight: Promise<Session | null> | null = null
let refreshSessionInFlight: Promise<Session | null> | null = null

const CHAT_SESSION_CACHE_MS = 8_000
/** Marge avant expiry : on refresh tôt pour éviter un JWT mort au moment de l’INSERT. */
const ACCESS_TOKEN_SKEW_MS = 60_000

let lastAnonymousSignInError: string | null = null

export function getLastAnonymousSignInError(): string | null {
  return lastAnonymousSignInError
}

/** Pendant Google / email : ne pas recréer un invité qui écrase le PKCE. */
let suppressAnonymousSignInUntil = 0

export function pauseAnonymousSignIn(ms = 120_000): void {
  suppressAnonymousSignInUntil = Date.now() + ms
}

export function resumeAnonymousSignIn(): void {
  suppressAnonymousSignInUntil = 0
}

export async function signOutAnonymousBeforeRealAuth(sb: SupabaseClient): Promise<void> {
  pauseAnonymousSignIn()
  invalidateSupabaseChatSessionCache()
  const { data } = await sb.auth.getSession()
  if (!data.session?.user?.is_anonymous) return
  await sb.auth.signOut({ scope: 'local' }).catch(() => undefined)
  await sb.auth.signOut().catch(() => undefined)
}

export function invalidateSupabaseChatSessionCache(): void {
  cachedChatSession = null
  cachedChatSessionAt = 0
}

function cacheSession(session: Session | null): Session | null {
  if (session?.user) {
    cachedChatSession = session
    cachedChatSessionAt = Date.now()
    return session
  }
  return null
}

function accessTokenStillValid(session: Session | null | undefined, skewMs = ACCESS_TOKEN_SKEW_MS): boolean {
  if (!session?.access_token || !session.user) return false
  const expiresAtSec = session.expires_at
  if (typeof expiresAtSec !== 'number' || !Number.isFinite(expiresAtSec)) {
    // Sans expires_at on considère la session présente mais on forcera un refresh au send.
    return true
  }
  return expiresAtSec * 1000 - skewMs > Date.now()
}

function isSessionGoneAuthError(error: { message?: string; code?: string; name?: string } | null | undefined): boolean {
  if (!error) return false
  const code = String(error.code ?? '').toLowerCase()
  const name = String(error.name ?? '').toLowerCase()
  const msg = String(error.message ?? '').toLowerCase()
  if (name.includes('authsessionmissing')) return true
  if (
    code === 'refresh_token_not_found' ||
    code === 'refresh_token_already_used' ||
    code === 'session_not_found' ||
    code === 'session_expired'
  ) {
    return true
  }
  return (
    /refresh token/i.test(msg) ||
    /session.*not found/i.test(msg) ||
    /session.*expired/i.test(msg) ||
    /invalid.*jwt/i.test(msg) ||
    /jwt expired/i.test(msg)
  )
}

export function isAuthFailureMessage(message: string | null | undefined): boolean {
  if (!message) return false
  const msg = message.toLowerCase()
  return (
    /jwt/i.test(msg) ||
    /session/i.test(msg) ||
    /not authenticated/i.test(msg) ||
    /row-level security/i.test(msg) ||
    /permission denied/i.test(msg) ||
    /401/i.test(msg) ||
    /pgrst301/i.test(msg) ||
    /jwt expired/i.test(msg) ||
    /invalid claim/i.test(msg)
  )
}

async function refreshSessionNow(sb: SupabaseClient): Promise<Session | null> {
  if (refreshSessionInFlight) return refreshSessionInFlight

  refreshSessionInFlight = (async () => {
    const { data: refreshed, error } = await sb.auth.refreshSession()
    if (error || !refreshed.session?.user) {
      if (error && import.meta.env.DEV) {
        console.warn('[Talk Foot] refreshSession', error.message, error.code)
      }
      return null
    }
    return cacheSession(refreshed.session)
  })()

  try {
    return await refreshSessionInFlight
  } finally {
    refreshSessionInFlight = null
  }
}

async function clearLocalAuth(sb: SupabaseClient): Promise<void> {
  invalidateSupabaseChatSessionCache()
  await sb.auth.signOut({ scope: 'local' }).catch(() => undefined)
}

async function signInAnonymouslyOnce(
  sb: SupabaseClient,
  displayName?: string | null,
): Promise<Session | null> {
  if (anonymousSessionInFlight) return anonymousSessionInFlight

  anonymousSessionInFlight = (async () => {
    lastAnonymousSignInError = null
    const pseudo =
      (displayName && displayName.trim()) ||
      readGuestChatPseudo() ||
      undefined
    const { data, error } = await sb.auth.signInAnonymously(
      pseudo
        ? { options: { data: { display_name: pseudo } } }
        : undefined,
    )
    if (error || !data.session) {
      lastAnonymousSignInError = error?.message ?? error?.code ?? 'anonymous_sign_in_failed'
      if (import.meta.env.DEV || typeof window !== 'undefined') {
        console.warn('[Talk Foot] signInAnonymously', lastAnonymousSignInError)
      }
      return null
    }
    return cacheSession(data.session)
  })()

  try {
    return await anonymousSessionInFlight
  } finally {
    anonymousSessionInFlight = null
  }
}

/**
 * Renvoie une session dont le JWT d’accès est encore valide (refresh si besoin).
 * Ne crée pas d’invité.
 */
async function getFreshExistingSession(sb: SupabaseClient): Promise<Session | null> {
  const { data: sessionWrap } = await sb.auth.getSession()
  let session = sessionWrap.session

  if (session?.user && accessTokenStillValid(session)) {
    return cacheSession(session)
  }

  if (session?.user) {
    const refreshed = await refreshSessionNow(sb)
    if (refreshed?.user) return refreshed
    // Token mort : on ne le renvoie pas (évite INSERT avec JWT expiré → faux “échec obscure”).
    return null
  }

  const { data: userWrap, error: userError } = await sb.auth.getUser()
  if (userWrap.user && !userError) {
    const { data: again } = await sb.auth.getSession()
    if (again.session?.user && accessTokenStillValid(again.session)) {
      return cacheSession(again.session)
    }
    const refreshed = await refreshSessionNow(sb)
    if (refreshed?.user) return refreshed
  }

  return null
}

async function resolveSupabaseChatSession(sb: SupabaseClient): Promise<Session | null> {
  const fresh = await getFreshExistingSession(sb)
  if (fresh?.user) return fresh

  // Ne pas créer un invité pendant le retour Google : ça écrase le PKCE.
  if (typeof window !== 'undefined' && hasAuthCallbackInLocation()) return null
  if (Date.now() < suppressAnonymousSignInUntil) return null
  // Compte réel déjà stocké : ne jamais le remplacer par un invité au boot.
  if (hasPersistedRealSupabaseUser()) {
    const refreshed = await refreshSessionNow(sb)
    if (refreshed?.user && !isAnonymousUser(refreshed.user)) return refreshed
    return null
  }

  // Pas d’invité automatique à l’ouverture — seulement au premier message.
  return null
}

export type EnsureAnonymousChatSessionOptions = {
  /** Pseudo invité à conserver dans user_metadata si on recrée la session. */
  displayName?: string | null
  /**
   * Envoi chat : on ignore la pause OAuth et on recrée un invité si la session
   * réelle est morte (sinon le live reste bloqué « Session expirée »).
   */
  forceForSend?: boolean
}

/** Session anonyme au premier envoi de message (pseudo), pas au lancement. */
export async function ensureAnonymousChatSessionForSend(
  sb: SupabaseClient,
  options?: EnsureAnonymousChatSessionOptions,
): Promise<Session | null> {
  const forceForSend = options?.forceForSend !== false
  const displayName = options?.displayName

  const existing = await getFreshExistingSession(sb)
  if (existing?.user) return existing

  if (!forceForSend && Date.now() < suppressAnonymousSignInUntil) return null

  if (hasPersistedRealSupabaseUser()) {
    const refreshed = await refreshSessionNow(sb)
    if (refreshed?.user && !isAnonymousUser(refreshed.user)) return refreshed
    // Session réelle morte (token expiré / Capacitor) : bascule invité pour le chat public.
    await clearLocalAuth(sb)
  } else {
    // Session anonyme morte ou absente : nettoyer avant recreate.
    await clearLocalAuth(sb)
  }

  // Envoi chat : lever la pause OAuth (l’utilisateur a choisi d’écrire, pas de se connecter).
  if (forceForSend) resumeAnonymousSignIn()

  let session = await signInAnonymouslyOnce(sb, displayName)
  if (session?.user) return session

  // 2e tentative après un court délai (rate-limit / course auth).
  await new Promise((r) => setTimeout(r, 400))
  await clearLocalAuth(sb)
  session = await signInAnonymouslyOnce(sb, displayName)
  return session
}

/**
 * Compte réel Supabase (email / OAuth), pas l’accès anonyme.
 * Réservé aux tribunes membres, MP, etc.
 */
export async function ensureSupabaseAuthenticatedSession(
  sb: SupabaseClient,
): Promise<Session | null> {
  const fresh = await getFreshExistingSession(sb)
  if (fresh?.user && !isAnonymousUser(fresh.user)) return fresh
  return null
}

/**
 * Session pour le live public : compte connecté si déjà présent, sinon session anonyme existante.
 * Ne crée pas d’invité (voir ensureAnonymousChatSessionForSend).
 */
export async function ensureSupabaseChatSession(sb: SupabaseClient): Promise<Session | null> {
  const now = Date.now()
  if (
    cachedChatSession?.user &&
    now - cachedChatSessionAt < CHAT_SESSION_CACHE_MS &&
    accessTokenStillValid(cachedChatSession)
  ) {
    return cachedChatSession
  }
  if (chatSessionInFlight) return chatSessionInFlight

  chatSessionInFlight = (async () => {
    try {
      return await resolveSupabaseChatSession(sb)
    } finally {
      chatSessionInFlight = null
    }
  })()

  return chatSessionInFlight
}

/** Après un INSERT refusé pour auth : refresh, sinon nouvel invité (même pseudo). */
export async function recoverChatSessionAfterAuthFailure(
  sb: SupabaseClient,
  displayName?: string | null,
): Promise<Session | null> {
  invalidateSupabaseChatSessionCache()
  const refreshed = await refreshSessionNow(sb)
  if (refreshed?.user && accessTokenStillValid(refreshed)) return refreshed

  const { error } = await sb.auth.refreshSession()
  if (error && !isSessionGoneAuthError(error)) {
    // Erreur réseau : ne pas brûler l’identité tout de suite — une dernière lecture.
    const again = await getFreshExistingSession(sb)
    if (again?.user) return again
  }

  await clearLocalAuth(sb)
  resumeAnonymousSignIn()
  return signInAnonymouslyOnce(sb, displayName)
}
