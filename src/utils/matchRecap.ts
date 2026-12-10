import type { Highlight } from '../data/highlights'
import type { Match } from '../types/match'
import { formatGoalScorerLabel } from './liveFootballOdds'
import { formatGoalEventMinute } from './matchEventMinute'

export type MatchRecapScorer = {
  name: string
  minute?: number
  side?: 'home' | 'away'
  assistName?: string
  inSecondHalf?: boolean
  inExtraTime?: boolean
}

export type MatchRecapTopMessage = {
  username: string
  text: string
  likes: number
}

export type MatchRecapAmbiance = {
  line: string
}

export type MatchRecapModel = {
  match: Match
  scorers: MatchRecapScorer[]
  bestBettorName: string | null
  topMessages: MatchRecapTopMessage[]
  correctPronos: number
  ambiance?: MatchRecapAmbiance | null
}

export function scorersFromHighlights(highlights: Highlight[]): MatchRecapScorer[] {
  const goals = highlights.filter((h) => {
    if (h.type !== 'But') return false
    const name = h.scorerName?.trim()
    if (!name) return false
    const blob = `${h.title ?? ''} ${h.detail ?? ''}`.toLowerCase()
    // Passeurs / assists seuls exclus — but, penalty, c.s.c. uniquement.
    if (/\bassist/i.test(blob) && !/\bbut\b|goal|penalty|c\.?s\.?c|contre son camp|own ?goal/i.test(blob)) {
      return false
    }
    return true
  })

  // Préférer les événements structurés SM aux commentaires.
  const preferred = goals.some((h) => h.id.startsWith('sm-event-'))
    ? goals.filter((h) => h.id.startsWith('sm-event-'))
    : goals

  const out: MatchRecapScorer[] = []
  const seen = new Set<string>()
  const assistNames = new Set(
    preferred
      .map((h) => h.assistName?.trim().toLowerCase())
      .filter((n): n is string => Boolean(n)),
  )

  for (const h of preferred) {
    const name = h.scorerName?.trim()
    if (!name) continue
    // Si un « buteur » n’est que le passeur d’un autre but à la même minute → ignorer.
    if (
      assistNames.has(name.toLowerCase()) &&
      preferred.some(
        (o) =>
          o !== h &&
          o.minute === h.minute &&
          o.assistName?.trim().toLowerCase() === name.toLowerCase() &&
          o.scorerName?.trim().toLowerCase() !== name.toLowerCase(),
      )
    ) {
      continue
    }
    const assist = h.assistName?.trim() || undefined
    const key = `${h.side ?? ''}:${name.toLowerCase()}:${h.minute ?? ''}:${h.ownGoal ? 'og' : ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      name,
      minute: h.minute,
      side: h.side,
      ...(assist ? { assistName: assist } : {}),
      ...(h.inSecondHalf ? { inSecondHalf: true } : {}),
      ...(h.inExtraTime ? { inExtraTime: true } : {}),
    })
  }
  return out
}

export function formatScorersLine(scorers: MatchRecapScorer[]): string {
  if (!scorers.length) return ''
  return scorers
    .map((s) => {
      const label = formatGoalScorerLabel(s.name, s.assistName)
      if (s.minute == null) return label
      const minLabel =
        formatGoalEventMinute(s.minute, {
          inSecondHalf: s.inSecondHalf,
          inExtraTime: s.inExtraTime,
        }) || `${s.minute}'`
      return `${label} ${minLabel}`
    })
    .join(' · ')
}
