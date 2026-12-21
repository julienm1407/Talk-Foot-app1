import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react'
import type { Session, User as SupabaseUser } from '@supabase/supabase-js'
import {
  useAuth as useClerkAuth,
  useClerk,
  useSignIn,
  useSignUp,
  useSession,
  useUser,
} from '@clerk/clerk-react'
import { isAdminEmail } from '../config/adminAccess'
import { hashPasswordForStorage, verifyPasswordAgainstStored } from '../utils/passwordHash'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { isSupabaseOAuthProviderEnabled } from '../lib/supabase/oauthProviderEnabled'
import {
  invalidateSupabaseChatSessionCache,
  resumeAnonymousSignIn,
  signOutAnonymousBeforeRealAuth,
} from '../lib/supabase/ensureSession'
import { getSupabaseOAuthRedirectTo, getSupabaseEmailConfirmRedirectTo, getSupabasePasswordResetRedirectTo, getClerkOAuthRedirectUrl, getClerkOAuthCompleteUrl } from '../lib/supabase/oauthRedirect'
import { openExternalUrl } from '../mobile/openExternalUrl'
import { signInGoogleWithIdToken } from '../lib/auth/googleNative'
import { MissingCloudScreen } from '../components/auth/MissingCloudScreen'
import { Capacitor } from '@capacitor/core'
import { resolveLocalLoginEmail, resolveLoginEmail } from '../lib/supabase/loginIdentifier'
import { logSiteActivity } from '../lib/activityLog'
import { isCloudAdminEmail } from '../lib/supabase/adminUsers'
import {
  isTalkFootOAuthProvider,
  type TalkFootOauthProviderId,
} from '../config/oauthProviders'
import { containsBannedWord } from '../utils/bannedWords'
import { checkDisplayNameAvailabilityCloud } from '../lib/supabase/displayName'
import { sanitizeDisplayNameInput, validateDisplayNameFormat } from '../utils/displayNameRules'
import { pickHumanDisplayName } from '../utils/displayNameFromAuth'
import { flushCloudBeforeLogout } from '../utils/cloudLogoutFlush'
import { hasPersistedRealSupabaseUser } from '../lib/supabase/persistedAuth'
const AUTH_KEY = 'talkfoot.auth.v1'
const AUTH_REGISTRY_KEY = 'talkfoot.auth.registry.v1'

export function isClerkAuthConfigured(): boolean {
  return Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim())
}

export type AuthUser = {
  id: string
  email?: string
  displayName: string
  /** Connexion email/mot de passe, ou fournisseur OAuth Talk Foot, ou autre OAuth Supabase. */
  provider: 'email' | TalkFootOauthProviderId | 'oauth'
  avatarUrl?: string
  isAdmin?: boolean
  /** Session Supabase « invité » (sans email / OAuth) — pas d’accès tribunes membres synchronisés. */
  isAnonymous?: boolean
}

export type StoredEmailUser = {
  id: string
  displayName: string
  password?: string
  salt?: string
  passwordHash?: string
}

type AuthState = {
  user: AuthUser | null
  isReady: boolean
}

/** Inscription email : session immédiate, confirmation mail, ou échec. */
export type SignUpEmailResult =
  | { status: 'signed_in' }
  | { status: 'confirm_email'; email: string }
  | { status: 'error'; message: string }

export type LoginEmailResult =
  | { status: 'success' }
  | { status: 'email_not_verified'; email: string }
  | { status: 'failure'; message?: string }

export type PasswordResetRequestResult =
  | { status: 'sent' }
  | { status: 'error'; message: string }

export type PasswordResetCompleteResult =
  | { status: 'success' }
  | { status: 'error'; message: string }

