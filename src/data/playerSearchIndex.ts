import { TALKFOOT_RANKINGS_COMP_IDS } from './talkFootCompetitions'
import { SPORTMONKS_STANDING_SEASON_ID_BY_LEAGUE } from './sportMonksStandingSeasons'
import { SPORTMONKS_TEAM_ID_BY_CLUB_ID, SPORTMONKS_SQUAD_PLAYER_STAT_SEASON_BY_CLUB_ID } from './sportMonksKnownTeamIds'
import { teams } from './teams'
import { ALL_CLUBS_BY_ID, ALL_CLUBS_CATALOG } from './allClubsCatalog'
import { fetchSportMonksSeasonTopscorers, fetchSportMonksTeamSquad } from '../api/sportMonks/sportMonksApi'
import { extractSeasonTopscorersFromSmPayload } from '../api/sportMonks/extractSeasonTopscorersFromSm'
import { extractSquadPlayersFromSmEnvelope } from '../api/sportMonks/extractTeamSquadFromSm'
import { getSportMonksToken } from '../utils/apiTokens'
import { playerPathForId } from '../utils/playerRoute'
import { resolveTeamLogoUrl } from '../utils/catalogLogos'

const STORAGE_KEY = 'talkfoot.playerSearchIndex.v1'
const MAX_PLAYERS = 4500
const INDEX_TTL_MS = 1000 * 60 * 60 * 18

export type PlayerSearchEntry = {
  playerId: number
  name: string
  /** Nom d’usage / common name. */
  shortName?: string
  photoUrl?: string
  teamId?: string
  teamName?: string
  teamLogoUrl?: string
  position?: string
  positionShort?: string
  nationality?: string
  number?: string
}

type Store = {
  updatedAt: number
  players: PlayerSearchEntry[]
}

export function normalizeSearchText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function positionShortLabel(raw?: string | null): string | undefined {
  if (!raw) return undefined
  const s = raw.toLowerCase()
  if (/goal|gardien|keeper|^gk\b/.test(s)) return 'GB'
  if (/defen|arrière|back|centre.?back|^cb\b|^lb\b|^rb\b/.test(s)) return 'DÉF'
  if (/mid|milieu|wing.?back|^cm\b|^dm\b|^am\b/.test(s)) return 'MIL'
  if (/attack|forward|striker|ailier|winger|^st\b|^cf\b|^lw\b|^rw\b/.test(s)) return 'ATT'
  return undefined
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 0; i < a.length; i += 1) {
    let prev = i
    row[0] = i + 1
    for (let j = 0; j < b.length; j += 1) {
      const cur = row[j + 1]!
      const cost = a[i] === b[j] ? 0 : 1
      row[j + 1] = Math.min(cur + 1, row[j]! + 1, prev + cost)
      prev = cur
    }
  }
  return row[b.length]!
}

function readStore(): Store {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { updatedAt: 0, players: [] }
    const p = JSON.parse(raw) as Store
    if (!p || !Array.isArray(p.players)) return { updatedAt: 0, players: [] }
    return { updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : 0, players: p.players }
  } catch {
    return { updatedAt: 0, players: [] }
  }
}

function writeStore(store: Store): void {
  try {
    const players = store.players.slice(0, MAX_PLAYERS)
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ updatedAt: store.updatedAt, players }))
  } catch {
    /* quota / private */
  }
}

function usableText(value?: string | null): string | undefined {
  const text = value?.trim()
  if (!text || text === '—') return undefined
  return text
}

/** Clubs hors catalogue de la saison en cours, encore vus dans les matchs. */
const EXTRA_SEARCH_CLUB_NAMES: Record<string, string> = {
  koln: 'FC Cologne',
  heidenheim: 'Heidenheim',
}

export function canonicalSearchClubId(clubId?: string | null): string | undefined {
  const raw = clubId?.trim().toLowerCase()
  if (!raw) return undefined
  if (ALL_CLUBS_BY_ID[raw]) return raw
  if (raw === 'dortmund') return 'bvb'
  const smId = SPORTMONKS_TEAM_ID_BY_CLUB_ID[raw]
  if (smId != null) {
    const catalog = ALL_CLUBS_CATALOG.find((club) => SPORTMONKS_TEAM_ID_BY_CLUB_ID[club.id] === smId)
    if (catalog) return catalog.id
  }
  return raw
}

