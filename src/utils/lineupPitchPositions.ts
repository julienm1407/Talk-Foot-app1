import type { LineupPlayerMatchOverlay } from '../api/sportMonks/extractPlayerMatchOverlaysFromSmFixture'

type ParsedPlayer = {
  name: string
  fullName: string
  number?: string
  photoUrl?: string
  playerId?: number
  row: number
  col: number
  formationPosition?: number | null
}

export type LineupPitchPlayer = {
  name: string
  fullName: string
  number?: string
  photoUrl?: string
  playerId?: number
  col: number
  leftPct: number
  overlay?: LineupPlayerMatchOverlay
}

export type LineupPitchRow = {
  row: number
  topPct: number
  players: LineupPitchPlayer[]
}

export type LineupPitchLayout = {
  rows: LineupPitchRow[]
  /** Liste complète triée (numéro puis nom) pour affichage sous le terrain. */
  roster: Array<{ name: string; number?: string }>
}

function parseFormationLines(formation?: string | null): number[] {
  const raw = String(formation ?? '').trim()
  if (!raw) return [1, 4, 4, 2]
  const parts = raw
    .split(/[-/|\s]+/)
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n > 0)
  if (!parts.length) return [1, 4, 4, 2]
  return [1, ...parts]
}

function inferRowColFromFormationPosition(fp: number, lines: number[]): { row: number; col: number } {
  const pos = Math.max(1, Math.min(11, Math.round(fp)))
  let remaining = pos
  for (let i = 0; i < lines.length; i++) {
    if (remaining <= lines[i]) {
      return { row: i + 1, col: remaining }
    }
    remaining -= lines[i]
  }
  return { row: lines.length, col: 1 }
}

/**
 * Espacement égal centré dans la ligne.
 * 2 milieux → près du centre ; 4/5 → bande plus large (pas collés aux bords pour un duo).
 */
function spreadCenteredEqual(count: number, index: number): number {
  if (count <= 1) return 50
  const spanByCount: Record<number, number> = {
    2: 34,
    3: 54,
    4: 72,
    5: 82,
  }
  const span = spanByCount[count] ?? Math.min(82, 18 + count * 14)
  const start = 50 - span / 2
  return start + (index / (count - 1)) * span
}

/**
 * SportMonks numérote `formation_position` droite → gauche (2 = RB, 5 = LB…).
 * On trie dans cet ordre, puis on centre la ligne (évite 2 MD collés à 10 % / 90 %).
 */
function horizontalPctForRow(players: ParsedPlayer[]): Map<ParsedPlayer, number> {
  const out = new Map<ParsedPlayer, number>()
  if (!players.length) return out
  if (players.length === 1) {
    out.set(players[0], 50)
    return out
  }

  const sorted = [...players].sort((a, b) => {
    const fa = a.formationPosition
    const fb = b.formationPosition
    if (fa != null && fb != null && Number.isFinite(fa) && Number.isFinite(fb) && fa !== fb) {
      // fp élevé = gauche écran
      return fb - fa
    }
    // Repli col : col élevée = gauche (LB)
    if (a.col !== b.col) return b.col - a.col
    return a.name.localeCompare(b.name)
  })

  sorted.forEach((p, i) => {
    out.set(p, spreadCenteredEqual(sorted.length, i))
  })
  return out
}

function parseLineupPlayers(
  players: Array<
    | string
    | {
        label: string
        number?: string
        photoUrl?: string
        playerId?: number
        formationField?: string | null
        formationPosition?: number | null
      }
  >,
  formation?: string | null,
): ParsedPlayer[] {
  const lines = parseFormationLines(formation)

  return players
    .slice(0, 11)
    .map((p, index) => {
      if (typeof p === 'string') {
        const { row, col } = inferRowColFromFormationPosition(index + 1, lines)
        return { name: surnameLabel(p), fullName: p, row, col, formationPosition: index + 1 }
      }

      const fullName = p.label
      const ff = p.formationField?.trim()
      if (ff) {
        const [rowRaw, colRaw] = ff.split(':').map((x) => Number(x.trim()))
        if (Number.isFinite(rowRaw) && Number.isFinite(colRaw) && rowRaw > 0 && colRaw > 0) {
          return {
            name: surnameLabel(fullName),
            fullName,
            number: p.number,
            photoUrl: p.photoUrl,
            playerId: p.playerId,
            row: rowRaw,
            col: colRaw,
            formationPosition: p.formationPosition,
          }
        }
      }

      const fp = p.formationPosition ?? index + 1
      const { row, col } = inferRowColFromFormationPosition(fp, lines)
      return {
        name: surnameLabel(fullName),
        fullName,
        number: p.number,
        photoUrl: p.photoUrl,
        playerId: p.playerId,
        row,
        col,
        formationPosition: fp,
      }
    })
    .filter((p) => p.fullName.trim().length > 0)
}

