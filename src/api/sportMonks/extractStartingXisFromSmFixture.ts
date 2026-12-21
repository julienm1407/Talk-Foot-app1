import type { SmFixture, SmLineupRow } from './types'
import { normalizeSmFixtureIncludes } from './normalizeSmFixtureIncludes'
import { smFixtureHomeAwayParticipantIds } from './smFixtureParticipantSides'

export type SmStartingXiPlayer = {
  label: string
  number?: string
  playerId?: number
  formationField?: string
  formationPosition?: number
  /** Photo joueur SportMonks (`player.image_path`) quand disponible. */
  photoUrl?: string
  /** Poste SM (`player.position.name`). */
  positionLabel?: string
  /** xG du match si `lineups.xGlineup` est fourni. */
  expectedGoals?: number
}

export type SmStartingXIs = { home: SmStartingXiPlayer[]; away: SmStartingXiPlayer[] }

/** D’où viennent les onzes affichés (SportMonks). */
export type SmLineupSource = 'confirmed' | 'probable' | 'estimated' | 'unknown'

export type SmMatchLineupBundle = {
  starters: SmStartingXIs | null
  bench: SmStartingXIs | null
  formations: { home?: string; away?: string }
  source: SmLineupSource
}

function playerLabel(row: SmLineupRow): string | null {
  const p = row.player
  if (p) {
    const dn = String(p.display_name ?? '').trim()
    if (dn) return dn
    const n = String(p.name ?? '').trim()
    if (n) return n
    const fn = String(p.firstname ?? '').trim()
    const ln = String(p.lastname ?? '').trim()
    const full = `${fn} ${ln}`.trim()
    if (full) return full
  }
  const fallback = String(row.player_name ?? '').trim()
  return fallback || null
}

function jerseyNumber(row: SmLineupRow): number {
  const direct = row.jersey_number
  if (typeof direct === 'number' && Number.isFinite(direct)) return direct
  const details = row.details
  if (!Array.isArray(details)) return 999
  for (const d of details) {
    const dev = `${d.type?.developer_name ?? ''} ${d.type?.name ?? ''}`.toUpperCase()
    if (dev.includes('NUMBER') || dev.includes('JERSEY') || dev.includes('SHIRT')) {
      const n = Number(d.value)
      if (Number.isFinite(n)) return n
    }
  }
  return 999
}

function hasFormationField(row: SmLineupRow): boolean {
  const ff = row.formation_field
  return ff != null && String(ff).trim() !== ''
}

function isBenchRow(row: SmLineupRow): boolean {
  const t = `${row.type?.developer_name ?? ''} ${row.type?.name ?? ''}`.toUpperCase()
  if (t.includes('BENCH') || t.includes('SUBSTITUTE') || t.includes('REPLACEMENT')) return true
  /** SM foot : banc souvent `type_id` 12 (évite d’exclure un titulaire si `formation_field` est déjà renseigné). */
  if (row.type_id === 12 && !hasFormationField(row)) return true
  return false
}

function isConfirmedStarterRow(row: SmLineupRow): boolean {
  if (isBenchRow(row)) return false
  if (row.type_id === 11) return true
  return lineupTypeBucket(row) === 'confirmed'
}

function lineupTypeBucket(row: SmLineupRow): 'confirmed' | 'probable' | 'other' {
  const t = `${row.type?.developer_name ?? ''} ${row.type?.name ?? ''}`.toUpperCase()
  if (t.includes('EXPECTED') || t.includes('PROBABLE') || t.includes('PREDICT') || t.includes('PROVISIONAL'))
    return 'probable'
  if (
    t.includes('CONFIRM') ||
    t.includes('STARTING XI') ||
    (t.includes('STARTING') && !t.includes('SUBSTITUTE'))
  )
    return 'confirmed'
  return 'other'
}

function teamIdOf(row: SmLineupRow): number | null {
  const raw = row.team_id ?? row.participant_id
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string') {
    const n = Number(raw.trim())
    return Number.isFinite(n) ? n : null
  }
  return null
}

function partitionLineups(rows: SmLineupRow[], homeId: number, awayId: number) {
  const home: SmLineupRow[] = []
  const away: SmLineupRow[] = []
  const unmatched: SmLineupRow[] = []
  for (const r of rows) {
    const tid = teamIdOf(r)
    if (tid === homeId) home.push(r)
    else if (tid === awayId) away.push(r)
    else unmatched.push(r)
  }
  // UCL / certains feeds : ids présents mais hors home/away résolus → 2 camps uniques dans les rows.
  if ((!home.length || !away.length) && unmatched.length) {
    const ids = [
      ...new Set(
        unmatched
          .map(teamIdOf)
          .filter((id): id is number => typeof id === 'number' && Number.isFinite(id)),
      ),
    ]
    if (ids.length === 2 && !home.length && !away.length) {
      const [a, b] = ids
      for (const r of unmatched) {
        const tid = teamIdOf(r)
        if (tid === a) home.push(r)
        else if (tid === b) away.push(r)
      }
    } else if (ids.length === 1) {
      const only = ids[0]!
      const target = !home.length ? home : !away.length ? away : null
      if (target) {
        for (const r of unmatched) {
          if (teamIdOf(r) === only) target.push(r)
        }
      }
    }
  }
  return { home, away }
}