function clubMeta(clubId: string): { name: string; logoUrl?: string } | null {
  const id = canonicalSearchClubId(clubId) ?? clubId
  const catalog = ALL_CLUBS_BY_ID[id]
  const name = catalog?.name ?? EXTRA_SEARCH_CLUB_NAMES[id]
  if (!name) return null
  return {
    name,
    logoUrl:
      resolveTeamLogoUrl(id, { sportMonksTeamId: SPORTMONKS_TEAM_ID_BY_CLUB_ID[id] }) ?? undefined,
  }
}

export function enrichPlayerSearchEntry(entry: PlayerSearchEntry): PlayerSearchEntry {
  const teamId = canonicalSearchClubId(entry.teamId) ?? entry.teamId
  const meta = teamId ? clubMeta(teamId) : null
  return {
    ...entry,
    teamId,
    teamName: usableText(entry.teamName) ?? meta?.name,
    teamLogoUrl: usableText(entry.teamLogoUrl) ?? meta?.logoUrl,
  }
}

export function readPlayerSearchIndex(): PlayerSearchEntry[] {
  return readStore().players.map(enrichPlayerSearchEntry)
}

function mergePlayerSearchEntry(
  prev: PlayerSearchEntry | undefined,
  entry: PlayerSearchEntry,
): PlayerSearchEntry {
  const merged: PlayerSearchEntry = {
    ...prev,
    ...entry,
    name: entry.name.trim(),
    photoUrl: usableText(entry.photoUrl) ?? prev?.photoUrl,
    teamId: usableText(entry.teamId) ?? prev?.teamId,
    teamName: usableText(entry.teamName) ?? prev?.teamName,
    teamLogoUrl: usableText(entry.teamLogoUrl) ?? prev?.teamLogoUrl,
    position: usableText(entry.position) ?? prev?.position,
    positionShort:
      entry.positionShort ?? positionShortLabel(entry.position) ?? prev?.positionShort,
    nationality: usableText(entry.nationality) ?? prev?.nationality,
    number: usableText(entry.number) ?? prev?.number,
    shortName: usableText(entry.shortName) ?? prev?.shortName,
  }
  return enrichPlayerSearchEntry(merged)
}

export function upsertPlayerSearchEntries(entries: PlayerSearchEntry[]): void {
  if (!entries.length) return
  const store = readStore()
  const byId = new Map<number, PlayerSearchEntry>()
  for (const p of store.players) byId.set(p.playerId, p)
  for (const e of entries) {
    if (!e.playerId || !e.name?.trim()) continue
    byId.set(e.playerId, mergePlayerSearchEntry(byId.get(e.playerId), e))
  }
  writeStore({ updatedAt: Date.now(), players: Array.from(byId.values()) })
}

export function resolvePlayerIdByName(name: string): number | null {
  const q = normalizeSearchText(name)
  if (q.length < 2) return null
  const players = readPlayerSearchIndex()
  let best: { id: number; score: number } | null = null
  for (const p of players) {
    const n = normalizeSearchText(p.name)
    const sn = p.shortName ? normalizeSearchText(p.shortName) : ''
    let score = 0
    if (n === q || sn === q) score = 100
    else if (n.endsWith(` ${q}`) || n.startsWith(`${q} `)) score = 80
    else if (n.includes(q) || sn.includes(q)) score = 50
    if (score > 0 && (!best || score > best.score)) best = { id: p.playerId, score }
  }
  return best && best.score >= 50 ? best.id : null
}

export function scorePlayerAgainstQuery(entry: PlayerSearchEntry, queryNorm: string, words: string[]): number {
  const name = normalizeSearchText(entry.name)
  const short = entry.shortName ? normalizeSearchText(entry.shortName) : ''
  const team = entry.teamName ? normalizeSearchText(entry.teamName) : ''
  const blob = `${name} ${short} ${team}`
  let s = 0
  if (name === queryNorm || short === queryNorm) s += 60
  if (name.startsWith(queryNorm) || short.startsWith(queryNorm)) s += 28
  if (blob.includes(queryNorm)) s += 16
  for (const w of words) {
    if (w.length < 2) continue
    const parts = name.split(' ')
    if (parts.some((p) => p.startsWith(w))) s += 14
    else if (name.includes(w) || short.includes(w)) s += 6
  }
  // Petites fautes : comparer le dernier mot (souvent le nom de famille).
  if (queryNorm.length >= 3) {
    const last = name.split(' ').at(-1) ?? name
    const first = name.split(' ')[0] ?? name
    const dLast = levenshtein(last.slice(0, queryNorm.length + 2), queryNorm)
    const dFirst = levenshtein(first.slice(0, queryNorm.length + 2), queryNorm)
    if (dLast <= 1 || dFirst <= 1) s += 18
    else if (dLast <= 2 || dFirst <= 2) s += 8
  }
  return s
}

