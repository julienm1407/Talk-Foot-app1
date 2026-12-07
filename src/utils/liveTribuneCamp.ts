export type TribuneCamp = 'home' | 'away' | 'neutral'

export type TribuneFxKind = 'clap' | 'smoke' | 'chant' | 'flash' | 'but'

const CAMP_STORE_KEY = 'talkfoot.liveTribuneCamp.v1'
const MAX_STORED = 80
export const TRIBUNE_FX_COOLDOWN_MS = 3_000
export const TRIBUNE_BUT_WINDOW_MS = 60_000
export const TIFO_TIER_STEPS = [5, 20, 50, 100, 500] as const

export function autoTribuneCamp(
  homeId: string,
  awayId: string,
  favoriteClubIds: string[],
): TribuneCamp | null {
  const fav = new Set(favoriteClubIds.filter(Boolean))
  const home = fav.has(homeId)
  const away = fav.has(awayId)
  if (home && !away) return 'home'
  if (away && !home) return 'away'
  return null
}

export function tifoRichnessTier(count: number): 0 | 1 | 2 | 3 | 4 | 5 {
  const n = Math.max(0, Math.round(count))
  if (n >= 500) return 5
  if (n >= 100) return 4
  if (n >= 50) return 3
  if (n >= 20) return 2
  if (n >= 5) return 1
  return 0
}

type CampStore = Record<string, TribuneCamp>

function isCamp(v: unknown): v is TribuneCamp {
  return v === 'home' || v === 'away' || v === 'neutral'
}

export function readLiveTribuneCamp(matchId: string | undefined): TribuneCamp | null {
  if (!matchId) return null
  try {
    const raw = localStorage.getItem(CAMP_STORE_KEY)
    if (!raw) return null
    const p: unknown = JSON.parse(raw)
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null
    const v = (p as CampStore)[matchId]
    return isCamp(v) ? v : null
  } catch {
    return null
  }
}

export function writeLiveTribuneCamp(matchId: string, camp: TribuneCamp): void {
  try {
    let prev: CampStore = {}
    const raw = localStorage.getItem(CAMP_STORE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) prev = parsed as CampStore
    }
    const next: CampStore = { ...prev, [matchId]: camp }
    const keys = Object.keys(next)
    if (keys.length > MAX_STORED) {
      for (const k of keys.slice(0, keys.length - MAX_STORED)) delete next[k]
    }
    localStorage.setItem(CAMP_STORE_KEY, JSON.stringify(next))
  } catch {
    /* private mode */
  }
}

export function ambiancePercents(homeScore: number, awayScore: number): { home: number; away: number } {
  const h = Math.max(0, homeScore)
  const a = Math.max(0, awayScore)
  const t = h + a
  if (t <= 0) return { home: 50, away: 50 }
  const home = Math.round((h / t) * 100)
  return { home, away: 100 - home }
}