function surnameLabel(name: string): string {
  const cleaned = name.replace(/\s+/g, ' ').trim()
  if (!cleaned) return 'Joueur'
  const parts = cleaned.split(' ')
  const last = parts[parts.length - 1] ?? cleaned
  return last.length >= 2 ? last : cleaned
}

/**
 * Ligne tactique par bande horizontale (flex) — évite le chevauchement des badges absolus.
 */
export function computeLineupPitchLayout(
  players: Array<
    | string
    | {
        label: string
        number?: string
        photoUrl?: string
        playerId?: number
        formationField?: string | null
        formationPosition?: number | null
      }
  >,
  formation?: string | null,
): LineupPitchLayout {
  const parsed = parseLineupPlayers(players, formation)
  if (!parsed.length) return { rows: [], roster: [] }

  const rowKeys = [...new Set(parsed.map((p) => p.row))].sort((a, b) => a - b)
  const rowCount = Math.max(1, rowKeys.length - 1)

  const rows: LineupPitchRow[] = rowKeys.map((rowKey, idx) => {
    const rowPlayers = parsed
      .filter((p) => p.row === rowKey)
      .sort((a, b) => a.col - b.col || a.name.localeCompare(b.name))
    // Moins de marge verte vide haut/bas (bande utile ~12 % → 90 %).
    const topPct = rowCount === 0 ? 50 : 90 - (idx / rowCount) * 78
    const xs = horizontalPctForRow(rowPlayers)
    return {
      row: rowKey,
      topPct,
      players: rowPlayers.map((p) => ({
        name: p.name,
        fullName: p.fullName,
        number: p.number,
        photoUrl: p.photoUrl,
        playerId: p.playerId,
        col: p.col,
        leftPct: xs.get(p) ?? 50,
      })),
    }
  })

  const roster = [...parsed]
    .sort((a, b) => {
      const na = Number(a.number)
      const nb = Number(b.number)
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
      if (Number.isFinite(na) && !Number.isFinite(nb)) return -1
      if (!Number.isFinite(na) && Number.isFinite(nb)) return 1
      return a.name.localeCompare(b.name, 'fr')
    })
    .map((p) => ({ name: p.fullName, number: p.number }))

  return { rows, roster }
}

export function attachLineupOverlaysToLayout(
  layout: LineupPitchLayout,
  resolveOverlay: (player: { playerId?: number; fullName: string }) => LineupPlayerMatchOverlay | undefined,
): LineupPitchLayout {
  return {
    roster: layout.roster,
    rows: layout.rows.map((row) => ({
      ...row,
      players: row.players.map((p) => ({
        ...p,
        overlay: resolveOverlay({ playerId: p.playerId, fullName: p.fullName }),
      })),
    })),
  }
}

/** @deprecated Utiliser computeLineupPitchLayout */
export type LineupBadgePlacement = {
  name: string
  number?: string
  left: number
  top: number
  maxWidthPct: number
}

/** @deprecated Utiliser computeLineupPitchLayout */
export function computeLineupBadgePlacements(
  players: Parameters<typeof computeLineupPitchLayout>[0],
  formation?: string | null,
): LineupBadgePlacement[] {
  const { rows } = computeLineupPitchLayout(players, formation)
  const out: LineupBadgePlacement[] = []
  for (const row of rows) {
    const n = row.players.length
    for (let i = 0; i < n; i++) {
      const p = row.players[i]
      const left = n <= 1 ? 50 : 8 + (i / (n - 1)) * 84
      out.push({
        name: p.name,
        number: p.number,
        left,
        top: row.topPct,
        maxWidthPct: Math.min(22, Math.floor(80 / Math.max(1, n))),
      })
    }
  }
  return out
}

export const LINEUP_FALLBACK_POSITIONS: Array<{ left: number; top: number }> = []
