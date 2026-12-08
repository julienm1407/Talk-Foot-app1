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
  const out: MatchRecapScorer[] = []
  const seen = new Set<string>()
  for (const h of highlights) {
    if (h.type !== 'But') continue
    const name = h.scorerName?.trim()
    if (!name) continue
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
