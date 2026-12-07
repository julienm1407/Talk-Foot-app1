import type { FanPreferencesStoredShape, FavoritePlayerFollow } from '../types/fanPreferences'

const MAX_FAVORITE_CLUBS = 3
const MAX_FAVORITE_NATIONS = 5
const MAX_FAVORITE_MATCHES = 24
const MAX_FAVORITE_PLAYERS = 12

function storageKey(userId: string): string {
  return `talkfoot.fanPreferences.backup.v1.${userId.trim()}`
}

export function normalizeFavoriteClubIds(stored: FanPreferencesStoredShape): string[] {
  if (Array.isArray(stored.favoriteClubIds)) {
    return [...new Set(stored.favoriteClubIds.filter(Boolean))].slice(0, MAX_FAVORITE_CLUBS)
  }
  if (stored.favoriteClubId) return [stored.favoriteClubId]
  return []
}

function hasExplicitClubSelection(stored: FanPreferencesStoredShape): boolean {
  return Array.isArray(stored.favoriteClubIds) || stored.favoriteClubId !== undefined
}

function clubsUpdatedAt(stored: FanPreferencesStoredShape): number {
  const n = stored.favoriteClubsUpdatedAt
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0
}

function pickClubIds(
  left: FanPreferencesStoredShape,
  right: FanPreferencesStoredShape,
): { ids: string[]; updatedAt?: number } {
  const lHas = hasExplicitClubSelection(left)
  const rHas = hasExplicitClubSelection(right)
  if (lHas && rHas) {
    const lAt = clubsUpdatedAt(left)
    const rAt = clubsUpdatedAt(right)
    if (rAt > lAt) return { ids: normalizeFavoriteClubIds(right), updatedAt: rAt }
    return { ids: normalizeFavoriteClubIds(left), updatedAt: lAt || undefined }
  }
  if (lHas) {
    const lAt = clubsUpdatedAt(left)
    return { ids: normalizeFavoriteClubIds(left), updatedAt: lAt || undefined }
  }
  if (rHas) {
    const rAt = clubsUpdatedAt(right)
    return { ids: normalizeFavoriteClubIds(right), updatedAt: rAt || undefined }
  }
  return { ids: [] }
}

function normalizeNationIsos(stored: FanPreferencesStoredShape): string[] {
  const raw = stored.favoriteNationIsos
  if (!Array.isArray(raw)) return []
  return [
    ...new Set(
      raw
        .filter((v): v is string => typeof v === 'string' && v.length > 0)
        .map((v) => v.toUpperCase()),
    ),
  ].slice(0, MAX_FAVORITE_NATIONS)
}

export function normalizeFavoriteMatchIds(stored: FanPreferencesStoredShape): string[] {
  const raw = stored.favoriteMatchIds
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((v): v is string => typeof v === 'string' && v.length > 0))].slice(
    0,
    MAX_FAVORITE_MATCHES,
  )
}

export function normalizeFavoritePlayers(stored: FanPreferencesStoredShape): FavoritePlayerFollow[] {
  const raw = stored.favoritePlayers
  if (!Array.isArray(raw)) return []
  const out: FavoritePlayerFollow[] = []
  const seen = new Set<number>()
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const playerId = Number(row.playerId)
    const name = String(row.name ?? '').trim()
    const teamId = String(row.teamId ?? '').trim()
    if (!Number.isFinite(playerId) || playerId <= 0 || !name || !teamId) continue
    if (seen.has(playerId)) continue
    seen.add(playerId)
    out.push({ playerId, name, teamId })
    if (out.length >= MAX_FAVORITE_PLAYERS) break
  }
  return out
}

/**
 * Ligue : ne pas écraser une ligue choisie par un blob vide.
 * Clubs : jamais d’union — un retrait (3→1 ou 1→0) doit rester un retrait.
 * En cas de conflit cloud/local, le plus récent (`favoriteClubsUpdatedAt`) gagne.
 */
