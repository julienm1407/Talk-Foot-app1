import { competitionThemes } from '../data/competitionThemes'
import { translateSportMonksPhaseLabel } from './sportMonksRoundFr'

export function competitionFullName(competitionId: string, fallback?: string): string {
  return competitionThemes[competitionId]?.name ?? fallback ?? competitionId
}

/** « Regular Season · 13 » → « Ligue 1 · 13e journée ». */
export function formatCompetitionRoundLabel(
  competitionId: string,
  roundName?: string,
  fallbackCompetitionName?: string,
): string {
  const name = competitionFullName(competitionId, fallbackCompetitionName)
  const raw = translateSportMonksPhaseLabel(roundName)
  if (!raw) return name
  const regular =
    raw.match(/regular\s*season\s*[·\-]?\s*(\d{1,2})/i) ??
    raw.match(/(\d{1,2})\s*[·\-]?\s*regular\s*season/i) ??
    raw.match(/(\d{1,2})e\s*journée/i)
  const digitsOnly = /^\d{1,2}$/.test(raw) ? raw : null
  const n = regular?.[1] ?? digitsOnly
  if (n) {
    return `${name} · ${n}e journée`
  }
  if (/^j\d{1,2}$/i.test(raw)) {
    const j = raw.slice(1)
    return `${name} · ${j}e journée`
  }
  return `${name} · ${raw}`
}

/** « J14 » / tour en clair — jamais « L1 » / « C1 ». */
export function compactJourneeLabel(roundName?: string, stageName?: string): string | null {
  const raw = [
    ...new Set(
      [roundName, stageName].map((part) => translateSportMonksPhaseLabel(part)).filter(Boolean),
    ),
  ].join(' ')
  if (!raw) return null
  const roundDigits = /^\s*(\d{1,2})\s*$/.exec(roundName ?? '')?.[1] ?? null
  const regular =
    raw.match(/regular\s*season\s*[·\-]?\s*(\d{1,2})/i) ?? raw.match(/(\d{1,2})\s*[·\-]?\s*regular\s*season/i)
  const j = raw.match(/j(?:ournée)?\s*(\d{1,2})/i) ?? raw.match(/(\d{1,2})e\s*journée/i)
  const digitsOnly = /^\d{1,2}$/.test(raw) ? raw : null
  const n = roundDigits ?? regular?.[1] ?? j?.[1] ?? digitsOnly
  if (n) return `J${Number(n)}`
  return raw.replace(/\s+/g, ' ').slice(0, 28)
}
