import { competitionThemes } from '../data/competitionThemes'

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
  const raw = roundName?.trim()
  if (!raw) return name
  const regular = raw.match(/regular\s*season\s*[·\-]?\s*(\d{1,2})/i)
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
  const raw = `${roundName ?? ''} ${stageName ?? ''}`.trim()
  if (!raw) return null
  const regular = raw.match(/regular\s*season\s*[·\-]?\s*(\d{1,2})/i)
  const j = raw.match(/j(?:ournée)?\s*(\d{1,2})/i)
  const digitsOnly = /^\d{1,2}$/.test(raw) ? raw : null
  const n = regular?.[1] ?? j?.[1] ?? digitsOnly
  if (n) return `J${Number(n)}`
  return raw.replace(/\s+/g, ' ').slice(0, 28)
}