export type AuthContextValue = AuthState & {
  /** Session Clerk active (stable pendant refresh token). Null hors mode Clerk. */
  clerkSessionId: string | null
  login: (user: AuthUser) => void
  /** Connexion par email ou pseudo + mot de passe. */
  loginWithEmail: (identifier: string, password: string) => Promise<LoginEmailResult>
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<SignUpEmailResult>
  /** Demande de réinitialisation (email ou pseudo). */
  requestPasswordReset: (identifier: string) => Promise<PasswordResetRequestResult>
  /** Clerk : code reçu par email + nouveau mot de passe. */
  completePasswordReset: (
    identifier: string,
    code: string,
    newPassword: string,
  ) => Promise<PasswordResetCompleteResult>
  loginWithOAuthProvider: (provider: TalkFootOauthProviderId) => Promise<boolean>
  logout: () => void | Promise<void>
  updateProfile: (displayName: string) => void
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>
  /** Cloud : inscription sans session immédiate (confirmation email). */
  authNotice: string | null
  clearAuthNotice: () => void
  /** Recharge l’utilisateur depuis la session (ex. après mise à jour du pseudo OAuth). */
  refreshAuthUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function withAdminFlag(user: AuthUser): AuthUser {
  return { ...user, isAdmin: isAdminEmail(user.email) }
}

function readOAuthProvider(u: SupabaseUser): AuthUser['provider'] {
  const appProv = typeof u.app_metadata?.provider === 'string' ? u.app_metadata.provider : ''
  const fromIdent = u.identities?.find((i) => i.provider && i.provider !== 'email')?.provider
  const raw = appProv || fromIdent || 'email'
  if (raw === 'email' || raw === '') return 'email'
  if (isTalkFootOAuthProvider(raw)) return raw
  return 'oauth'
}

function mapSupabaseUser(u: SupabaseUser): AuthUser {
  const meta = u.user_metadata as Record<string, unknown> | undefined
  const provider = readOAuthProvider(u)
  const anonymous = Boolean(u.is_anonymous)
  const dn = anonymous
    ? 'Invité'
    : pickHumanDisplayName(
        typeof meta?.display_name === 'string' ? meta.display_name : null,
        typeof meta?.full_name === 'string' ? meta.full_name : null,
        typeof meta?.name === 'string' ? meta.name : null,
        typeof meta?.user_name === 'string' ? meta.user_name : null,
        typeof meta?.preferred_username === 'string' ? meta.preferred_username : null,
        u.email?.split('@')[0],
      )
  return withAdminFlag({
    id: u.id,
    email: u.email ?? undefined,
    displayName: dn,
    provider,
    isAnonymous: anonymous,
    avatarUrl:
      typeof meta?.avatar_url === 'string'
        ? meta.avatar_url
        : typeof meta?.picture === 'string'
          ? meta.picture
          : undefined,
  })
}

function loadStored(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY)
    if (!raw) return null
    return JSON.parse(raw) as AuthUser
  } catch {
    return null
  }
}

function saveStored(user: AuthUser | null) {
  try {
    if (user) localStorage.setItem(AUTH_KEY, JSON.stringify(user))
    else localStorage.removeItem(AUTH_KEY)
  } catch {
    /* ignore */
  }
}

function loadRegistry(): Record<string, StoredEmailUser> {
  try {
    const raw = localStorage.getItem(AUTH_REGISTRY_KEY)
    return raw ? (JSON.parse(raw) as Record<string, StoredEmailUser>) : {}
  } catch {
    return {}
  }
}

function saveRegistry(registry: Record<string, StoredEmailUser>) {
  try {
    localStorage.setItem(AUTH_REGISTRY_KEY, JSON.stringify(registry))
  } catch {
    /* ignore */
  }
}

async function verifyEmailPassword(existing: StoredEmailUser, password: string): Promise<boolean> {
  if (existing.passwordHash && existing.salt) {
    return verifyPasswordAgainstStored(password, existing.salt, existing.passwordHash)
  }
  if (existing.password !== undefined) return existing.password === password
  return false
}

async function migrateLegacyPassword(
  registry: Record<string, StoredEmailUser>,
  key: string,
  existing: StoredEmailUser,
  plainPassword: string,
) {
  const { salt, passwordHash } = await hashPasswordForStorage(plainPassword)
  registry[key] = {
    id: existing.id,
    displayName: existing.displayName,
    salt,
    passwordHash,
  }
  saveRegistry(registry)
}

function LocalAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, isReady: false })
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  const clearAuthNotice = useCallback(() => setAuthNotice(null), [])

  useEffect(() => {
    const raw = loadStored()
    const user = raw ? withAdminFlag(raw) : null
    if (raw && user) saveStored(user)
    setState({ user, isReady: true })
  }, [])

  const login = useCallback((user: AuthUser) => {
    const next = withAdminFlag(user)
    saveStored(next)
    setState((s) => ({ ...s, user: next }))
  }, [])

  const loginWithEmail = useCallback(
    async (identifier: string, password: string): Promise<LoginEmailResult> => {
      if (!identifier.trim() || !password) {
        return { status: 'failure', message: 'Identifiant et mot de passe requis.' }
      }
      const registry = loadRegistry()
      const key = resolveLocalLoginEmail(identifier, registry)
      if (!key) {
        return { status: 'failure', message: 'Email, pseudo ou mot de passe incorrect.' }
      }
      const existing = registry[key]
      if (existing) {
        const ok = await verifyEmailPassword(existing, password)
        if (!ok) return { status: 'failure', message: 'Email, pseudo ou mot de passe incorrect.' }
        if (existing.password !== undefined && !existing.passwordHash) {
          await migrateLegacyPassword(registry, key, existing, password)
        }
        login({
          id: existing.id,
          email: key,
          displayName: existing.displayName,
          provider: 'email',
        })
        return { status: 'success' }
      }
      if (!identifier.trim().includes('@')) {
        return { status: 'failure', message: 'Email, pseudo ou mot de passe incorrect.' }
      }
      const { salt, passwordHash } = await hashPasswordForStorage(password)
      const reg: StoredEmailUser = {
        id: `email-${Date.now()}`,
        displayName: identifier.trim().split('@')[0],
        salt,
        passwordHash,
      }
      registry[key] = reg
      saveRegistry(registry)
      login({ id: reg.id, email: key, displayName: reg.displayName, provider: 'email' })
      return { status: 'success' }
    },
    [login],
  )

  const requestPasswordReset = useCallback(async (): Promise<PasswordResetRequestResult> => {
    return {
      status: 'error',
      message: 'Réinitialisation indisponible en mode local. Utilise Supabase pour cette fonctionnalité.',
    }
  }, [])

  const completePasswordReset = useCallback(async (): Promise<PasswordResetCompleteResult> => {
    return { status: 'error', message: 'Réinitialisation indisponible en mode local.' }
  }, [])

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string): Promise<SignUpEmailResult> => {
      if (!email.trim() || !password) {
        return { status: 'error', message: 'Email et mot de passe requis.' }
      }
      const key = email.trim().toLowerCase()
      const registry = loadRegistry()
      if (registry[key]) {
        return { status: 'error', message: 'Cet email est déjà utilisé.' }
      }
      const name = (displayName || email.trim().split('@')[0]).trim() || 'Supporteur'
      if (containsBannedWord(name)) {
        return { status: 'error', message: 'Pseudo ou nom d’affichage non autorisé.' }
      }
      const { salt, passwordHash } = await hashPasswordForStorage(password)
      registry[key] = { id: `email-${Date.now()}`, displayName: name, salt, passwordHash }
      saveRegistry(registry)
      login({ id: registry[key].id, email: email.trim(), displayName: name, provider: 'email' })
      return { status: 'signed_in' }
    },
    [login],
  )

  const loginWithOAuthProvider = useCallback(
    async (provider: TalkFootOauthProviderId) => {
      if (provider !== 'google' && provider !== 'apple') return false
      login({
        id: `${provider}-${Date.now()}`,
        email: `${provider}@demo.talkfoot.local`,
        displayName: 'You',
        provider,
      })
      return true
    },
    [login],
  )

  const logout = useCallback(() => {
    void flushCloudBeforeLogout().finally(() => {
      saveStored(null)
      setState((s) => ({ ...s, user: null }))
      window.location.assign('/login')
    })
  }, [])

  const updateProfile = useCallback((displayName: string) => {
    const name = displayName.trim() || 'Supporteur'
    if (containsBannedWord(name)) return
    setState((s) => {
      if (!s.user) return s
      const updated = withAdminFlag({ ...s.user, displayName: name })
      saveStored(updated)
      if (s.user.provider === 'email' && s.user.email) {
        const registry = loadRegistry()
        const key = s.user.email.toLowerCase()
        if (registry[key]) {
          registry[key] = { ...registry[key], displayName: name }
          saveRegistry(registry)
        }
      }
      return { ...s, user: updated }
    })
  }, [])

  const refreshAuthUser = useCallback(async () => {
    const raw = loadStored()
    setState((s) => ({ ...s, user: raw ? withAdminFlag(raw) : null, isReady: true }))
  }, [])

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      const user = loadStored()
      if (!user || user.provider !== 'email' || !user.email) {
        return { ok: false, error: 'Changement de mot de passe réservé aux comptes email.' }
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' }
      }
      const registry = loadRegistry()
      const key = user.email.toLowerCase()
      const reg = registry[key]
      if (!reg) return { ok: false, error: 'Compte introuvable.' }
      const currentOk = await verifyEmailPassword(reg, currentPassword)
      if (!currentOk) return { ok: false, error: 'Mot de passe actuel incorrect.' }
      const { salt, passwordHash } = await hashPasswordForStorage(newPassword)
      registry[key] = { id: reg.id, displayName: reg.displayName, salt, passwordHash }
      saveRegistry(registry)
      return { ok: true }
    },
    [],
  )

  const value: AuthContextValue = {
    ...state,
    clerkSessionId: null,
    login,
    loginWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    completePasswordReset,
    loginWithOAuthProvider,
    logout,
    updateProfile,
    changePassword,
    authNotice,
    clearAuthNotice,
    refreshAuthUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function SupabaseAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, isReady: false })
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  const clearAuthNotice = useCallback(() => setAuthNotice(null), [])

  useEffect(() => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setState({ user: null, isReady: true })
      return
    }

    let cancelled = false
    const hydratedRef = { current: false }
    const restoreDeadline = Date.now() + 4500

    const applySession = async (session: Session | null, opts?: { force?: boolean }) => {
      if (cancelled) return
      const expectingReal = hasPersistedRealSupabaseUser()
      const isAnon = Boolean(session?.user?.is_anonymous)
      if (!opts?.force && expectingReal && (isAnon || !session?.user) && Date.now() < restoreDeadline) {
        return
      }
      if (!opts?.force && expectingReal && isAnon) {
        return
      }
      hydratedRef.current = true
      if (!session?.user) {
        setState({
          user: null,
          isReady: true,
        })
        return
      }
      const mapped = mapSupabaseUser(session.user)
      const cloudAdmin = await isCloudAdminEmail(sb, mapped.email)
      const merged = cloudAdmin ? { ...mapped, isAdmin: true } : mapped
      if (cancelled) return
      setState({
        user: merged,
        isReady: true,
      })
    }

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' && !hydratedRef.current) {
        if (session?.user && !session.user.is_anonymous) void applySession(session)
        return
      }
      if (session?.user?.is_anonymous && hasPersistedRealSupabaseUser()) {
        return
      }
      void applySession(session)
      if (event === 'SIGNED_IN' && session?.user && !session.user.is_anonymous) {
        void logSiteActivity('auth_sign_in', { metadata: { provider: session.user.app_metadata?.provider } })
      }
      if (event === 'SIGNED_OUT') {
        void logSiteActivity('auth_sign_out')
      }
    })

    const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))

    void (async () => {
      const expectingReal = hasPersistedRealSupabaseUser()
      for (let i = 0; i < 12 && !cancelled && !hydratedRef.current; i += 1) {
        const { data: { session } } = await sb.auth.getSession()
        if (cancelled || hydratedRef.current) return
        if (session?.user && !session.user.is_anonymous) {
          await applySession(session)
          return
        }
        if (!expectingReal) {
          await applySession(session)
          return
        }
        await sleep(200)
      }
      if (cancelled || hydratedRef.current) return
      const { data: refreshed } = await sb.auth.refreshSession().catch(() => ({ data: { session: null } }))
      if (cancelled || hydratedRef.current) return
      const session = refreshed.session
      if (session?.user && !session.user.is_anonymous) {
        await applySession(session, { force: true })
        return
      }
      const { data: last } = await sb.auth.getSession()
      if (cancelled || hydratedRef.current) return
      await applySession(
        last.session?.user && !last.session.user.is_anonymous ? last.session : null,
        { force: true },
      )
    })()

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [])

  const refreshAuthUser = useCallback(async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    const {
      data: { user },
    } = await sb.auth.getUser()
    setState((prev) => ({
      ...prev,
      user: user ? mapSupabaseUser(user) : null,
      isReady: true,
    }))
  }, [])

  const login = useCallback((_user: AuthUser) => {
    /* réservé au mode local */
  }, [])

  const loginWithEmail = useCallback(async (identifier: string, password: string): Promise<LoginEmailResult> => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return { status: 'failure', message: 'Supabase non configuré.' }
    setAuthNotice(null)
    const trimmed = identifier.trim()
    if (!trimmed || !password) {
      return { status: 'failure', message: 'Identifiant et mot de passe requis.' }
    }
    const resolvedEmail = await resolveLoginEmail(sb, trimmed)
    if (!resolvedEmail) {
      return { status: 'failure', message: 'Email, pseudo ou mot de passe incorrect.' }
    }
    await signOutAnonymousBeforeRealAuth(sb)
    const { data, error } = await sb.auth.signInWithPassword({ email: resolvedEmail, password })
    if (error || !data.user) {
      resumeAnonymousSignIn()
      if (isEmailNotVerifiedMessage(error?.code, error?.message)) {
        return { status: 'email_not_verified', email: resolvedEmail }
      }
      return { status: 'failure', message: 'Email, pseudo ou mot de passe incorrect.' }
    }
    resumeAnonymousSignIn()
    return { status: 'success' }
  }, [])

  const requestPasswordReset = useCallback(async (identifier: string): Promise<PasswordResetRequestResult> => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return { status: 'error', message: 'Supabase non configuré.' }
    const trimmed = identifier.trim()
    if (!trimmed) {
      return { status: 'error', message: 'Indique ton email ou ton pseudo.' }
    }
    const resolvedEmail = await resolveLoginEmail(sb, trimmed)
    if (!resolvedEmail) {
      // Ne pas révéler si le compte existe.
      return { status: 'sent' }
    }
    const { error } = await sb.auth.resetPasswordForEmail(resolvedEmail, {
      redirectTo: getSupabasePasswordResetRedirectTo(),
    })
    if (error) {
      const msg = /rate limit/i.test(error.message ?? '')
        ? 'Trop de mails envoyés récemment. Réessaie dans une heure.'
        : error.message
      return { status: 'error', message: msg }
    }
    return { status: 'sent' }
  }, [])

  const completePasswordReset = useCallback(async (): Promise<PasswordResetCompleteResult> => {
    return {
      status: 'error',
      message: 'Utilise le lien reçu par email pour choisir un nouveau mot de passe.',
    }
  }, [])

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string): Promise<SignUpEmailResult> => {
      const sb = getSupabaseBrowserClient()
      if (!sb) {
        return { status: 'error', message: 'Supabase non configuré.' }
      }
      setAuthNotice(null)
      const name = sanitizeDisplayNameInput(
        (displayName || email.trim().split('@')[0]).trim() || 'Supporteur',
      )
      const formatErr = validateDisplayNameFormat(name)
      if (formatErr) {
        return { status: 'error', message: formatErr }
      }
      if (containsBannedWord(name)) {
        return { status: 'error', message: 'Pseudo ou nom d’affichage non autorisé.' }
      }
      const availability = await checkDisplayNameAvailabilityCloud(sb, name)
      if (!availability.available) {
        const hint =
          availability.error === 'taken' && availability.suggestions?.length
            ? ` Suggestions : ${availability.suggestions.join(', ')}`
            : ''
        return { status: 'error', message: `${availability.message}${hint}` }
      }
      await signOutAnonymousBeforeRealAuth(sb)
      const { data, error } = await sb.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: availability.displayName },
          // Même logique que OAuth : le mail de confirmation doit renvoyer vers l’URL réelle (Vercel, etc.)
          emailRedirectTo: getSupabaseEmailConfirmRedirectTo(),
        },
      })
      if (error) {
        resumeAnonymousSignIn()
        return { status: 'error', message: error.message }
      }
      if (!data.user) {
        resumeAnonymousSignIn()
        return { status: 'error', message: 'Inscription impossible. Réessaie dans un instant.' }
      }
      if (data.session) {
        return { status: 'signed_in' }
      }
      // Supabase renvoie identities vide si l’email est déjà inscrit (sans erreur explicite).
      if (!data.user.identities?.length) {
        return {
          status: 'error',
          message:
            'Cet email est peut-être déjà utilisé. Connecte-toi ou utilise la réinitialisation du mot de passe si besoin.',
        }
      }
      setAuthNotice(
        'Compte créé : un lien de confirmation vient d’être envoyé par email. Ouvre ta boîte mail pour activer ton compte.',
      )
      return { status: 'confirm_email', email: email.trim() }
    },
    [],
  )

  const loginWithOAuthProvider = useCallback(async (provider: TalkFootOauthProviderId): Promise<boolean> => {
    if (provider !== 'google' && provider !== 'apple') return false
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setAuthNotice('Supabase non configuré (VITE_SUPABASE_URL / ANON_KEY).')
      return false
    }
    setAuthNotice(null)
    await signOutAnonymousBeforeRealAuth(sb)
    if (Capacitor.isNativePlatform() && provider === 'google') {
      try {
        await signInGoogleWithIdToken(sb)
        resumeAnonymousSignIn()
        return true
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Connexion Google impossible.'
        if (/cancel|annul/i.test(msg)) {
          resumeAnonymousSignIn()
          setAuthNotice('Connexion Google annulée.')
          return false
        }
        const missingIosClient =
          Capacitor.getPlatform() === 'ios' &&
          (msg === 'google_ios_client_missing' || /google_ios_client_missing/i.test(msg))
        if (Capacitor.getPlatform() === 'ios' && !missingIosClient) {
          resumeAnonymousSignIn()
          setAuthNotice(msg)
          return false
        }
        if (!missingIosClient) setAuthNotice(msg)
        /* Android : Custom Tabs. iOS sans client natif : Safari plein écran + deep link. */
      }
    }
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios' && provider === 'apple') {
      try {
        const { signInAppleWithIdToken } = await import('../lib/auth/appleNative')
        await signInAppleWithIdToken(sb)
        resumeAnonymousSignIn()
        return true
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Connexion Apple impossible.'
        resumeAnonymousSignIn()
        if (/cancel|annul|1001/i.test(msg)) {
          setAuthNotice('Connexion Apple annulée.')
          return false
        }
        if (/provider is not enabled|unsupported provider/i.test(msg)) {
          setAuthNotice(
            'La connexion Apple n’est pas encore activée. Réessaie plus tard, ou connecte-toi avec Google ou ton email.',
          )
          return false
        }
        setAuthNotice(msg)
        return false
      }
    }
    const providerOn = await isSupabaseOAuthProviderEnabled(provider)
    if (providerOn === false) {
      resumeAnonymousSignIn()
      setAuthNotice(
        provider === 'apple'
          ? 'La connexion Apple n’est pas encore activée. Réessaie plus tard, ou connecte-toi avec Google ou ton email.'
          : 'La connexion Google n’est pas encore activée. Réessaie plus tard, ou connecte-toi avec ton email.',
      )
      return false
    }
    const redirectTo = getSupabaseOAuthRedirectTo()
    const { data, error } = await sb.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        skipBrowserRedirect: Capacitor.isNativePlatform(),
        queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
      },
    })
    if (error) {
      resumeAnonymousSignIn()
      setAuthNotice(
        /provider is not enabled|unsupported provider/i.test(error.message)
          ? provider === 'apple'
            ? 'La connexion Apple n’est pas encore activée. Réessaie plus tard, ou connecte-toi avec Google ou ton email.'
            : 'La connexion Google n’est pas encore activée. Réessaie plus tard, ou connecte-toi avec ton email.'
          : error.message,
      )
      return false
    }
    if (Capacitor.isNativePlatform() && data?.url) {
      try {
        await openExternalUrl(data.url)
      } catch (err) {
        resumeAnonymousSignIn()
        setAuthNotice(
          err instanceof Error ? err.message : `Impossible d’ouvrir la connexion ${provider}.`,
        )
        return false
      }
    }
    return true
  }, [])

  const logout = useCallback(async () => {
    await flushCloudBeforeLogout()
    invalidateSupabaseChatSessionCache()
    setState((s) => ({ ...s, user: null }))
    const sb = getSupabaseBrowserClient()
    await sb?.auth.signOut({ scope: 'local' }).catch(() => undefined)
    await sb?.auth.signOut().catch(() => undefined)
    window.location.assign('/login')
  }, [])

  const updateProfile = useCallback((displayName: string) => {
    const name = displayName.trim() || 'Supporteur'
    if (containsBannedWord(name)) return
    void (async () => {
      const sb = getSupabaseBrowserClient()
      if (!sb) return
      const { data: u } = await sb.auth.getUser()
      if (!u.user) return
      await sb.auth.updateUser({ data: { display_name: name } })
      await sb.from('profiles').update({ display_name: name }).eq('id', u.user.id)
      setState((s) => (s.user ? { ...s, user: withAdminFlag({ ...s.user, displayName: name }) } : s))
    })()
  }, [])

  const changePassword = useCallback(
    async (_currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (newPassword.length < 6) {
        return { ok: false, error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' }
      }
      const sb = getSupabaseBrowserClient()
      if (!sb) return { ok: false, error: 'Client indisponible.' }
      const { error } = await sb.auth.updateUser({ password: newPassword })
      if (error) return { ok: false, error: error.message }
      return { ok: true }
    },
    [],
  )

  const value: AuthContextValue = {
    ...state,
    clerkSessionId: null,
    login,
    loginWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    completePasswordReset,
    loginWithOAuthProvider,
    logout,
    updateProfile,
    changePassword,
    authNotice,
    clearAuthNotice,
    refreshAuthUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function clerkAuthProviderErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'errors' in err) {
    const first = (err as { errors?: { longMessage?: string; message?: string }[] }).errors?.[0]
    return first?.longMessage || first?.message || fallback
  }
  if (err instanceof Error && err.message.trim()) return err.message
  return fallback
}