export function searchPlayersInIndex(rawQuery: string, limit = 8): PlayerSearchEntry[] {
  const q = normalizeSearchText(rawQuery)
  if (q.length < 2) return []
  const words = q.split(/\s+/).filter(Boolean)
  const scored = readPlayerSearchIndex()
    .map((p) => ({ p, score: scorePlayerAgainstQuery(p, q, words) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name, 'fr'))
  return scored.slice(0, limit).map((x) => x.p)
}

function rankingClubIds(): string[] {
  const ids = new Set<string>()
  for (const leagueId of TALKFOOT_RANKINGS_COMP_IDS) {
    const list = teams[leagueId as keyof typeof teams]
    if (!list) continue
    for (const t of list) ids.add(t.id)
  }
  return Array.from(ids)
}

let warmInFlight: Promise<void> | null = null

/** Remplit l’index : tops buteurs des 8 comps + effectifs clubs favoris / matchs du jour. */
export async function warmPlayerSearchIndex(opts?: {
  favoriteClubIds?: string[]
  matchClubIds?: string[]
  force?: boolean
}): Promise<void> {
  if (warmInFlight) return warmInFlight
  warmInFlight = (async () => {
    try {
      const store = readStore()
      if (!opts?.force && store.players.length > 80 && Date.now() - store.updatedAt < INDEX_TTL_MS) {
        return
      }
      const token = getSportMonksToken()
      if (!token) return

      const batch: PlayerSearchEntry[] = []

      for (const leagueId of TALKFOOT_RANKINGS_COMP_IDS) {
        const seasonId = SPORTMONKS_STANDING_SEASON_ID_BY_LEAGUE[leagueId]
        if (!seasonId) continue
        try {
          const json = await fetchSportMonksSeasonTopscorers(token, seasonId)
          const rows = extractSeasonTopscorersFromSmPayload(json)
          for (const r of rows) {
            batch.push({
              playerId: r.playerId,
              name: r.name,
              photoUrl: r.photoUrl,
              teamId: r.teamId,
              teamName: r.team,
              teamLogoUrl: r.teamLogo,
              position: r.position,
              positionShort: positionShortLabel(r.position),
              nationality: r.nationality,
            })
          }
        } catch {
          /* ignore league */
        }
      }

      const clubPriority = Array.from(
        new Set(
          [...(opts?.favoriteClubIds ?? []), ...(opts?.matchClubIds ?? []), ...rankingClubIds().slice(0, 24)]
            .map((id) => canonicalSearchClubId(id) ?? id),
        ),
      ).filter((id) => SPORTMONKS_TEAM_ID_BY_CLUB_ID[id])

      for (const clubId of clubPriority.slice(0, 36)) {
        const smTeamId = SPORTMONKS_TEAM_ID_BY_CLUB_ID[clubId]
        if (!smTeamId) continue
        const meta = clubMeta(clubId)
        try {
          const seasonId = SPORTMONKS_SQUAD_PLAYER_STAT_SEASON_BY_CLUB_ID[clubId]
          const json = await fetchSportMonksTeamSquad(
            token,
            smTeamId,
            seasonId != null ? String(seasonId) : undefined,
          )
          const squad = extractSquadPlayersFromSmEnvelope(json)
          for (const p of squad) {
            batch.push({
              playerId: p.playerSmId,
              name: p.label,
              photoUrl: p.photoUrl,
              teamId: clubId,
              teamName: meta?.name,
              teamLogoUrl: meta?.logoUrl,
              position: p.position,
              positionShort: positionShortLabel(p.position),
              number: p.number !== '?' ? p.number : undefined,
            })
          }
        } catch {
          /* ignore club */
        }
      }

      upsertPlayerSearchEntries(batch)
    } finally {
      warmInFlight = null
    }
  })()
  return warmInFlight
}

export function playerSearchResultHref(playerId: number): string {
  return playerPathForId(playerId)
}
