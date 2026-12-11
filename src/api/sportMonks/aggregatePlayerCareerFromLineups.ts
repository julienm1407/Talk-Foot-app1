/**
 * Agrégation carrière joueur depuis `player.lineups.details` (SportMonks).
 *
 * Règles strictes (phase validation) :
 * - Un match ne compte que si MINUTES_PLAYED > 0 (remplaçants inclus).
 * - Pas de repli « titulaire sans minutes = match joué ».
 * - Buts / passes / cartons : uniquement les détails du lineup de ce fixture.
 * - Déduplication stricte par (team_id, fixture_id) — pas de Math.random.
 * - Lignes sans fixture_id ou sans minutes exploitables → incomplete, non comptées.
 */

export type PlayerCareerClubTotals = {
  teamSmId: number
  /** Matchs avec MINUTES_PLAYED > 0. */
  matches: number
  /** type_id starter SM (souvent 11) parmi les matchs joués. */
  starts: number
  minutes: number
  goals: number
  assists: number
  yellow: number
  red: number
  cleanSheets: number
  penaltiesScored: number
  penaltiesMissed: number
  shots: number
  shotsOnTarget: number
  /** Lineups ignorés (pas de fixture_id, ou minutes absentes / non positives). */
  incompleteLineups: number
}

function rec(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function num(v: unknown): number | null {
  if (v == null) return null
  if (typeof v === 'number' && Number.isFinite(v)) return v
  const nested = rec(v)
  if (nested) {
    const direct = nested.total ?? nested.value ?? nested.average
    if (typeof direct === 'number' && Number.isFinite(direct)) return direct
    if (typeof direct === 'string') {
      const n = Number(String(direct).replace(',', '.').replace(/[^\d.-]/g, ''))
      return Number.isFinite(n) ? n : null
    }
    return null
  }
  if (typeof v === 'string') {
    const n = Number(v.replace(',', '.').replace(/[^\d.-]/g, ''))
    return Number.isFinite(n) ? n : null
  }
  return null
}

function typeDev(d: Record<string, unknown>): string {
  const t = rec(d.type) ?? rec(rec(d.type)?.data)
  return String(t?.developer_name ?? t?.name ?? '')
    .trim()
    .toUpperCase()
}

function detailNum(d: Record<string, unknown>): number | null {
  return num(d.value ?? rec(d.data)?.value ?? rec(d.data)?.total ?? d.data)
}

function lineupRows(payload: unknown): Record<string, unknown>[] {
  const root = rec(payload)
  if (!root) return []
  const player = rec(root.data) ?? (Array.isArray(root.data) ? rec(root.data[0]) : root)
  if (!player) return []
  const raw = player.lineups
  if (Array.isArray(raw)) return raw.map((r) => rec(r)).filter((r): r is Record<string, unknown> => Boolean(r))
  const nested = rec(raw)
  if (nested && Array.isArray(nested.data)) {
    return nested.data.map((r) => rec(r)).filter((r): r is Record<string, unknown> => Boolean(r))
  }
  return []
}

function detailsOf(lineup: Record<string, unknown>): Record<string, unknown>[] {
  const raw = lineup.details
  if (Array.isArray(raw)) return raw.map((r) => rec(r)).filter((r): r is Record<string, unknown> => Boolean(r))
  const nested = rec(raw)
  if (nested && Array.isArray(nested.data)) {
    return nested.data.map((r) => rec(r)).filter((r): r is Record<string, unknown> => Boolean(r))
  }
  return []
}

/** type_id SM fréquent : 11 = titulaire, 12 = banc. */
function isStarterType(typeId: number | null): boolean {
  return typeId === 11
}

function emptyTotals(teamSmId: number): PlayerCareerClubTotals {
  return {
    teamSmId,
    matches: 0,
    starts: 0,
    minutes: 0,
    goals: 0,
    assists: 0,
    yellow: 0,
    red: 0,
    cleanSheets: 0,
    penaltiesScored: 0,
    penaltiesMissed: 0,
    shots: 0,
    shotsOnTarget: 0,
    incompleteLineups: 0,
  }
}

/**
 * Agrège les lineups joueur → totaux par `team_id` SportMonks.
 * Dédoublonne par `fixture_id` (un même match ne compte qu’une fois).
 */
export function aggregatePlayerCareerFromLineups(
  payload: unknown,
): Map<number, PlayerCareerClubTotals> {
  const map = new Map<number, PlayerCareerClubTotals>()
  const seenFixtureByTeam = new Set<string>()

  for (const row of lineupRows(payload)) {
    const teamSmId = num(row.team_id)
    if (teamSmId == null || teamSmId <= 0) continue

    const fixtureId = num(row.fixture_id)
    if (fixtureId == null || fixtureId <= 0) {
      let totals = map.get(teamSmId)
      if (!totals) {
        totals = emptyTotals(teamSmId)
        map.set(teamSmId, totals)
      }
      totals.incompleteLineups += 1
      continue
    }

    const dedupeKey = `${teamSmId}:${fixtureId}`
    if (seenFixtureByTeam.has(dedupeKey)) continue
    seenFixtureByTeam.add(dedupeKey)

    const typeId = num(row.type_id)
    const details = detailsOf(row)
    let minutes: number | null = null
    let goals = 0
    let assists = 0
    let yellow = 0
    let red = 0
    let cleanSheets = 0
    let penaltiesScored = 0
    let penaltiesMissed = 0
    let shots = 0
    let shotsOnTarget = 0

    for (const d of details) {
      const key = typeDev(d)
      const v = detailNum(d)
      if (v == null) continue
      if (key === 'MINUTES_PLAYED') minutes = v
      else if (key === 'GOALS') goals = v
      else if (key === 'ASSISTS') assists = v
      else if (key === 'YELLOWCARDS' || key === 'YELLOW_CARDS' || key === 'YELLOWCARD') yellow = v
      else if (key === 'REDCARDS' || key === 'RED_CARDS' || key === 'REDCARD') red = v
      else if (key === 'CLEAN_SHEETS' || key === 'CLEANSHEET' || key === 'CLEAN_SHEET') cleanSheets = v
      else if (key === 'PENALTIES_SCORED' || key === 'PENALTY_GOALS') penaltiesScored = v
      else if (key === 'PENALTIES_MISSED' || key === 'MISSED_PENALTIES') penaltiesMissed = v
      else if (key === 'SHOTS_TOTAL' || key === 'SHOTS') shots = v
      else if (key === 'SHOTS_ON_TARGET') shotsOnTarget = v
    }

    let totals = map.get(teamSmId)
    if (!totals) {
      totals = emptyTotals(teamSmId)
      map.set(teamSmId, totals)
    }

    // Strict : uniquement minutes > 0 (titulaire ou remplaçant entré).
    if (minutes == null || minutes <= 0) {
      totals.incompleteLineups += 1
      continue
    }

    totals.matches += 1
    if (isStarterType(typeId)) totals.starts += 1
    totals.minutes += minutes
    totals.goals += goals
    totals.assists += assists
    totals.yellow += yellow
    totals.red += red
    totals.cleanSheets += cleanSheets
    totals.penaltiesScored += penaltiesScored
    totals.penaltiesMissed += penaltiesMissed
    totals.shots += shots
    totals.shotsOnTarget += shotsOnTarget
  }

  return map
}

export function mergeLineupPayloadIntoPlayerPayload(
  playerJson: unknown,
  lineupsJson: unknown,
): unknown {
  const root = rec(playerJson)
  if (!root) return playerJson
  const player =
    rec(root.data) ?? (Array.isArray(root.data) ? rec(root.data[0]) : null) ?? root
  if (!player) return playerJson
  const lineupRoot = rec(lineupsJson)
  const lineupPlayer =
    rec(lineupRoot?.data) ??
    (Array.isArray(lineupRoot?.data) ? rec(lineupRoot?.data?.[0]) : null) ??
    lineupRoot
  const lineups = lineupPlayer?.lineups
  if (lineups == null) return playerJson
  const incomingN = Array.isArray(lineups)
    ? lineups.length
    : Array.isArray(rec(lineups)?.data)
      ? (rec(lineups)!.data as unknown[]).length
      : 0
  if (incomingN === 0) return playerJson
  const existing = player.lineups
  const existingN = Array.isArray(existing)
    ? existing.length
    : Array.isArray(rec(existing)?.data)
      ? (rec(existing)!.data as unknown[]).length
      : 0
  if (incomingN <= existingN) return playerJson
  return { ...root, data: { ...player, lineups } }
}