export function mergeFanPreferencesKeepFilled(
  a: FanPreferencesStoredShape | undefined | null,
  b: FanPreferencesStoredShape | undefined | null,
): FanPreferencesStoredShape {
  const left = a ?? {}
  const right = b ?? {}
  const pickedClubs = pickClubIds(left, right)
  const clubs = pickedClubs.ids
  const nations = [
    ...new Set([...normalizeNationIsos(left), ...normalizeNationIsos(right)]),
  ].slice(0, MAX_FAVORITE_NATIONS)
  // Matchs / joueurs : un retrait (étoile) doit rester un retrait.
  // Unionner avec le backup recollerait le favori à chaque reclic (bug Android).
  const matchIds = Array.isArray(left.favoriteMatchIds)
    ? normalizeFavoriteMatchIds(left)
    : normalizeFavoriteMatchIds(right)
  const favoritePlayers = Array.isArray(left.favoritePlayers)
    ? normalizeFavoritePlayers(left)
    : normalizeFavoritePlayers(right)
  const league = left.favoriteLeagueId || right.favoriteLeagueId || null
  const preferencesComplete = Boolean(
    left.preferencesComplete ||
      right.preferencesComplete ||
      Boolean(league) ||
      Array.isArray(left.favoriteClubIds) ||
      Array.isArray(right.favoriteClubIds),
  )
  return {
    favoriteLeagueId: league,
    favoriteClubIds: clubs,
    favoriteClubId: clubs[0] ?? null,
    favoriteClubsUpdatedAt: pickedClubs.updatedAt,
    favoriteNationIsos: nations,
    favoriteMatchIds: matchIds,
    favoriteMatchAlertPrefs:
      left.favoriteMatchAlertPrefs !== undefined
        ? left.favoriteMatchAlertPrefs
        : right.favoriteMatchAlertPrefs,
    favoritePlayers,
    preferencesComplete,
    hideRivalSalons: left.hideRivalSalons ?? right.hideRivalSalons ?? false,
    virageMode: left.virageMode ?? right.virageMode ?? false,
    kickoffAlertsEnabled: left.kickoffAlertsEnabled ?? right.kickoffAlertsEnabled,
    pronoResultAlertsEnabled: left.pronoResultAlertsEnabled ?? right.pronoResultAlertsEnabled,
  }
}

export function writeFanPreferencesBackup(
  userId: string,
  fanPreferences: FanPreferencesStoredShape,
): void {
  const key = userId.trim()
  if (!key) return
  const prev = readFanPreferencesBackup(key)
  const merged = mergeFanPreferencesKeepFilled(fanPreferences, prev ?? {})
  try {
    localStorage.setItem(storageKey(key), JSON.stringify(merged))
    sessionStorage.setItem(storageKey(key), JSON.stringify(merged))
  } catch {
    try {
      sessionStorage.setItem(storageKey(key), JSON.stringify(merged))
    } catch {
      /* quota */
    }
  }
}

export function readFanPreferencesBackup(userId: string): FanPreferencesStoredShape | null {
  const key = userId.trim()
  if (!key) return null
  const parse = (raw: string | null): FanPreferencesStoredShape | null => {
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as FanPreferencesStoredShape
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
      return parsed
    } catch {
      return null
    }
  }
  const fromLocal = parse(localStorage.getItem(storageKey(key)))
  const fromSession = parse(sessionStorage.getItem(storageKey(key)))
  if (fromLocal && fromSession) return mergeFanPreferencesKeepFilled(fromLocal, fromSession)
  return fromLocal ?? fromSession
}

export function coalesceAppStateWithFanPreferencesBackup<
  T extends { fanPreferences: FanPreferencesStoredShape },
>(userId: string, app: T): T {
  const backup = readFanPreferencesBackup(userId)
  if (!backup) return app
  const merged = mergeFanPreferencesKeepFilled(app.fanPreferences, backup)
  if (JSON.stringify(merged) === JSON.stringify(app.fanPreferences ?? {})) return app
  return { ...app, fanPreferences: merged }
}

export function mergeFanPreferencesBackupIntoApp<
  T extends { fanPreferences: FanPreferencesStoredShape },
>(userId: string, app: T): { app: T; restoredFromBackup: boolean } {
  const backup = readFanPreferencesBackup(userId)
  if (!backup) return { app, restoredFromBackup: false }
  const merged = mergeFanPreferencesKeepFilled(app.fanPreferences, backup)
  if (JSON.stringify(merged) === JSON.stringify(app.fanPreferences ?? {})) {
    return { app, restoredFromBackup: false }
  }
  return { app: { ...app, fanPreferences: merged }, restoredFromBackup: true }
}
