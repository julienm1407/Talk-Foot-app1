import { useEffect, useRef } from 'react'
import type { Highlight } from '../data/highlights'
import type { Match } from '../types/match'
import { cardColorFromHighlightText } from '../utils/liveFootballOdds'
import type { TribunePollOption } from '../lib/supabase/tribunePolls'
import { postOfficialTribune } from '../lib/supabase/tribunePolls'
import { isTalkFootMultiplexId } from '../utils/talkFootMatchOfTheDay'
import { matchCalendarDayKeyParis } from '../utils/time'
import { translateSportMonksLiveTextToFr } from '../utils/translateSportMonksLiveEnToFr'
import {
  decisionPollKey,
  isPenaltyAwardText,
  isPenaltyMissedText,
  isPenaltyShootoutContext,
  penaltyIncidentKey,
} from '../utils/tribuneOfficialEvents'
import { collectTribunePollPlayerNames, rankMotmPollNames } from '../utils/tribuneMotmPoll'
import { formatGoalEventMinute } from '../utils/matchEventMinute'
import type { SmFixture } from '../api/sportMonks/types'

function isRealGoalHighlight(h: Highlight): boolean {
  if (h.id.startsWith('sm-comment-')) return false
  const raw = `${h.title ?? ''} ${h.detail ?? ''} ${h.type ?? ''}`
  if (
    /\b(but it|goes to the (right|left)|goes wide|goes over|off target|saved by|blocked|missed)\b/i.test(
      raw,
    )
  ) {
    return false
  }
  if (h.type === 'But') return true
  return /\b(goal|scored|marque)\b/i.test(raw)
}

function slugifySubKey(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 48)
}

/** « Konsa entre, Saliba sort » — une seule formulation. */
function formatSubstitutionOfficialBody(raw: string): string {
  const t = String(raw ?? '').trim()
  if (!t) return ''
  const entreSort = t.match(/^(.+?)\s+entre,\s*(.+?)\s+sort\.?$/i)
  if (entreSort) return `${entreSort[1]!.trim()} entre, ${entreSort[2]!.trim()} sort`
  const remplace = t.match(/^(.+?)\s+remplace\s+(.+?)\.?$/i)
  if (remplace) return `${remplace[1]!.trim()} entre, ${remplace[2]!.trim()} sort`
  const remplacePar = t.match(/^(.+?)\s+remplac[ée]\s+par\s+(.+?)\.?$/i)
  if (remplacePar) return `${remplacePar[2]!.trim()} entre, ${remplacePar[1]!.trim()} sort`
  const comesOn = t.match(/^(.+?)\s+comes on for\s+(.+?)\.?$/i)
  if (comesOn) return `${comesOn[1]!.trim()} entre, ${comesOn[2]!.trim()} sort`
  return t
    .replace(/^(changement|remplacement)\s*(pour|:)?\s*/i, '')
    .replace(/\.\s*$/, '')
    .trim()
}

type EnsurePoll = (input: {
  question: string
  options: TribunePollOption[]
  kind: string
  triggerKey: string
  officialBody?: string
  minute?: number | null
}) => Promise<void>

function playerOptions(labels: string[], prefix: string): TribunePollOption[] {
  return labels.filter(Boolean).map((label, i) => ({ id: `${prefix}-${i}`, label }))
}

