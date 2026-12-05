/** Type SportMonks « Player Rating Breakdown » (mail 2 déc. 2026). */
export const SM_RATING_BREAKDOWN_TYPE_ID = 172863

export type RatingBreakdownCategoryId =
  | 'passing'
  | 'attacking'
  | 'duels'
  | 'defense'
  | 'goalkeeper'
  | 'possession'
  | 'discipline'

export type RatingBreakdownRow = {
  id: RatingBreakdownCategoryId
  label: string
  value: number
}

const CATEGORIES: Array<{
  id: RatingBreakdownCategoryId
  label: string
  keys: string[]
}> = [
  { id: 'passing', label: 'Passes', keys: ['PASSING', 'PASS'] },
  { id: 'attacking', label: 'Attaque', keys: ['ATTACKING', 'ATTACK'] },
  { id: 'duels', label: 'Duels', keys: ['DUELS', 'DUEL'] },
  { id: 'defense', label: 'Défense', keys: ['DEFENDING', 'DEFENSE', 'DEFENSIVE'] },
  { id: 'goalkeeper', label: 'Gardien', keys: ['GOALKEEPING', 'GOALKEEPER', 'GK'] },
  { id: 'possession', label: 'Possession', keys: ['POSSESSION'] },
  { id: 'discipline', label: 'Discipline', keys: ['DISCIPLINE'] },
]

function asFiniteNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    const n = Number(raw.replace(',', '.'))
    if (Number.isFinite(n)) return n
  }
  return undefined
}

/** SM met le chiffre dans `data.value`, parfois dans `value`. */
export function smLineupDetailRawValue(detail: {
  value?: unknown
  data?: { value?: unknown } | null
}): unknown {
  if (detail.data && typeof detail.data === 'object' && 'value' in detail.data) {
    return detail.data.value
  }
  return detail.value
}

function parseBreakdownObject(blob: Record<string, unknown>): RatingBreakdownRow[] {
  const out: RatingBreakdownRow[] = []
  const used = new Set<string>()
  for (const cat of CATEGORIES) {
    for (const [rawKey, rawVal] of Object.entries(blob)) {
      const key = rawKey.replace(/[^a-z0-9]/gi, '').toUpperCase()
      if (!cat.keys.some((k) => key === k || key.startsWith(k))) continue
      if (used.has(cat.id)) continue
      const n = asFiniteNumber(rawVal)
      if (n == null) continue
      used.add(cat.id)
      out.push({ id: cat.id, label: cat.label, value: n })
    }
  }
  return out
}

function isBreakdownDetail(detail: {
  type_id?: number
  type?: { id?: number; developer_name?: string; name?: string }
}): boolean {
  if (detail.type_id === SM_RATING_BREAKDOWN_TYPE_ID) return true
  if (detail.type?.id === SM_RATING_BREAKDOWN_TYPE_ID) return true
  const dev = String(detail.type?.developer_name ?? detail.type?.name ?? '')
    .replace(/[\s-]+/g, '_')
    .toUpperCase()
  return dev === 'RATING_BREAKDOWN' || dev === 'PLAYER_RATING_BREAKDOWN'
}

/** Contributions signées à la note (ex. Wirtz : passes +1,14, possession −0,04). */
export function extractRatingBreakdownFromLineupDetails(
  details: Array<{
    type_id?: number
    type?: { id?: number; developer_name?: string; name?: string }
    value?: unknown
    data?: { value?: unknown } | null
  }> | null | undefined,
): RatingBreakdownRow[] {
  if (!details?.length) return []
  for (const d of details) {
    if (!isBreakdownDetail(d)) continue
    const raw = smLineupDetailRawValue(d)
    let blob: unknown = raw
    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      try {
        blob = JSON.parse(raw) as unknown
      } catch {
        continue
      }
    }
    if (!blob || typeof blob !== 'object' || Array.isArray(blob)) continue
    const rows = parseBreakdownObject(blob as Record<string, unknown>)
    if (rows.length) {
      return [...rows].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    }
  }
  return []
}

export function formatRatingBreakdownDelta(value: number): string {
  const abs = Math.abs(value)
  const body = abs.toFixed(2).replace('.', ',')
  if (value > 0) return `+${body}`
  if (value < 0) return `−${body}`
  return `0,00`
}
