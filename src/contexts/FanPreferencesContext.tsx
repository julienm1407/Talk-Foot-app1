import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLocalStorageState } from '../hooks/useLocalStorage'
import {
  DEMO_FAN_ONBOARDING_EVERY_LOGIN,
  PENDING_FAN_ONBOARDING_KEY,
} from '../constants/fanSession'
import type {
  FanPreferencesStoredShape,
  FavoritePlayerFollow,
  MatchAlertKind,
  MatchAlertPrefs,
} from '../types/fanPreferences'
import { DEFAULT_MATCH_ALERT_PREFS } from '../types/fanPreferences'
import { useOptionalCloudUserState } from './CloudUserStateContext'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import { useAuth } from './AuthContext'
import { normalizeFavoriteClubIds, writeFanPreferencesBackup } from '../utils/fanPreferencesBackup'

export type { FanPreferencesStoredShape }

const STORAGE_KEY = 'talkfoot.fanPreferences.v1'
const MAX_FAVORITE_CLUBS = 3
const MAX_FAVORITE_NATIONS = 5
const MAX_FAVORITE_MATCHES = 24
const MAX_FAVORITE_PLAYERS = 12

type StoredShape = FanPreferencesStoredShape

function normalizeClubIds(stored: StoredShape): string[] {
  return normalizeFavoriteClubIds(stored)
}

function normalizeNationIsos(stored: StoredShape): string[] {
  const raw = stored.favoriteNationIsos
  if (!Array.isArray(raw)) return []
  return [
    ...new Set(
      raw.filter((v): v is string => typeof v === 'string' && v.length > 0).map((v) => v.toUpperCase()),
    ),
  ].slice(0, MAX_FAVORITE_NATIONS)
}

export type FanPreferencesState = {
  favoriteLeagueId: string | null
  /** Premier club (rétrocompat & teinte maillot) */
  favoriteClubId: string | null
  /** Jusqu’à 3 clubs dans la ligue favorite */
  favoriteClubIds: string[]
  /** Sélections nationales suivies (ISO-3) */
  favoriteNationIsos: string[]
  favoriteMatchIds: string[]
  favoritePlayers: FavoritePlayerFollow[]
  /** Onboarding terminé dès qu’une ligue favorite est choisie (clubs optionnels) */
  preferencesComplete: boolean
  hideRivalSalons: boolean
  virageMode: boolean
  kickoffAlertsEnabled: boolean
  pronoResultAlertsEnabled: boolean
  favoriteMatchAlertPrefs: Record<string, MatchAlertPrefs>
}

type FanPreferencesContextValue = FanPreferencesState & {
  setFavoriteLeagueId: (id: string | null) => void
  setFavoriteClubId: (id: string | null) => void
  setFavoriteClubIds: (ids: string[]) => void
  setFavoriteNationIsos: (isos: string[]) => void
  toggleFavoriteNation: (iso: string) => void
  isNationFavorite: (iso: string) => boolean
  maxFavoriteNations: number
  toggleFavoriteMatch: (matchId: string) => void
  isMatchFavorite: (matchId: string) => boolean
  matchAlertPrefs: (matchId: string) => Record<MatchAlertKind, boolean>
  setMatchAlertPref: (matchId: string, key: MatchAlertKind, value: boolean) => void
  toggleFavoritePlayer: (player: FavoritePlayerFollow, currentMatchId?: string) => void
  isPlayerFavorite: (playerId: number) => boolean
  maxFavoriteMatches: number
  maxFavoritePlayers: number
  setHideRivalSalons: (v: boolean) => void
  setVirageMode: (v: boolean) => void
  setKickoffAlertsEnabled: (v: boolean) => void
  setPronoResultAlertsEnabled: (v: boolean) => void
  completeOnboarding: (leagueId: string, clubIds: string[]) => void
  resetPreferences: () => void
  openOnboarding: () => void
  onboardingOpen: boolean
  closeOnboarding: () => void
}

const FanPreferencesContext = createContext<FanPreferencesContextValue | null>(null)