export function useTribuneAutoPolls({
  match,
  status,
  minute,
  homeScore,
  awayScore,
  highlights,
  homeStarters,
  awayStarters,
  fixture,
  ensurePoll,
}: {
  match: Match | null
  status: string
  minute: number
  homeScore: number
  awayScore: number
  highlights: Highlight[]
  homeStarters: string[]
  awayStarters: string[]
  fixture?: SmFixture | null
  ensurePoll: EnsurePoll
}) {
  const primed = useRef(false)
  const incidentsPrimed = useRef(false)
  const seenKeys = useRef(new Set<string>())

  useEffect(() => {
    primed.current = false
    incidentsPrimed.current = false
    seenKeys.current = new Set()
  }, [match?.id])

  useEffect(() => {
    if (!match?.id) return
    if (isTalkFootMultiplexId(match.id)) return
    if (status !== 'live') return
    if (!primed.current) {
      primed.current = true
      return
    }

    const fire = (key: string, payload: Parameters<EnsurePoll>[0]) => {
      if (seenKeys.current.has(key)) return
      seenKeys.current.add(key)
      void ensurePoll(payload)
    }

    const kickoffMs = match.kickoffAt ? Date.parse(match.kickoffAt) : Number.NaN
    const kickoffElapsedMs = Number.isFinite(kickoffMs) ? Date.now() - kickoffMs : 0
    const goalAlreadyScored =
      homeScore + awayScore > 0 || highlights.some((h) => isRealGoalHighlight(h))
    const kickoffWindowOpen = !Number.isFinite(kickoffMs) || (kickoffElapsedMs >= 0 && kickoffElapsedMs <= 12 * 60 * 1000)
    if (minute >= 1 && minute <= 8 && !goalAlreadyScored && kickoffWindowOpen) {
      fire(`kickoff:${match.id}`, {
        kind: 'kickoff_first_goal',
        triggerKey: `kickoff:${match.id}`,
        question: 'Qui marque en premier ?',
        options: [
          { id: 'home', label: match.home.shortName },
          { id: 'away', label: match.away.shortName },
          { id: 'none', label: 'Personne' },
        ],
        officialBody: `Coup d’envoi ! Sondage : qui marque en premier ?`,
        minute: 1,
      })
    }

    if (minute >= 45 && minute < 50) {
      const pool = collectTribunePollPlayerNames({ homeStarters, awayStarters, fixture })
      const opts = playerOptions(pool, 'off')
      if (opts.length >= 2) {
        fire(`ht:v2:${match.id}`, {
          kind: 'ht_off',
          triggerKey: `ht:v2:${match.id}`,
          question: 'Qui doit sortir ?',
          options: opts,
          officialBody: 'Mi-temps — sondage : qui doit sortir ? Tous les joueurs sont proposés.',
          minute: 45,
        })
      }
    }

    if (minute >= 80) {
      const motm = rankMotmPollNames({
        homeStarters,
        awayStarters,
        highlights,
        fixture,
        max: 6,
      })
      const fallback = collectTribunePollPlayerNames({ homeStarters, awayStarters, fixture }).slice(0, 6)
      const names = motm.length >= 2 ? motm : fallback
      const opts = [
        ...playerOptions(names, 'motm'),
        { id: 'motm-other', label: 'Autre' },
      ]
      if (names.length >= 2) {
        fire(`motm:v4:${match.id}`, {
          kind: 'motm',
          triggerKey: `motm:v4:${match.id}`,
          question: 'C’est qui, l’homme du match ?',
          options: opts,
          officialBody:
            '80e minute — homme du match : titulaires + entrés (triés par note), 6 choix + Autre.',
          minute: 80,
        })
      }
    }
  }, [
    match,
    status,
    minute,
    homeScore,
    awayScore,
    homeStarters,
    awayStarters,
    highlights,
    fixture,
    ensurePoll,
  ])

  useEffect(() => {
    if (!match?.id || status !== 'live') return
    if (isTalkFootMultiplexId(match.id)) return
    if (!incidentsPrimed.current) {
      if (highlights.length === 0) return
      incidentsPrimed.current = true
      for (const h of highlights) {
        const raw = `${h.title ?? ''} ${h.detail ?? ''} ${h.type ?? ''}`
        const min = typeof h.minute === 'number' ? h.minute : null
        if (isPenaltyAwardText(raw) && !isPenaltyShootoutContext(raw, min)) {
          seenKeys.current.add(decisionPollKey(match.id, 'pen', min))
        }
        if (cardColorFromHighlightText(raw) === 'red' || /rouge|red card/i.test(raw)) {
          seenKeys.current.add(decisionPollKey(match.id, 'red', min))
        }
      }
      return
    }
    for (const h of highlights) {
      const raw = `${h.title ?? ''} ${h.detail ?? ''} ${h.type ?? ''}`
      const min = typeof h.minute === 'number' ? h.minute : null
      if (isPenaltyShootoutContext(raw, min)) continue
      const red = cardColorFromHighlightText(raw) === 'red' || /rouge|red card/i.test(raw)
      const pen = isPenaltyAwardText(raw)
      if (!red && !pen) continue
      const key = decisionPollKey(match.id, red ? 'red' : 'pen', min)
      if (seenKeys.current.has(key)) continue
      seenKeys.current.add(key)
      void ensurePoll({
        kind: 'decision',
        triggerKey: key,
        question: 'Décision juste ?',
        options: [
          { id: 'yes', label: 'Oui' },
          { id: 'no', label: 'Non' },
        ],
        officialBody: `${red ? 'Carton rouge' : 'Penalty'} ${min ?? ''}’ — sondage : décision juste ?`,
        minute: min,
      })
    }
  }, [highlights, match, status, ensurePoll])
}