function formationSortKey(row: SmLineupRow): number {
  const fp = row.formation_position
  if (typeof fp === 'number' && Number.isFinite(fp)) return fp
  const ff = row.formation_field
  if (ff && typeof ff === 'string') {
    const [a, b] = ff.split(':').map((x) => Number(x.trim()))
    if (Number.isFinite(a) && Number.isFinite(b)) return a * 10 + b
  }
  return 999
}

function playerPositionLabel(row: SmLineupRow): string | undefined {
  const pos = row.player?.position
  if (!pos || typeof pos !== 'object') return undefined
  const label = String(pos.name ?? pos.developer_name ?? pos.code ?? '').trim()
  return label || undefined
}

function lineupExpectedGoals(row: SmLineupRow): number | undefined {
  const list = row.xGlineup
  if (!Array.isArray(list)) return undefined
  let best: number | undefined
  for (const item of list) {
    const blob = `${item.type?.developer_name ?? ''} ${item.type?.name ?? ''}`.toUpperCase()
    const raw = item.data?.value ?? item.value
    const n = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isFinite(n) || n < 0) continue
    if (!blob || /XG|EXPECTED.?GOAL|BUT.?ATTENDU/.test(blob)) {
      if (best == null || n > best) best = n
    }
  }
  return best
}

function toXiPlayer(row: SmLineupRow, extra: { formationField?: string; formationPosition?: number }): SmStartingXiPlayer | null {
  const label = playerLabel(row)
  if (!label) return null
  const j = jerseyNumber(row)
  const playerId =
    typeof row.player_id === 'number'
      ? row.player_id
      : typeof row.player?.id === 'number'
        ? row.player.id
        : undefined
  return {
    label,
    number: j < 100 ? String(j) : undefined,
    playerId,
    photoUrl: playerPhotoUrl(row),
    positionLabel: playerPositionLabel(row),
    expectedGoals: lineupExpectedGoals(row),
    ...extra,
  }
}

function playerPhotoUrl(row: SmLineupRow): string | undefined {
  const p = row.player
  const raw = p && typeof p === 'object' ? (p as { image_path?: string | null }).image_path : undefined
  const url = typeof raw === 'string' ? raw.trim() : ''
  return url || undefined
}

function takeBenchFromRows(rows: SmLineupRow[]): SmStartingXiPlayer[] {
  const pool = rows.filter((r) => isBenchRow(r))
  const items: Array<{ player: SmStartingXiPlayer; j: number }> = []
  for (const r of pool) {
    const player = toXiPlayer(r, {})
    if (!player) continue
    items.push({ player, j: jerseyNumber(r) })
  }
  items.sort((a, b) => a.j - b.j)
  return items.map((x) => x.player)
}

function takeXiFromRows(rows: SmLineupRow[]): SmStartingXiPlayer[] {
  const nonBench = rows.filter((r) => !isBenchRow(r))
  const pool = nonBench.length ? nonBench : rows
  const items: Array<{ player: SmStartingXiPlayer; fk: number; j: number }> = []
  for (const r of pool) {
    const formationField =
      typeof r.formation_field === 'string' && r.formation_field.trim() ? r.formation_field.trim() : undefined
    const formationPosition =
      typeof r.formation_position === 'number' && Number.isFinite(r.formation_position)
        ? r.formation_position
        : undefined
    const player = toXiPlayer(r, { formationField, formationPosition })
    if (!player) continue
    items.push({ player, fk: formationSortKey(r), j: jerseyNumber(r) })
  }
  items.sort((a, b) => (a.fk !== b.fk ? a.fk - b.fk : a.j - b.j))
  return items.slice(0, 11).map((x) => x.player)
}

