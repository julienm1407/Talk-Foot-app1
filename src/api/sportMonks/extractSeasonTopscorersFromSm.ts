import { smIncludeRows } from './normalizeSmFixtureIncludes'
import { SM_TOPSCORER_TYPE_ASSISTS, SM_TOPSCORER_TYPE_GOALS } from './includes'

const PHOTO_CACHE = new Map<number, string>()

export type SeasonTopscorerRow = {
  rank: number
  playerId: number
  name: string
  photoUrl?: string
  team: string
  teamLogo?: string
  teamId?: string
  goals: number
  assists?: number
  smLeagueId?: number
  nationality?: string
  position?: string
}

function rec(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function unwrap(v: unknown): Record<string, unknown> | null {
  const o = rec(v)
  if (!o) return null
  return rec(o.data) ?? o
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  const nested = rec(v)
  if (nested) return num(nested.value ?? nested.total ?? nested.goals)
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function str(v: unknown): string | undefined {
  const s = String(v ?? '').trim()
  return s || undefined
}

function named(v: unknown): string | undefined {
  const o = unwrap(v)
  return str(o?.display_name) ?? str(o?.name) ?? str(o?.common_name)
}

function typeId(row: Record<string, unknown>): number | null {
  const t = unwrap(row.type)
  return num(row.type_id ?? t?.id)
}

function typeLooksLikeGoals(row: Record<string, unknown>): boolean {
  const id = typeId(row)
  if (id === SM_TOPSCORER_TYPE_GOALS) return true
  const t = unwrap(row.type)
  const blob = `${t?.developer_name ?? ''} ${t?.name ?? ''}`.toUpperCase()
  return blob.includes('GOAL') && !blob.includes('ASSIST') && !blob.includes('CONCEDED')
}

function typeLooksLikeAssists(row: Record<string, unknown>): boolean {
  const id = typeId(row)
  if (id === SM_TOPSCORER_TYPE_ASSISTS) return true
  const t = unwrap(row.type)
  const blob = `${t?.developer_name ?? ''} ${t?.name ?? ''}`.toUpperCase()
  return blob.includes('ASSIST')
}

function rowLeagueId(row: Record<string, unknown>): number | undefined {
  const season = unwrap(row.season)
  const league = unwrap(season?.league) ?? unwrap(row.league)
  return num(league?.id) ?? undefined
}

function parseTopscorerRows(
  payload: unknown,
  kind: 'goals' | 'assists',
  expectedLeagueId?: number,
): SeasonTopscorerRow[] {
  const root = rec(payload)
  const rows = smIncludeRows<Record<string, unknown>>(root?.data ?? payload)
  const out: SeasonTopscorerRow[] = []

  for (const raw of rows) {
    const row = rec(raw)
    if (!row) continue
    const tid = typeId(row)
    if (kind === 'goals') {
      if (tid != null && !typeLooksLikeGoals(row)) continue
    } else if (!typeLooksLikeAssists(row)) {
      continue
    }

    const player = unwrap(row.player)
    const playerId = num(row.player_id ?? player?.id)
    const name =
      named(player) ??
      `${str(player?.firstname) ?? ''} ${str(player?.lastname) ?? ''}`.trim()
    if (playerId == null || playerId <= 0 || !name) continue

    const value =
      num(row.total) ??
      num(row.goals) ??
      num(row.assists) ??
      num(row.value) ??
      num(rec(row.data)?.value) ??
      0
    if (value < 0) continue

    const smLeagueId = rowLeagueId(row)
    if (expectedLeagueId != null && smLeagueId != null && smLeagueId !== expectedLeagueId) continue

    const team = unwrap(row.participant) ?? unwrap(row.team)
    const photoUrl = str(player?.image_path)
    if (photoUrl) PHOTO_CACHE.set(playerId, photoUrl)

    out.push({
      rank: num(row.position ?? row.ranking ?? row.place) ?? 0,
      playerId,
      name,
      photoUrl: photoUrl ?? PHOTO_CACHE.get(playerId),
      team: named(team) ?? '—',
      teamLogo: str(team?.image_path),
      goals: kind === 'goals' ? value : 0,
      assists: kind === 'assists' ? value : 0,
      smLeagueId,
      nationality: named(player?.nationality),
      position: named(player?.position) ?? named(player?.detailedPosition),
    })
  }

  out.sort((a, b) =>
    kind === 'goals'
      ? b.goals - a.goals || a.name.localeCompare(b.name, 'fr')
      : (b.assists ?? 0) - (a.assists ?? 0) || a.name.localeCompare(b.name, 'fr'),
  )
  return out.map((r, i) => ({ ...r, rank: i + 1 }))
}

/** Liste des buteurs depuis `GET /topscorers/seasons/{id}` (filtre type 208). */
export function extractSeasonTopscorersFromSmPayload(
  payload: unknown,
  expectedLeagueId?: number,
): SeasonTopscorerRow[] {
  return parseTopscorerRows(payload, 'goals', expectedLeagueId)
}

export function extractSeasonAssistsFromSmPayload(
  payload: unknown,
  expectedLeagueId?: number,
): SeasonTopscorerRow[] {
  return parseTopscorerRows(payload, 'assists', expectedLeagueId)
}

export function mergeTopscorerStats(
  goals: SeasonTopscorerRow[],
  assists: SeasonTopscorerRow[],
): SeasonTopscorerRow[] {
  const byId = new Map<number, SeasonTopscorerRow>()
  for (const g of goals) byId.set(g.playerId, { ...g, assists: g.assists ?? 0 })
  for (const a of assists) {
    const prev = byId.get(a.playerId)
    if (prev) {
      byId.set(a.playerId, { ...prev, assists: a.assists ?? 0, photoUrl: prev.photoUrl ?? a.photoUrl })
    } else {
      byId.set(a.playerId, { ...a, goals: 0, assists: a.assists ?? 0 })
    }
  }
  const out = [...byId.values()].sort(
    (a, b) => b.goals - a.goals || (b.assists ?? 0) - (a.assists ?? 0) || a.name.localeCompare(b.name, 'fr'),
  )
  return out.map((r, i) => ({ ...r, rank: i + 1 }))
}