export function FanPreferencesProvider({ children }: { children: React.ReactNode }) {
  const cloud = useOptionalCloudUserState()
  const { user } = useAuth()
  const persistLocal = !isSupabaseConfigured()
  const [localStored, setLocalStored] = useLocalStorageState<StoredShape>(
    STORAGE_KEY,
    {},
    (p) => p !== null && typeof p === 'object' && !Array.isArray(p),
    { persist: persistLocal },
  )
  const stored = cloud !== undefined ? cloud.app.fanPreferences : localStored
  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const offeredOnboardingForUser = useRef<string | null>(null)

  const state: FanPreferencesState = useMemo(() => {
    const favoriteClubIds = normalizeClubIds(stored)
    const favoriteClubId = favoriteClubIds[0] ?? null
    return {
      favoriteLeagueId: stored.favoriteLeagueId ?? null,
      favoriteClubId,
      favoriteClubIds,
      favoriteNationIsos: normalizeNationIsos(stored),
      favoriteMatchIds: Array.isArray(stored.favoriteMatchIds)
        ? [...new Set(stored.favoriteMatchIds.filter(Boolean))].slice(0, MAX_FAVORITE_MATCHES)
        : [],
      favoritePlayers: Array.isArray(stored.favoritePlayers)
        ? stored.favoritePlayers
            .filter(
              (p): p is FavoritePlayerFollow =>
                Boolean(p) &&
                typeof p.playerId === 'number' &&
                p.playerId > 0 &&
                typeof p.name === 'string' &&
                typeof p.teamId === 'string' &&
                p.teamId.length > 0,
            )
            .slice(0, MAX_FAVORITE_PLAYERS)
        : [],
      preferencesComplete:
        stored.preferencesComplete === true ||
        Boolean(stored.favoriteLeagueId) ||
        Boolean(user && !user.isAnonymous && cloud && !cloud.syncReady),
      hideRivalSalons: stored.hideRivalSalons ?? false,
      virageMode: stored.virageMode ?? false,
      kickoffAlertsEnabled: stored.kickoffAlertsEnabled ?? false,
      pronoResultAlertsEnabled: stored.pronoResultAlertsEnabled ?? false,
      favoriteMatchAlertPrefs:
        stored.favoriteMatchAlertPrefs && typeof stored.favoriteMatchAlertPrefs === 'object'
          ? stored.favoriteMatchAlertPrefs
          : {},
    }
  }, [stored, user, cloud])

  /**
   * Jamais de modal ligue au boot / à la reconnexion.
   * Un compte existant doit arriver directement sur l’app ; ligue/clubs = profil.
   */
  useEffect(() => {
    if (!user || user.isAnonymous) {
      setOnboardingOpen(false)
      offeredOnboardingForUser.current = null
      return
    }
    try {
      sessionStorage.removeItem(PENDING_FAN_ONBOARDING_KEY)
    } catch {
      /* ignore */
    }
    if (!DEMO_FAN_ONBOARDING_EVERY_LOGIN) {
      setOnboardingOpen(false)
    }
  }, [user, user?.isAnonymous])

  const patch = useCallback(
    (p: Partial<StoredShape>) => {
      const mergeInto = (prev: StoredShape): StoredShape => {
        const next = { ...prev, ...p }
        if (next.favoriteClubIds !== undefined) {
          const ids = [...new Set((next.favoriteClubIds ?? []).filter(Boolean))].slice(
            0,
            MAX_FAVORITE_CLUBS,
          )
          next.favoriteClubIds = ids
          next.favoriteClubId = ids[0] ?? null
          next.favoriteClubsUpdatedAt = Date.now()
        } else if (next.favoriteClubId !== undefined && next.favoriteClubIds === undefined) {
          const id = next.favoriteClubId
          next.favoriteClubIds = id ? [id] : []
        }
        if (next.favoriteNationIsos !== undefined) {
          next.favoriteNationIsos = [
            ...new Set(
              (next.favoriteNationIsos ?? [])
                .filter((v): v is string => typeof v === 'string' && v.length > 0)
                .map((v) => v.toUpperCase()),
            ),
          ].slice(0, MAX_FAVORITE_NATIONS)
        }
        if (next.favoriteMatchIds !== undefined) {
          next.favoriteMatchIds = [...new Set((next.favoriteMatchIds ?? []).filter(Boolean))].slice(
            0,
            MAX_FAVORITE_MATCHES,
          )
        }
        if (next.favoritePlayers !== undefined) {
          const seen = new Set<number>()
          const players: FavoritePlayerFollow[] = []
          for (const p of next.favoritePlayers ?? []) {
            if (!p || seen.has(p.playerId)) continue
            seen.add(p.playerId)
            players.push(p)
            if (players.length >= MAX_FAVORITE_PLAYERS) break
          }
          next.favoritePlayers = players
        }
        return next
      }
      if (cloud) {
        cloud.patchFanPreferences(mergeInto(cloud.app.fanPreferences))
      } else {
        setLocalStored((prev) => mergeInto(prev))
      }
    },
    [cloud, setLocalStored],
  )

  const setFavoriteLeagueId = useCallback(
    (id: string | null) => patch({ favoriteLeagueId: id }),
    [patch],
  )
  const setFavoriteClubId = useCallback(
    (id: string | null) => patch({ favoriteClubId: id, favoriteClubIds: id ? [id] : [] }),
    [patch],
  )
  const setFavoriteClubIds = useCallback(
    (ids: string[]) =>
      patch({
        favoriteClubIds: [...new Set(ids.filter(Boolean))].slice(0, MAX_FAVORITE_CLUBS),
      }),
    [patch],
  )
  const setFavoriteNationIsos = useCallback(
    (isos: string[]) =>
      patch({
        favoriteNationIsos: isos
          .map((v) => v.toUpperCase())
          .filter((v): v is string => typeof v === 'string' && v.length > 0),
      }),
    [patch],
  )
  const toggleFavoriteNation = useCallback(
    (iso: string) => {
      const code = iso.toUpperCase()
      const current = state.favoriteNationIsos
      const exists = current.includes(code)
      const next = exists ? current.filter((c) => c !== code) : [code, ...current]
      patch({ favoriteNationIsos: next.slice(0, MAX_FAVORITE_NATIONS) })
    },
    [patch, state.favoriteNationIsos],
  )
  const isNationFavorite = useCallback(
    (iso: string) => state.favoriteNationIsos.includes(iso.toUpperCase()),
    [state.favoriteNationIsos],
  )
  const toggleFavoriteMatch = useCallback(
    (matchId: string) => {
      const id = matchId.trim()
      if (!id) return
      const current = state.favoriteMatchIds
      const exists = current.includes(id)
      const favoriteMatchIds = exists ? current.filter((x) => x !== id) : [id, ...current]
      const favoriteMatchAlertPrefs = { ...state.favoriteMatchAlertPrefs }
      if (exists) delete favoriteMatchAlertPrefs[id]
      else if (!favoriteMatchAlertPrefs[id]) favoriteMatchAlertPrefs[id] = { ...DEFAULT_MATCH_ALERT_PREFS }
      patch({
        favoriteMatchIds,
        favoriteMatchAlertPrefs,
      })
    },
    [patch, state.favoriteMatchIds, state.favoriteMatchAlertPrefs, state.kickoffAlertsEnabled],
  )
  const isMatchFavorite = useCallback(
    (matchId: string) => state.favoriteMatchIds.includes(matchId),
    [state.favoriteMatchIds],
  )
  const matchAlertPrefs = useCallback(
    (matchId: string): Record<MatchAlertKind, boolean> => ({
      ...DEFAULT_MATCH_ALERT_PREFS,
      ...(state.favoriteMatchAlertPrefs[matchId] ?? {}),
    }),
    [state.favoriteMatchAlertPrefs],
  )
  const alertPrefsRef = useRef(state.favoriteMatchAlertPrefs)
  alertPrefsRef.current = state.favoriteMatchAlertPrefs
  const setMatchAlertPref = useCallback(
    (matchId: string, key: MatchAlertKind, value: boolean) => {
      const prev = alertPrefsRef.current
      const next = {
        ...prev,
        [matchId]: {
          ...DEFAULT_MATCH_ALERT_PREFS,
          ...(prev[matchId] ?? {}),
          [key]: value,
        },
      }
      alertPrefsRef.current = next
      patch({ favoriteMatchAlertPrefs: next })
    },
    [patch],
  )
  const toggleFavoritePlayer = useCallback(
    (player: FavoritePlayerFollow, currentMatchId?: string) => {
      const current = state.favoritePlayers
      const exists = current.some((p) => p.playerId === player.playerId)
      const favoritePlayers = exists
        ? current.filter((p) => p.playerId !== player.playerId)
        : [player, ...current]
      const favoriteMatchIds =
        !exists && currentMatchId && !state.favoriteMatchIds.includes(currentMatchId)
          ? [currentMatchId, ...state.favoriteMatchIds]
          : state.favoriteMatchIds
      const favoriteMatchAlertPrefs = { ...state.favoriteMatchAlertPrefs }
      if (
        !exists &&
        currentMatchId &&
        !favoriteMatchAlertPrefs[currentMatchId]
      ) {
        favoriteMatchAlertPrefs[currentMatchId] = { ...DEFAULT_MATCH_ALERT_PREFS }
      }
      patch({
        favoritePlayers,
        favoriteMatchIds,
        favoriteMatchAlertPrefs,
      })
    },
    [patch, state.favoritePlayers, state.favoriteMatchIds, state.favoriteMatchAlertPrefs, state.kickoffAlertsEnabled],
  )
  const isPlayerFavorite = useCallback(
    (playerId: number) => state.favoritePlayers.some((p) => p.playerId === playerId),
    [state.favoritePlayers],
  )
  const setHideRivalSalons = useCallback(
    (v: boolean) => patch({ hideRivalSalons: v }),
    [patch],
  )
  const setPronoResultAlertsEnabled = useCallback(
    (v: boolean) => patch({ pronoResultAlertsEnabled: v }),
    [patch],
  )
  const setVirageMode = useCallback((v: boolean) => patch({ virageMode: v }), [patch])
  const setKickoffAlertsEnabled = useCallback(
    (v: boolean) =>
      patch({
        kickoffAlertsEnabled: v,
        ...(v && stored.pronoResultAlertsEnabled == null ? { pronoResultAlertsEnabled: true } : {}),
      }),
    [patch, stored.pronoResultAlertsEnabled],
  )

  const completeOnboarding = useCallback(
    (leagueId: string, clubIds: string[]) => {
      const ids = [...new Set(clubIds.filter(Boolean))].slice(0, MAX_FAVORITE_CLUBS)
      patch({
        favoriteLeagueId: leagueId,
        favoriteClubIds: ids,
        favoriteClubId: ids[0] ?? null,
        preferencesComplete: true,
      })
      setOnboardingOpen(false)
    },
    [patch],
  )

  const resetPreferences = useCallback(() => {
    const wiped: StoredShape = {
      favoriteClubIds: [],
      favoriteClubId: null,
      favoriteClubsUpdatedAt: Date.now(),
      preferencesComplete: false,
    }
    if (cloud) {
      cloud.patchApp((prev) => ({ ...prev, fanPreferences: wiped }))
      if (user?.id) writeFanPreferencesBackup(user.id, wiped)
      cloud.setOnboardingComplete(false)
    } else {
      setLocalStored(wiped)
    }
    setOnboardingOpen(true)
  }, [cloud, setLocalStored, user?.id])

  const openOnboarding = useCallback(() => setOnboardingOpen(true), [])
  const closeOnboarding = useCallback(() => {
    setOnboardingOpen(false)
    if (user && !user.isAnonymous && !state.preferencesComplete) {
      patch({ preferencesComplete: true })
    }
  }, [patch, state.preferencesComplete, user])

  const value = useMemo(
    () => ({
      ...state,
      setFavoriteLeagueId,
      setFavoriteClubId,
      setFavoriteClubIds,
      setFavoriteNationIsos,
      toggleFavoriteNation,
      isNationFavorite,
      maxFavoriteNations: MAX_FAVORITE_NATIONS,
      toggleFavoriteMatch,
      isMatchFavorite,
      matchAlertPrefs,
      setMatchAlertPref,
      toggleFavoritePlayer,
      isPlayerFavorite,
      maxFavoriteMatches: MAX_FAVORITE_MATCHES,
      maxFavoritePlayers: MAX_FAVORITE_PLAYERS,
      setHideRivalSalons,
      setVirageMode,
      setKickoffAlertsEnabled,
      setPronoResultAlertsEnabled,
      completeOnboarding,
      resetPreferences,
      openOnboarding,
      closeOnboarding,
      onboardingOpen,
    }),
    [
      state,
      setFavoriteLeagueId,
      setFavoriteClubId,
      setFavoriteClubIds,
      setFavoriteNationIsos,
      toggleFavoriteNation,
      isNationFavorite,
      toggleFavoriteMatch,
      isMatchFavorite,
      matchAlertPrefs,
      setMatchAlertPref,
      toggleFavoritePlayer,
      isPlayerFavorite,
      setHideRivalSalons,
      setVirageMode,
      setKickoffAlertsEnabled,
      setPronoResultAlertsEnabled,
      completeOnboarding,
      resetPreferences,
      openOnboarding,
      closeOnboarding,
      onboardingOpen,
    ],
  )

  return (
    <FanPreferencesContext.Provider value={value}>{children}</FanPreferencesContext.Provider>
  )
}

export function useFanPreferences() {
  const ctx = useContext(FanPreferencesContext)
  if (!ctx) throw new Error('useFanPreferences must be used within FanPreferencesProvider')
  return ctx
}