/** Choisit le meilleur sous-ensemble de lignes lineup pour un côté (officiel terrain > probable > reste). */
function pickSidePool(side: SmLineupRow[]): { rows: SmLineupRow[]; source: SmLineupSource } {
  const nonBench = side.filter((r) => !isBenchRow(r))
  if (!nonBench.length) return { rows: [], source: 'unknown' }

  const onField = nonBench.filter((r) => hasFormationField(r))
  const probable = nonBench.filter((r) => lineupTypeBucket(r) === 'probable')
  const confirmedType = nonBench.filter((r) => isConfirmedStarterRow(r))

  const largest = (rows: SmLineupRow[], source: SmLineupSource) => ({ rows, source })
  const fuller = (
    preferred: SmLineupRow[],
    source: SmLineupSource,
  ): { rows: SmLineupRow[]; source: SmLineupSource } | null => {
    if (preferred.length >= 11) return largest(preferred, source)
    if (preferred.length >= 7 && nonBench.length <= preferred.length + 1) return largest(preferred, source)
    return null
  }

  const probableFull = fuller(probable, 'probable')
  if (probableFull) return probableFull
  const confirmedFull = fuller(confirmedType, 'confirmed')
  if (confirmedFull) return confirmedFull
  if (onField.length >= 7) {
    const probableOnField = onField.filter((r) => lineupTypeBucket(r) === 'probable')
    if (probableOnField.length > onField.length / 2) {
      return { rows: onField.length >= 11 || onField.length >= nonBench.length ? onField : nonBench, source: 'probable' }
    }
    return {
      rows: onField.length >= 11 || onField.length >= nonBench.length ? onField : nonBench,
      source: 'confirmed',
    }
  }

  // Un sous-ensemble typé trop court ne doit pas masquer le onze complet.
  if (nonBench.length >= 7) {
    const source: SmLineupSource =
      probable.length > confirmedType.length ? 'probable' : confirmedType.length > 0 || onField.length > 0 ? 'confirmed' : 'estimated'
    return { rows: nonBench, source }
  }

  if (probable.length > 0) {
    return { rows: probable.length >= nonBench.length ? probable : nonBench, source: 'probable' }
  }
  if (confirmedType.length > 0) {
    return { rows: confirmedType.length >= nonBench.length ? confirmedType : nonBench, source: 'confirmed' }
  }

  if (onField.length > 0) {
    return { rows: onField.length >= nonBench.length ? onField : nonBench, source: 'confirmed' }
  }

  return { rows: nonBench, source: 'estimated' }
}

function mergeSource(a: SmLineupSource, b: SmLineupSource): SmLineupSource {
  const rank = (s: SmLineupSource) =>
    s === 'confirmed' ? 3 : s === 'probable' ? 2 : s === 'estimated' ? 1 : 0
  return rank(a) >= rank(b) ? a : b
}

function extractFormations(fixture: SmFixture, homeId: number, awayId: number): { home?: string; away?: string } {
  const rows = fixture.formations
  if (!Array.isArray(rows)) return {}
  const out: { home?: string; away?: string } = {}
  for (const r of rows) {
    const f = String(r.formation ?? '').trim()
    if (!f) continue
    const loc = String(r.location ?? '').toLowerCase()
    if (loc === 'home') {
      out.home = f
      continue
    }
    if (loc === 'away') {
      out.away = f
      continue
    }
    const pid = r.participant_id
    if (pid != null && pid === homeId) out.home = f
    else if (pid != null && pid === awayId) out.away = f
  }
  return out
}

/**
 * Onzes + systèmes depuis `lineups` / `formations` (include SM aligné sur
 * `participants;…;lineups.*;metadata.type;coaches;formations`).
 */
export function extractMatchLineupBundleFromFixture(
  fixture: SmFixture | null | undefined,
): SmMatchLineupBundle | null {
  if (!fixture) return null
  const fx = normalizeSmFixtureIncludes(fixture) ?? fixture
  const rows = fx.lineups
  if (!Array.isArray(rows) || !rows.length) {
    const { homeId, awayId } = smFixtureHomeAwayParticipantIds(fx)
    if (homeId == null || awayId == null) return null
    const formations = extractFormations(fx, homeId, awayId)
    if (!formations.home && !formations.away) return null
    return { starters: null, bench: null, formations, source: 'unknown' }
  }

  let { homeId, awayId } = smFixtureHomeAwayParticipantIds(fx)
  // Si participants manquent / mal formés : déduire les 2 ids depuis les lineups.
  if (homeId == null || awayId == null) {
    const ids = [
      ...new Set(
        rows
          .map(teamIdOf)
          .filter((id): id is number => typeof id === 'number' && Number.isFinite(id)),
      ),
    ]
    if (ids.length >= 2) {
      homeId = homeId ?? ids[0]
      awayId = awayId ?? ids.find((id) => id !== homeId) ?? ids[1]
    }
  }
  if (homeId == null || awayId == null) return null

  const { home, away } = partitionLineups(rows, homeId, awayId)
  const ph = pickSidePool(home)
  const pa = pickSidePool(away)
  const hx = takeXiFromRows(ph.rows)
  const ax = takeXiFromRows(pa.rows)
  const benchHome = takeBenchFromRows(home)
  const benchAway = takeBenchFromRows(away)
  const formations = extractFormations(fx, homeId, awayId)

  if (!hx.length && !ax.length) {
    if (!formations.home && !formations.away) return null
    return { starters: null, bench: null, formations, source: 'unknown' }
  }

  const source =
    hx.length && ax.length
      ? mergeSource(ph.source, pa.source)
      : hx.length
        ? ph.source
        : ax.length
          ? pa.source
          : 'unknown'
  const bench =
    benchHome.length || benchAway.length ? { home: benchHome, away: benchAway } : null
  return {
    starters: { home: hx, away: ax },
    bench,
    formations,
    source,
  }
}

/**
 * Onze de départ par équipe (rétrocompat) — préfère la même logique que la tribune avant-match.
 */
export function extractStartingXisFromFixture(fixture: SmFixture | null | undefined): SmStartingXIs | null {
  return extractMatchLineupBundleFromFixture(fixture)?.starters ?? null
}