function isEmailNotVerifiedMessage(code?: string | null, message?: string | null): boolean {
  const c = (code ?? '').toLowerCase()
  const m = (message ?? '').toLowerCase()
  return (
    c === 'email_not_confirmed' ||
    m.includes('email not confirmed') ||
    m.includes('not verified') ||
    m.includes('email address is not verified') ||
    (m.includes('confirm') && m.includes('email'))
  )
}

function ClerkAuthProvider({ children }: { children: ReactNode }) {
  const { user, isLoaded: userLoaded } = useUser()
  const { isSignedIn, userId, isLoaded: clerkAuthLoaded } = useClerkAuth()
  const { session } = useSession()
  const clerk = useClerk()
  const { isLoaded: signInLoaded, signIn, setActive: setSignInActive } = useSignIn()
  const { isLoaded: signUpLoaded, signUp, setActive: setSignUpActive } = useSignUp()
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  const [forceSignedOut, setForceSignedOut] = useState(false)
  const clearAuthNotice = useCallback(() => setAuthNotice(null), [])
  const stableUserRef = useRef<AuthUser | null>(null)
  const clerkSessionIdRef = useRef<string | null>(session?.id ?? null)
  const isLoaded = clerkAuthLoaded && userLoaded && signInLoaded && signUpLoaded

  useEffect(() => {
    if (isSignedIn && userId) setForceSignedOut(false)
  }, [isSignedIn, userId])

  if (session?.id) {
    clerkSessionIdRef.current = session.id
  } else if (!userId && isLoaded && !session) {
    clerkSessionIdRef.current = null
  }

  const clerkSessionId = session?.id ?? (userId ? clerkSessionIdRef.current : null)

  const mappedUser: AuthUser | null = useMemo(() => {
    if (forceSignedOut || (isLoaded && !isSignedIn)) {
      stableUserRef.current = null
      return null
    }

    if (!userId) {
      if (isLoaded) stableUserRef.current = null
      return null
    }

    if (user) {
      const googleAccount = user.externalAccounts?.find((a) => a.provider === 'google')
      const next = withAdminFlag({
        id: user.id,
        email: user.primaryEmailAddress?.emailAddress,
        displayName: pickHumanDisplayName(
          user.fullName,
          [user.firstName, user.lastName].filter(Boolean).join(' '),
          [googleAccount?.firstName, googleAccount?.lastName].filter(Boolean).join(' '),
          user.username,
          user.primaryEmailAddress?.emailAddress?.split('@')[0],
        ),
        provider: user.externalAccounts?.some((a) => a.provider === 'google') ? 'google' : 'email',
        avatarUrl: user.imageUrl,
      })
      stableUserRef.current = next
      return next
    }

    if (stableUserRef.current?.id === userId) {
      return stableUserRef.current
    }

    const fallback = withAdminFlag({
      id: userId,
      displayName: 'Supporteur',
      provider: 'email',
    })
    stableUserRef.current = fallback
    return fallback
  }, [user, isSignedIn, userId, isLoaded, session?.id, forceSignedOut])

  const login = useCallback((_user: AuthUser) => {
    /* géré par Clerk */
  }, [])

  const loginWithEmail = useCallback(
    async (identifier: string, password: string): Promise<LoginEmailResult> => {
      if (!signIn) return { status: 'failure', message: 'Connexion indisponible.' }
      setAuthNotice(null)
      const trimmed = identifier.trim()
      try {
        const result = await signIn.create({ identifier: trimmed, password })
        if (result.status === 'complete' && result.createdSessionId) {
          await setSignInActive({ session: result.createdSessionId })
          return { status: 'success' }
        }
        return { status: 'failure', message: 'Connexion impossible. Vérifie ton identifiant et ton mot de passe.' }
      } catch (err) {
        const message = clerkAuthProviderErrorMessage(err, 'Email, pseudo ou mot de passe incorrect.')
        if (isEmailNotVerifiedMessage(null, message)) {
          return { status: 'email_not_verified', email: trimmed }
        }
        const lowered = message.toLowerCase()
        const hint =
          /password|mot de passe|incorrect|invalid/i.test(lowered) && /oauth|google|external|strategy/i.test(lowered)
            ? message
            : /couldn't find|not found|couldn't find your account/i.test(lowered)
              ? message
              : 'Email, pseudo ou mot de passe incorrect. Si tu viens de réinitialiser : utilise le code du mail dans « mot de passe oublié », pas seulement un nouveau mot de passe sur une autre page. Compte Google : connecte-toi avec Google.'
        setAuthNotice(hint)
        return { status: 'failure', message: hint }
      }
    },
    [signIn, setSignInActive],
  )

  const requestPasswordReset = useCallback(
    async (identifier: string): Promise<PasswordResetRequestResult> => {
      if (!signIn) return { status: 'error', message: 'Réinitialisation indisponible.' }
      const trimmed = identifier.trim()
      if (!trimmed) return { status: 'error', message: 'Indique ton email ou ton pseudo.' }
      try {
        await signIn.create({
          strategy: 'reset_password_email_code',
          identifier: trimmed,
        })
        return { status: 'sent' }
      } catch (err) {
        return {
          status: 'error',
          message: clerkAuthProviderErrorMessage(err, 'Impossible d’envoyer le mail de réinitialisation.'),
        }
      }
    },
    [signIn],
  )

  const completePasswordReset = useCallback(
    async (identifier: string, code: string, newPassword: string): Promise<PasswordResetCompleteResult> => {
      if (!signIn) return { status: 'error', message: 'Réinitialisation indisponible.' }
      const trimmedCode = code.trim()
      if (!identifier.trim()) return { status: 'error', message: 'Indique ton email ou ton pseudo.' }
      if (!trimmedCode) return { status: 'error', message: 'Indique le code reçu par email.' }
      if (newPassword.length < 8) {
        return { status: 'error', message: 'Le mot de passe doit contenir au moins 8 caractères.' }
      }
      try {
        if (signIn.status !== 'needs_new_password') {
          await signIn.attemptFirstFactor({
            strategy: 'reset_password_email_code',
            code: trimmedCode,
          })
        }
        const result = await signIn.resetPassword({ password: newPassword })
        if (result.status === 'complete' && result.createdSessionId) {
          await setSignInActive({ session: result.createdSessionId })
          return { status: 'success' }
        }
        return {
          status: 'error',
          message: 'Impossible d’enregistrer le mot de passe. Vérifie le code et réessaie.',
        }
      } catch (err) {
        return {
          status: 'error',
          message: clerkAuthProviderErrorMessage(err, 'Code invalide ou mot de passe refusé.'),
        }
      }
    },
    [signIn, setSignInActive],
  )

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string): Promise<SignUpEmailResult> => {
      if (!signUp) {
        return { status: 'error', message: 'Inscription indisponible, réessaie dans un instant.' }
      }
      setAuthNotice(null)
      const name = (displayName || email.trim().split('@')[0]).trim() || 'Supporteur'
      try {
        await signUp.create({
          emailAddress: email.trim(),
          password,
          firstName: name,
        })
        if (signUp.status === 'complete' && signUp.createdSessionId) {
          await setSignUpActive({ session: signUp.createdSessionId })
          return { status: 'signed_in' }
        }
        if (signUp.unverifiedFields?.includes('email_address')) {
          const base = window.location.origin + (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '')
          await signUp.prepareEmailAddressVerification({
            strategy: 'email_link',
            redirectUrl: `${base}/login`,
          })
        }
        setAuthNotice(
          'Compte créé : un lien de confirmation vient d’être envoyé par email. Ouvre ta boîte mail pour activer ton compte.',
        )
        return { status: 'confirm_email', email: email.trim() }
      } catch (err) {
        return {
          status: 'error',
          message: clerkAuthProviderErrorMessage(err, 'Inscription impossible. Réessaie avec un autre email.'),
        }
      }
    },
    [signUp, setSignUpActive],
  )

  const loginWithOAuthProvider = useCallback(
    async (provider: TalkFootOauthProviderId): Promise<boolean> => {
      if (provider !== 'google' && provider !== 'apple') return false
      const next = new URLSearchParams(window.location.search).get('next') || '/'
      const fallback = next.startsWith('/') ? next : '/'
      setAuthNotice(null)
      if (signIn) {
        try {
          await signIn.authenticateWithRedirect({
            strategy: provider === 'apple' ? 'oauth_apple' : 'oauth_google',
            redirectUrl: getClerkOAuthRedirectUrl(),
            redirectUrlComplete: getClerkOAuthCompleteUrl(fallback),
          })
          return true
        } catch {
          /* repli Clerk hébergé */
        }
      }
      if (Capacitor.isNativePlatform()) {
        // Hosted Clerk dans le navigateur système (Google refuse souvent la WebView).
        const complete = encodeURIComponent(getClerkOAuthCompleteUrl(fallback))
        await openExternalUrl(`https://accounts.clerk.com/sign-in?redirect_url=${complete}`)
        return true
      }
      await clerk.redirectToSignIn({ signInFallbackRedirectUrl: fallback })
      return true
    },
    [clerk, signIn],
  )

  const logout = useCallback(async () => {
    await flushCloudBeforeLogout()
    setForceSignedOut(true)
    stableUserRef.current = null
    clerkSessionIdRef.current = null
    invalidateSupabaseChatSessionCache()
    const sb = getSupabaseBrowserClient()
    await sb?.auth.signOut({ scope: 'local' }).catch(() => undefined)
    await sb?.auth.signOut().catch(() => undefined)
    saveStored(null)
    try {
      await clerk.signOut({ redirectUrl: '/login' })
    } catch {
      await clerk.signOut()
    }
    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login')
    }
  }, [clerk])

  const updateProfile = useCallback(
    (displayName: string) => {
      const name = displayName.trim()
      if (!name || !user) return
      void user.update({ firstName: name, lastName: '', username: name })
    },
    [user],
  )

  const changePassword = useCallback(
    async (_currentPassword: string, _newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      return { ok: false, error: 'Gestion du mot de passe via Clerk Dashboard.' }
    },
    [],
  )

  const refreshAuthUser = useCallback(async () => {
    await clerk.user?.reload()
  }, [clerk.user])

  const value: AuthContextValue = {
    user: mappedUser,
    isReady: isLoaded,
    clerkSessionId,
    login,
    loginWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    completePasswordReset,
    loginWithOAuthProvider,
    logout,
    updateProfile,
    changePassword,
    authNotice,
    clearAuthNotice,
    refreshAuthUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function AuthProvider({ children }: { children: ReactNode }) {
  if (isClerkAuthConfigured()) {
    return <ClerkAuthProvider>{children}</ClerkAuthProvider>
  }
  if (isSupabaseConfigured()) {
    return <SupabaseAuthProvider>{children}</SupabaseAuthProvider>
  }
  if (import.meta.env.PROD) {
    return <MissingCloudScreen />
  }
  return <LocalAuthProvider>{children}</LocalAuthProvider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