export function useTribuneOfficialMatchPosts({
  match,
  status,
  highlights,
  homeName,
  awayName,
}: {
  match: Match | null
  status: string
  highlights: Highlight[]
  homeName: string
  awayName: string
}) {
  const primed = useRef(false)
  const seenKeys = useRef(new Set<string>())
  useEffect(() => {
    primed.current = false
    seenKeys.current = new Set()
  }, [match?.id])

  useEffect(() => {
    if (!match?.id || status !== 'upcoming') return
    if (isTalkFootMultiplexId(match.id)) return
    const todayKey = matchCalendarDayKeyParis(new Date())
    if (matchCalendarDayKeyParis(match.kickoffAt) !== todayKey) return
    const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date())
    void postOfficialTribune(
      match.id,
      `Question du salon · ${day} 🎯 : ton score exact ?`,
      0,
      `salon-q:score:${match.id}:${todayKey}`,
    )
  }, [match?.id, match?.kickoffAt, status])

  useEffect(() => {
    if (!match?.id || status !== 'live') return
    if (isTalkFootMultiplexId(match.id)) return
    if (!primed.current) {
      if (highlights.length === 0) return
      primed.current = true
      for (const h of highlights) {
        seenKeys.current.add(h.id)
        const raw = `${h.title ?? ''} ${h.detail ?? ''} ${h.type ?? ''}`
        const min = typeof h.minute === 'number' ? h.minute : null
        if (isPenaltyMissedText(raw)) seenKeys.current.add(penaltyIncidentKey(match.id, min, 'miss'))
        else if (isPenaltyAwardText(raw)) seenKeys.current.add(penaltyIncidentKey(match.id, min, 'award'))
      }
      return
    }
    for (const h of highlights) {
      if (seenKeys.current.has(h.id)) continue
      seenKeys.current.add(h.id)
      const raw = `${h.title ?? ''} ${h.detail ?? ''} ${h.type ?? ''}`
      const min = typeof h.minute === 'number' ? h.minute : null
      if (isPenaltyShootoutContext(raw, min)) continue
      const team = h.side === 'home' ? homeName : h.side === 'away' ? awayName : ''
      const frDetail = translateSportMonksLiveTextToFr(String(h.detail || h.title || '').trim())
      if (isRealGoalHighlight(h)) {
        const scorer = h.scorerName?.trim()
        const key = `goal:${match.id}:${min}:${(scorer ?? '').toLowerCase()}`
        if (seenKeys.current.has(key)) continue
        seenKeys.current.add(key)
        const minLabel =
          typeof h.minute === 'number'
            ? formatGoalEventMinute(h.minute, {
                inSecondHalf: h.inSecondHalf,
                inExtraTime: h.inExtraTime,
              }) || `${h.minute}'`
            : "?'"
        void postOfficialTribune(
          match.id,
          `${minLabel} BUT${team ? ` ${team}` : ''}${scorer ? ` — ${scorer}` : frDetail ? ` — ${frDetail}` : ''}`.trim(),
          min,
          key,
        )
      } else if (cardColorFromHighlightText(raw) === 'red' || /rouge|red card/i.test(raw)) {
        const key = `red:${match.id}:${min}`
        if (seenKeys.current.has(key)) continue
        seenKeys.current.add(key)
        const minLabel =
          typeof h.minute === 'number'
            ? formatGoalEventMinute(h.minute, {
                inSecondHalf: h.inSecondHalf,
                inExtraTime: h.inExtraTime,
              }) || `${h.minute}'`
            : "?'"
        void postOfficialTribune(match.id, `${minLabel} Carton rouge${team ? ` ${team}` : ''}`, min, key)
      } else if (isPenaltyMissedText(raw)) {
        const key = penaltyIncidentKey(match.id, min, 'miss')
        if (seenKeys.current.has(key)) continue
        seenKeys.current.add(key)
        void postOfficialTribune(
          match.id,
          `${min ?? '?'}’ Penalty raté${team ? ` — ${team}` : ''}`.trim(),
          min,
          key,
        )
      } else if (isPenaltyAwardText(raw)) {
        const key = penaltyIncidentKey(match.id, min, 'award')
        if (seenKeys.current.has(key)) continue
        seenKeys.current.add(key)
        void postOfficialTribune(match.id, `${min ?? '?'}’ Penalty${team ? ` ${team}` : ''}`, min, key)
      } else if (/changement|substitution|remplacé|replaced|remplace|comes on for|entre,.+sort/i.test(raw)) {
        // Un seul post / événement SM (évite commentaire + event).
        if (h.id.startsWith('sm-comment-')) continue
        const eventKey = h.id.startsWith('sm-event-')
          ? `sub-event:${match.id}:${h.id}`
          : `sub:${match.id}:${min}:${slugifySubKey(frDetail)}`
        if (seenKeys.current.has(eventKey)) continue
        seenKeys.current.add(eventKey)
        const minLabel =
          typeof h.minute === 'number'
            ? formatGoalEventMinute(h.minute, {
                inSecondHalf: h.inSecondHalf,
                inExtraTime: h.inExtraTime,
              }) || `${h.minute}'`
            : "?'"
        const body = formatSubstitutionOfficialBody(frDetail || String(h.detail ?? h.title ?? ''))
        const teamPart = team ? ` ${team}` : ''
        void postOfficialTribune(
          match.id,
          body
            ? `🔁 ${minLabel}${teamPart} : ${body}`
            : `🔁 ${minLabel} Remplacement${teamPart}`.trim(),
          min,
          eventKey,
        )
      }
    }
  }, [highlights, match, status, homeName, awayName])
}
