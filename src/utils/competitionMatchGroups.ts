import type { Match } from '../types/match'
import { MATCH_DISPLAY_TIME_ZONE, matchCalendarDayKeyParis } from './time'
import { translateSportMonksPhaseLabel } from './sportMonksRoundFr'

export function matchRoundNumber(match: Match): number {
  const raw = `${match.roundName ?? ''} ${match.stageName ?? ''}`.trim()
  const roundDigits = /^\s*(\d{1,2})\s*$/.exec(match.roundName ?? '')?.[1] ?? null
  const regular =
    raw.match(/regular\s*season\s*[·\-]?\s*(\d{1,2})/i) ?? raw.match(/(\d{1,2})\s*[·\-]?\s*regular\s*season/i)
  const j = raw.match(/j(?:ournée)?\s*(\d{1,2})/i)
  const digits = /^\d{1,2}$/.test(raw) ? raw : null
  const n = Number(roundDigits ?? regular?.[1] ?? j?.[1] ?? digits ?? 0)
  return Number.isFinite(n) ? n : 0
}

export function matchRoundHeading(match: Match, n = matchRoundNumber(match)): string {
  if (n > 0) return `Journée ${n}`
  return translateSportMonksPhaseLabel(match.roundName || match.stageName || 'Matchs') || 'Matchs'
}

export function formatCompetitionDayHeading(iso: string): string {
  const s = new Intl.DateTimeFormat('fr-FR', {
    timeZone: MATCH_DISPLAY_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso))
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function uniqueRoundNumbers(matches: Match[]): number[] {
  return [...new Set(matches.map(matchRoundNumber).filter((n) => n > 0))].sort((a, b) => a - b)
}

export function groupMatchesByDay(matches: Match[]): { dayKey: string; heading: string; matches: Match[] }[] {
  const map = new Map<string, Match[]>()
  const sorted = [...matches].sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
  for (const m of sorted) {
    const k = matchCalendarDayKeyParis(m.kickoffAt)
    const list = map.get(k) ?? []
    list.push(m)
    map.set(k, list)
  }
  return [...map.entries()].map(([, list]) => ({
    dayKey: matchCalendarDayKeyParis(list[0]!.kickoffAt),
    heading: formatCompetitionDayHeading(list[0]!.kickoffAt),
    matches: list,
  }))
}
