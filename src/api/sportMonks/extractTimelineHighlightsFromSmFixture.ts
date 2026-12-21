import type { Highlight } from '../../data/highlights'
import {
  eventInSecondHalf,
  eventMinuteTotal,
  formatEventMinuteLabel,
} from '../../utils/matchEventMinute'
import { isSmExtraTimeEvent, isSmPenaltyShootoutEvent } from '../../utils/matchRegulationScore'
import {
  stillLooksEnglish,
  translateSportMonksLiveTextToFr,
} from '../../utils/translateSportMonksLiveEnToFr'
import { parseSubstitutionFromFreeText } from './extractSubstitutesFromSmFixture'
import { normalizeSmFixtureIncludes } from './normalizeSmFixtureIncludes'
import {
  cardColorFromHighlightText,
  cardCoarseDedupeKey,
  cardEventIdentityKey,
  cardsAreSameCardEvent,
  compactScorerDisplayName,
  isLikelyGeographicFragment,
  isMatchTeamLabel,
  isPlausibleCardPlayerName,
  isPlausibleGoalScorerName,
  parseCardPlayerName,
  parseGoalAssistFromText,
  parseGoalScorerName,
  parseLiveCardRowsFromHighlights,
  parseLiveGoalRowsFromHighlights,
  slugScorer,
  type LiveCardDisplayRow,
  type LiveGoalDisplayRow,
  type LiveGoalTeamHints,
} from '../../utils/liveFootballOdds'
import type { SmFixture, SmFixtureEventRow } from './types'
import { smFixtureHomeAwayParticipantIds } from './smFixtureParticipantSides'

const MAX_ROWS = 400

/** SM n’alimente pas toujours `is_goal` — patterns explicites uniquement (évite les faux « BUT » ambiance). */
function commentLooksLikeGoal(text: string): boolean {
  const u = text.toUpperCase()
  if (u.includes('OWN GOAL') || u.includes('OWNGOAL')) return true
  if (/\bGOAL!\b/.test(u) || /\bGOAL !\b/.test(u)) return true
  if (u.includes('PENALTY') && (u.includes('SCORED') || u.includes('GOAL'))) return true
  if (u.includes('BUT!') || u.includes('BUT !') || u.includes('¡GOL') || u.includes('GOL!')) return true
  return false
}

function displayMinute(row: { minute?: number | null; extra_minute?: number | null; period?: SmFixtureEventRow['period'] }): number {
  return eventMinuteTotal(row)
}

function eventDevLooksLikeCard(u: string): boolean {
  if (u.includes('VAR')) return false
  if (u.includes('GOAL') && !u.includes('CARD')) return false
  if (u.includes('YELLOW')) return true
  if (u.includes('REDCARD') || u.includes('RED_CARD')) return true
  if (u.includes('RED') && u.includes('CARD')) return true
  if (/\bRED\b/.test(u) && !u.includes('SUB') && !u.includes('SAVE')) return true
  return false
}

function cardColorFromEventDev(dev: string): 'yellow' | 'red' {
  const u = dev.toUpperCase()
  if (u.includes('YELLOW') && u.includes('SECOND')) return 'red'
  if (u.includes('RED')) return 'red'
  return 'yellow'
}

export function smEventDevIsPenaltyShootout(dev: string): boolean {
  const u = dev.toUpperCase()
  return u.includes('PENALTY_SHOOTOUT') || u.includes('SHOOTOUT')
}

function eventDevLooksLikeGoal(u: string, ev?: SmFixtureEventRow): boolean {
  if (ev && isSmPenaltyShootoutEvent(ev)) return false
  if (u.includes('GOALKICK') || u.includes('GOAL KICK') || u.includes('GOALKEEPER')) return false
  if (u.includes('DISALLOWED') || u.includes('CANCELLED')) return false
  if (smEventDevIsPenaltyShootout(u)) return false
  if (u.includes('ASSIST') && !u.includes('GOAL')) return false
  if (u.includes('MISSED') && u.includes('PENALTY')) return false
  if (u.includes('PENALTY') && (u.includes('AWARD') || u.includes('CONCEDED'))) return false
  if (u.includes('OWN GOAL') || u.includes('OWNGOAL') || u.includes('OWN-GOAL')) return true
  if (/\bGOAL\b/.test(u)) return true
  if (u.includes('PENALTY') && (u.includes('SCORED') || u.includes('GOAL') || u === 'PENALTY')) return true
  if (/\bGOL\b/.test(u)) return true
  return false
}

function eventDevIsOwnGoal(dev: string): boolean {
  const u = dev.toUpperCase()
  return u.includes('OWN GOAL') || u.includes('OWNGOAL') || u.includes('OWN-GOAL')
}

function commentIsOwnGoal(text: string): boolean {
  const u = text.toUpperCase()
  return u.includes('OWN GOAL') || u.includes('OWNGOAL') || u.includes('OWN-GOAL') || u.includes('CSC')
}

function commentLooksLikeCorner(text: string): boolean {
  const u = text.toUpperCase()
  return u.includes('CORNER') || u.includes('COUP FRANC') || u.includes('FREE KICK')
}

function commentMentionsVar(text: string): boolean {
  return /\bVAR\b/i.test(text)
}

function eventPlayerLabel(ev: SmFixtureEventRow, related = false): string | undefined {
  if (related) {
    const obj = ev.relatedPlayer ?? ev.related_player
    const n = String(obj?.display_name ?? obj?.name ?? ev.related_player_name ?? '').trim()
    return n || undefined
  }
  const n = String(ev.player?.display_name ?? ev.player?.name ?? ev.player_name ?? '').trim()
  return n || undefined
}

function frenchEventSentence(
  ev: SmFixtureEventRow,
  type: Highlight['type'],
  _minuteLabel: string,
  scorerName?: string,
  assistName?: string,
  cardPlayer?: string,
): string {
  const dev = String(ev.type?.developer_name ?? ev.type?.name ?? '').trim()
  const u = dev.toUpperCase()
  // SportMonks : player_id = entrant, related_player_id = sortant.
  if (u.includes('SUBSTITUT') || u === 'SUB' || u.includes('SUBSTITUTION')) {
    const inName = eventPlayerLabel(ev)
    const outName = eventPlayerLabel(ev, true)
    if (inName && outName) return `${inName} entre, ${outName} sort`
    if (inName) return `Entrée de ${inName}`
    if (outName) return `Sortie de ${outName}`
    return 'Remplacement'
  }
  if (type === 'But' && scorerName) {
    const og = eventDevIsOwnGoal(u) ? ' contre son camp' : ''
    const pen = u.includes('PENALTY') && !eventDevIsOwnGoal(u) ? ' (penalty)' : ''
    const assist = assistName ? ` Passe de ${assistName}.` : ''
    return `But de ${scorerName}${og}${pen}.${assist}`
  }
  if (type === 'Carton' && cardPlayer) {
    const color = cardColorFromEventDev(dev) === 'red' ? 'Carton rouge' : 'Carton jaune'
    return `${color} pour ${cardPlayer}.`
  }
  const player = eventPlayerLabel(ev)
  const related = eventPlayerLabel(ev, true)
  if (type === 'Arrêt' || u.includes('SAVE')) {
    if (player && related) return `Arrêt de ${player} sur une frappe de ${related}`
    if (player) return `Arrêt de ${player}`
    return 'Arrêt du gardien'
  }
  if (type === 'Occasion' || u.includes('SHOT') || u.includes('ATTEMPT') || u.includes('CHANCE')) {
    if (player && related) return `Frappe de ${player}, intervention de ${related}`
    if (player) {
      if (u.includes('BLOCK')) return `Tir de ${player} bloqué`
      if (u.includes('MISS') || u.includes('WIDE') || u.includes('OFF TARGET')) return `Tir de ${player} à côté`
      if (u.includes('WOODWORK') || u.includes('POST') || u.includes('BAR')) return `Tir de ${player} sur le montant`
      return `Occasion de ${player}`
    }
    return 'Occasion'
  }
  if (u.includes('CORNER')) {
    return player ? `Corner — ${player}` : 'Corner'
  }
  if (u.includes('OFFSIDE')) {
    return player ? `Hors-jeu — ${player}` : 'Hors-jeu'
  }
  if (u.includes('FOUL')) {
    return player ? `Faute de ${player}` : 'Faute'
  }
  if (type === 'VAR' || u.includes('VAR')) {
    return 'Décision VAR'
  }
  // Pas de collage EN → FR mot à mot : phrase courte depuis le type.
  if (u.includes('KICK') && u.includes('OFF')) return 'Coup d’envoi'
  if (u.includes('HALF') && u.includes('END')) return 'Fin de mi-temps'
  if (u.includes('HALF') && u.includes('START')) return 'Reprise'
  if (u.includes('INJURY')) return player ? `Blessure — ${player}` : 'Blessure'
  return 'Action de match'
}

function highlightTypeFromEventDev(dev: string, ev?: SmFixtureEventRow): Highlight['type'] {
  const u = dev.toUpperCase()
  if (
    u.includes('DISALLOWED') ||
    u.includes('CANCELLED') ||
    u.includes('CANCELED') ||
    u.includes('NO GOAL') ||
    (u.includes('OFFSIDE') && (u.includes('GOAL') || u.includes('VAR') || u.includes('DISALLOW')))
  ) {
    return 'VAR'
  }
  if (eventDevLooksLikeGoal(u, ev)) return 'But'
  if (eventDevLooksLikeCard(u)) return 'Carton'
  if (u.includes('VAR')) return 'VAR'
  if (u.includes('SAVE') || u.includes('GREAT')) return 'Arrêt'
  if (u.includes('CHANCE') || u.includes('SHOT') || u.includes('ATTACK')) return 'Occasion'
  return 'Info'
}

function highlightTypeFromComment(rawComment: string, isImportant: boolean): Highlight['type'] {
  const u = rawComment.toUpperCase()
  if (
    u.includes('DISALLOW') ||
    u.includes('GOAL CANCEL') ||
    u.includes('GOAL ANNUL') ||
    u.includes('BUT REFUS') ||
    u.includes('BUT ANNUL') ||
    u.includes('NO GOAL') ||
    ((u.includes('OFFSIDE') || u.includes('HORS-JEU') || u.includes('HORS JEU')) &&
      (u.includes('GOAL') || u.includes('BUT') || u.includes('VAR')))
  ) {
    return 'VAR'
  }
  if (commentLooksLikeGoal(rawComment)) return 'But'
  if (u.includes('YELLOW') || u.includes('JAUNE') || u.includes('RED') || u.includes('ROUGE')) {
    return 'Carton'
  }
  if (commentMentionsVar(rawComment)) return 'VAR'
  if (u.includes('SAVE') || u.includes('ARRÊT') || u.includes('ARRET')) return 'Arrêt'
  if (
    u.includes('CHANCE') ||
    u.includes('OCCASION') ||
    u.includes('SHOT') ||
    u.includes('TIR') ||
    u.includes('PENALTY')
  ) {
    return 'Occasion'
  }
  if (isImportant) return 'Occasion'
  return 'Info'
}

function goalsAreApiDuplicates(a: Highlight, b: Highlight): boolean {
  if (a.type !== 'But' || b.type !== 'But') return false
  const idA = goalEventIdentityKey(a)
  const idB = goalEventIdentityKey(b)
  if (idA && idB && idA === idB) return true
  const looseA = goalSemanticKey(a)
  const looseB = goalSemanticKey(b)
  if (!looseA || looseB !== looseA) return false
  const oneCommentOneEvent =
    (a.id.startsWith('sm-comment-') && b.id.startsWith('sm-event-')) ||
    (b.id.startsWith('sm-comment-') && a.id.startsWith('sm-event-'))
  if (!oneCommentOneEvent) return false
  return Math.abs((a.minute || 0) - (b.minute || 0)) <= 3
}

function highlightDedupeKey(h: Highlight): string {
  const goalKey = goalEventIdentityKey(h)
  if (goalKey) return `but|${goalKey}`
  const cardKey = cardCoarseDedupeKey(h)
  if (cardKey) {
    const slug = h.scorerName ? slugScorer(h.scorerName) : ''
    return `carton|${cardKey}|${slug}`
  }
  const text = String(h.detail || h.title || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
  return `${h.minute}|${h.type}|${h.side ?? ''}|${text}`
}

const FULLSCREEN_NOISE =
  /\b(but|goal|gol|own|penalty|penal|carton|jaune|rouge|yellow|red|card|var|min|minute|the|a|de|la|le|les|un|une|pour|scored|marque|against)\b/gi

function scorerSlugForHighlight(h: Pick<Highlight, 'scorerName' | 'title' | 'detail'>): string {
  const combined = `${String(h.title ?? '').trim()} ${String(h.detail ?? '').trim()} ${String(h.scorerName ?? '').trim()}`.trim()
  const scorer =
    h.scorerName?.trim() ||
    parseGoalScorerName(combined) ||
    parseGoalScorerName(String(h.detail ?? '')) ||
    parseGoalScorerName(String(h.title ?? ''))
  if (!scorer) return ''
  return slugScorer(compactScorerDisplayName(scorer))
}

/** Identifiant unique d'un but (camp + buteur + minute) — préserve les doublés. */
export function goalEventIdentityKey(
  h: Pick<Highlight, 'type' | 'minute' | 'side' | 'scorerName' | 'title' | 'detail'>,
): string | null {
  if (h.type !== 'But') return null
  const slug = scorerSlugForHighlight(h)
  if (!slug) return null
  const minute = typeof h.minute === 'number' && Number.isFinite(h.minute) ? h.minute : 0
  return `${h.side ?? '?'}|${slug}|${minute}`
}

/** Camp + buteur seulement (rapprochement commentaire SM ↔ événement). */
export function goalSemanticKey(h: Pick<Highlight, 'type' | 'minute' | 'side' | 'scorerName' | 'title' | 'detail'>): string | null {
  if (h.type !== 'But') return null
  const slug = scorerSlugForHighlight(h)
  if (!slug) return null
  return `${h.side ?? '?'}|${slug}`
}

/** Clé stable pour n’afficher qu’une fois un même but / carton / VAR malgré doublons API (ids différents, commentaire + event). */
export function highlightFullscreenDedupeKey(h: Pick<Highlight, 'id' | 'minute' | 'type' | 'title' | 'detail' | 'side' | 'scorerName'>): string {
  const t = String(h.type || '').toLowerCase()
  const bucket = t.includes('but')
    ? 'but'
    : t.includes('carton')
      ? 'carton'
      : t.includes('var')
        ? 'var'
        : 'other'
  const sideKey = h.side ?? ''
  if (bucket === 'but') {
    const identity = goalEventIdentityKey(h as Highlight)
    if (identity) return `but|${identity}`
  }
  if (bucket === 'carton') {
    const slug = scorerSlugForHighlight(h)
    const coarse = cardCoarseDedupeKey(h)
    if (slug) {
      const color = coarse ?? cardColorFromHighlightText(`${h.title ?? ''} ${h.detail ?? ''}`)
      return `carton|${sideKey}|${color}|${slug}`
    }
    if (coarse) return `carton|${coarse}`
  }
  const combined = `${String(h.title ?? '').trim()} ${String(h.detail ?? '').trim()} ${String(h.scorerName ?? '').trim()}`.trim()
  const text = combined
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(FULLSCREEN_NOISE, ' ')
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ')
    .slice(0, 120)
  return `${bucket}|${h.minute}|${sideKey}|${text}`
}

function sideFromParticipant(
  participantId: number | null | undefined,
  homeId: number | undefined,
  awayId: number | undefined,
): 'home' | 'away' | undefined {
  if (participantId == null || !Number.isFinite(participantId)) return undefined
  if (homeId != null && participantId === homeId) return 'home'
  if (awayId != null && participantId === awayId) return 'away'
  return undefined
}

function teamHintsFromSmFixture(
  fixture: SmFixture,
  homeId: number | undefined,
  awayId: number | undefined,
): { home: LiveGoalTeamHints; away: LiveGoalTeamHints } | null {
  const parts = Array.isArray(fixture.participants) ? fixture.participants : []
  let homePart = parts.find((p) => String(p.meta?.location ?? '').toLowerCase() === 'home')
  let awayPart = parts.find((p) => String(p.meta?.location ?? '').toLowerCase() === 'away')
  if (homeId != null && !homePart?.name) homePart = parts.find((p) => p.id === homeId) ?? homePart
  if (awayId != null && !awayPart?.name) awayPart = parts.find((p) => p.id === awayId) ?? awayPart
  const homeName = String(homePart?.name ?? '').trim()
  const awayName = String(awayPart?.name ?? '').trim()
  if (!homeName || !awayName) return null
  return {
    home: {
      name: homeName,
      shortName: homeName.slice(0, 3).toUpperCase(),
      sportMonksTeamId: homePart?.id ?? homeId,
    },
    away: {
      name: awayName,
      shortName: awayName.slice(0, 3).toUpperCase(),
      sportMonksTeamId: awayPart?.id ?? awayId,
    },
  }
}

function cardsAreApiDuplicates(
  a: Highlight,
  b: Highlight,
  home: LiveGoalTeamHints,
  away: LiveGoalTeamHints,
): boolean {
  return cardsAreSameCardEvent(a, b, home, away)
}

function cardPlayerFromEvent(ev: SmFixtureEventRow, dev: string): string | undefined {
  const primary = String(ev.player?.display_name ?? ev.player?.name ?? ev.player_name ?? '').trim()
  if (primary && isPlausibleCardPlayerName(primary)) return primary
  const fromMeta =
    parseCardPlayerName(String(ev.info ?? '')) ||
    parseCardPlayerName(String(ev.addition ?? '')) ||
    parseCardPlayerName(dev)
  if (fromMeta && isPlausibleCardPlayerName(fromMeta)) return fromMeta
  return undefined
}

function scorerFromEvent(ev: SmFixtureEventRow): string | undefined {
  // related_player = passeur (ou sortant) — jamais le buteur.
  const player = String(ev.player?.display_name ?? ev.player?.name ?? ev.player_name ?? '').trim()
  if (player && isPlausibleGoalScorerName(player)) return player
  const dev = String(ev.type?.developer_name ?? ev.type?.name ?? '').trim()
  const fromDev = parseGoalScorerName(dev)
  if (fromDev && isPlausibleGoalScorerName(fromDev)) return fromDev
  return undefined
}

function assistFromEvent(ev: SmFixtureEventRow, scorerName?: string): string | undefined {
  const rp = ev.relatedPlayer ?? ev.related_player
  const fromObj = String(rp?.display_name ?? rp?.name ?? '').trim()
  const fromName = String(ev.related_player_name ?? '').trim()
  const raw = fromObj.length >= 2 ? fromObj : fromName.length >= 2 ? fromName : ''
  if (raw.length < 2) return undefined
  if (
    scorerName &&
    slugScorer(compactScorerDisplayName(raw)) === slugScorer(compactScorerDisplayName(scorerName))
  ) {
    return undefined
  }
  return raw
}

function mergeCardHighlights(primary: Highlight, secondary: Highlight): Highlight {
  const eventRow = primary.id.startsWith('sm-event-')
    ? primary
    : secondary.id.startsWith('sm-event-')
      ? secondary
      : primary
  const other = eventRow === primary ? secondary : primary
  const scorerName = eventRow.scorerName ?? other.scorerName
  const minute = eventRow.minute
  const color = cardColorFromHighlightText(`${eventRow.title ?? ''} ${eventRow.detail ?? ''}`)
  const player = scorerName ?? ''
  return {
    ...eventRow,
    ...(scorerName ? { scorerName } : {}),
    side: eventRow.side ?? other.side,
    title: player || eventRow.title,
    detail: player
      ? `${minute}' · ${color === 'red' ? 'Carton rouge' : 'Carton jaune'} · ${player}`
      : eventRow.detail || other.detail,
  }
}

function cardHighlightQuality(h: Highlight): number {
  let score = 0
  if (h.id.startsWith('sm-event-')) score += 20
  const name = h.scorerName?.trim() ?? ''
  if (name && isPlausibleCardPlayerName(name) && !isLikelyGeographicFragment(name)) {
    score += 10 + name.length
  }
  return score
}

function mergeGoalHighlights(primary: Highlight, secondary: Highlight): Highlight {
  const eventRow = primary.id.startsWith('sm-event-')
    ? primary
    : secondary.id.startsWith('sm-event-')
      ? secondary
      : primary
  const other = eventRow === primary ? secondary : primary
  const scorerName = eventRow.scorerName ?? other.scorerName
  const assistName = eventRow.assistName ?? other.assistName
  return {
    ...eventRow,
    ...(scorerName ? { scorerName } : {}),
    ...(assistName ? { assistName } : {}),
    side: eventRow.side ?? other.side,
    title: scorerName ?? eventRow.title,
    detail: eventRow.detail || other.detail,
  }
}

function shouldKeepTimelineHighlight(h: Highlight): boolean {
  if (h.type === 'But' || h.type === 'Carton' || h.type === 'VAR') return true
  const detail = String(h.detail ?? '').trim()
  if (!detail) return false
  if (stillLooksEnglish(detail)) return false
  const bare = detail.toLowerCase()
  if (h.type === 'Info' && (bare === 'action de match' || bare === 'info')) return false
  if (h.type === 'Occasion' && bare === 'occasion') return false
  if (
    (h.type === 'Info' || h.type === 'Occasion') &&
    /^(hors-jeu|faute|corner|remplacement|arrêt du gardien)$/i.test(bare)
  ) {
    return false
  }
  return true
}

/**
 * Timeline « Moments forts » : événements structurés en priorité, commentaires texte en complément.
 */
export function extractTimelineHighlightsFromSmFixture(
  fixture: SmFixture | null | undefined,
  matchId: string,
): Highlight[] {
  const normalized = normalizeSmFixtureIncludes(fixture)
  if (!normalized) return []

  const { homeId, awayId } = smFixtureHomeAwayParticipantIds(normalized)
  const out: Highlight[] = []

  const events = Array.isArray(normalized.events) ? normalized.events : []
  if (events.length) {
    const sortedEv = [...events].sort((a, b) => {
      const ma = displayMinute(a)
      const mb = displayMinute(b)
      if (ma !== mb) return ma - mb
      return (a.id ?? 0) - (b.id ?? 0)
    })
    const sliceEv = sortedEv.length > MAX_ROWS ? sortedEv.slice(-MAX_ROWS) : sortedEv
    for (const ev of sliceEv) {
      if (isSmPenaltyShootoutEvent(ev)) continue
      const dev = String(ev.type?.developer_name ?? ev.type?.name ?? '').trim()
      const type = highlightTypeFromEventDev(dev, ev)
      const minute = displayMinute(ev)
      const inSecondHalf = eventInSecondHalf(ev, minute)
      const inExtraTime = isSmExtraTimeEvent(ev)
      const minuteLabel = formatEventMinuteLabel(ev) || `${minute}'`
      const side = sideFromParticipant(ev.participant_id, homeId, awayId)
      const scorerName = type === 'But' ? scorerFromEvent(ev) : undefined
      const cardPlayer = type === 'Carton' ? cardPlayerFromEvent(ev, dev) : undefined
      const assistName = type === 'But' ? assistFromEvent(ev, scorerName) : undefined
      let resolvedType = type
      if (type === 'But' && !scorerName) resolvedType = 'Info'
      if (type === 'Carton' && !cardPlayer) resolvedType = 'Info'
      const ownGoal = resolvedType === 'But' && eventDevIsOwnGoal(dev)
      const sentence = frenchEventSentence(ev, resolvedType, minuteLabel, scorerName, assistName, cardPlayer)
      const title =
        resolvedType === 'But' && scorerName
          ? scorerName
          : resolvedType === 'Carton' && cardPlayer
            ? cardPlayer
            : sentence
      const detail = sentence
      out.push({
        id: `sm-event-${ev.id ?? `${minute}-${dev}`}`,
        matchId,
        minute,
        order: ev.id,
        type: resolvedType,
        title,
        detail,
        ...(inSecondHalf ? { inSecondHalf } : {}),
        ...(inExtraTime ? { inExtraTime } : {}),
        ...(side ? { side } : {}),
        ...(scorerName ? { scorerName } : {}),
        ...(cardPlayer ? { scorerName: cardPlayer } : {}),
        ...(assistName ? { assistName } : {}),
        ...(ownGoal ? { ownGoal: true } : {}),
      })
    }
  }

  const comments = Array.isArray(normalized.comments) ? normalized.comments : []
  const withText = comments.filter((c) => String(c.comment ?? '').trim())
  if (withText.length) {
    const sorted = [...withText].sort((a, b) => {
      const ma = displayMinute(a)
      const mb = displayMinute(b)
      if (ma !== mb) return ma - mb
      const oa = a.order ?? a.id ?? 0
      const ob = b.order ?? b.id ?? 0
      if (typeof oa === 'number' && typeof ob === 'number' && oa !== ob) return oa - ob
      return String(a.id ?? '').localeCompare(String(b.id ?? ''))
    })
    const slice = sorted.length > MAX_ROWS ? sorted.slice(-MAX_ROWS) : sorted
    for (const c of slice) {
      const minute = displayMinute(c)
      const inSecondHalf = eventInSecondHalf(c, minute)
      const order = typeof c.order === 'number' ? c.order : typeof c.id === 'number' ? c.id : 0
      const rawComment = String(c.comment ?? '').trim()
      const subParsed = parseSubstitutionFromFreeText(rawComment)
      const scorerName = parseGoalScorerName(rawComment) ?? undefined
      const cardPlayer =
        (() => {
          const parsed = parseCardPlayerName(rawComment)
          return parsed && isPlausibleCardPlayerName(parsed) ? parsed : undefined
        })()
      const looksAssistOnly =
        /\bassist(?:ed)?\s+by\b/i.test(rawComment) && !commentLooksLikeGoal(rawComment) && !c.is_goal
      let type: Highlight['type'] = subParsed
        ? 'Info'
        : looksAssistOnly
          ? 'Info'
          : c.is_goal &&
              !commentLooksLikeCorner(rawComment) &&
              scorerName &&
              isPlausibleGoalScorerName(scorerName) &&
              commentLooksLikeGoal(rawComment)
            ? 'But'
            : highlightTypeFromComment(rawComment, Boolean(c.is_important))
      if (type === 'Carton' && !cardPlayer) type = 'Info'
      if (type === 'But' && (!scorerName || !isPlausibleGoalScorerName(scorerName))) type = 'Info'
      if (type === 'But' && !commentLooksLikeGoal(rawComment) && !c.is_goal) type = 'Info'
      let detail: string
      if (subParsed?.inName && subParsed.outName) {
        detail = `${subParsed.inName} entre, ${subParsed.outName} sort`
      } else {
        const translated = translateSportMonksLiveTextToFr(rawComment)
        if (stillLooksEnglish(translated)) {
          if (type === 'Arrêt') detail = 'Arrêt du gardien'
          else if (type === 'Occasion') {
            if (scorerName && isPlausibleGoalScorerName(scorerName)) detail = `Tir de ${scorerName}`
            else detail = 'Tir ou frappe'
          }
          else if (type === 'VAR') detail = 'Décision VAR'
          else if (type === 'Carton' && cardPlayer) {
            detail = `${cardColorFromHighlightText(rawComment) === 'red' ? 'Carton rouge' : 'Carton jaune'} pour ${cardPlayer}.`
          } else if (type === 'But' && scorerName) {
            detail = `But de ${scorerName}.`
          } else detail = 'Action de match'
        } else {
          detail = translated
        }
      }
      const assistName = type === 'But' ? parseGoalAssistFromText(rawComment) ?? undefined : undefined
      const ownGoal = type === 'But' && commentIsOwnGoal(rawComment)
      out.push({
        id: `sm-comment-${c.id ?? order}-${order}`,
        matchId,
        minute,
        order,
        type,
        title: scorerName ?? cardPlayer ?? (subParsed ? 'Remplacement' : ''),
        detail,
        ...(inSecondHalf ? { inSecondHalf } : {}),
        ...(scorerName ? { scorerName } : {}),
        ...(cardPlayer ? { scorerName: cardPlayer } : {}),
        ...(assistName ? { assistName } : {}),
        ...(ownGoal ? { ownGoal: true } : {}),
      })
    }
  }

  if (!out.length) return []

  const eventGoals = out.filter((h) => h.type === 'But' && h.id.startsWith('sm-event-'))
  const eventCards = out.filter((h) => h.type === 'Carton' && h.id.startsWith('sm-event-'))
  const eventSubs = out.filter(
    (h) =>
      h.id.startsWith('sm-event-') &&
      /entre|sort|remplac|changement/i.test(`${h.title ?? ''} ${h.detail ?? ''}`),
  )
  const cardTeamHints = teamHintsFromSmFixture(normalized, homeId, awayId)

  const withoutDupComments = out.filter((h) => {
    if (h.id.startsWith('sm-comment-') && /entre,.+sort|remplac|changement|substitution/i.test(`${h.detail ?? ''}`)) {
      if (eventSubs.some((ev) => Math.abs((ev.minute ?? 0) - (h.minute ?? 0)) <= 1)) return false
    }
    if (h.type === 'But' && h.id.startsWith('sm-comment-')) {
      if (eventGoals.some((ev) => goalsAreApiDuplicates(h, ev))) return false
      // Même minute : l’événement SM porte le buteur ; le commentaire nomme souvent le passeur.
      if (eventGoals.some((ev) => Math.abs((ev.minute ?? 0) - (h.minute ?? 0)) <= 1)) return false
    }
    if (h.type === 'Carton' && h.id.startsWith('sm-comment-')) {
      if (
        cardTeamHints &&
        eventCards.some((ev) => cardsAreApiDuplicates(h, ev, cardTeamHints.home, cardTeamHints.away))
      ) {
        return false
      }
      const coarse = cardCoarseDedupeKey(h)
      if (coarse && eventCards.some((ev) => cardCoarseDedupeKey(ev) === coarse)) return false
      const name = h.scorerName?.trim() ?? ''
      if (!name || !isPlausibleCardPlayerName(name) || isLikelyGeographicFragment(name)) return false
    }
    return true
  })

  const byKey = new Map<string, Highlight>()
  for (const h of withoutDupComments) {
    if (h.type === 'But') {
      let merged = false
      for (const [k, prev] of byKey.entries()) {
        if (prev.type === 'But' && goalsAreApiDuplicates(prev, h)) {
          byKey.set(k, mergeGoalHighlights(prev, h))
          merged = true
          break
        }
      }
      if (merged) continue
    }
    if (h.type === 'Carton' && cardTeamHints) {
      let merged = false
      for (const [k, prev] of byKey.entries()) {
        if (
          prev.type === 'Carton' &&
          cardsAreApiDuplicates(prev, h, cardTeamHints.home, cardTeamHints.away)
        ) {
          const mergedCard = mergeCardHighlights(prev, h)
          const mergedKey =
            cardEventIdentityKey(mergedCard, cardTeamHints.home, cardTeamHints.away) ??
            cardCoarseDedupeKey(mergedCard) ??
            k
          byKey.delete(k)
          byKey.set(mergedKey, mergedCard)
          merged = true
          break
        }
      }
      if (merged) continue
    }
    const k = highlightDedupeKey(h)
    const prev = byKey.get(k)
    if (!prev) {
      byKey.set(k, h)
      continue
    }
    if (h.type === 'But' && prev.type === 'But') {
      byKey.set(k, mergeGoalHighlights(prev, h))
      continue
    }
    if (h.type === 'Carton' && prev.type === 'Carton') {
      const merged = mergeCardHighlights(prev, h)
      byKey.set(cardCoarseDedupeKey(merged) ?? k, merged)
      continue
    }
    const prevIsEvent = prev.id.startsWith('sm-event-')
    const nextIsEvent = h.id.startsWith('sm-event-')
    if (!prevIsEvent && nextIsEvent) byKey.set(k, h)
    else if (prevIsEvent && nextIsEvent && h.scorerName && !prev.scorerName) byKey.set(k, h)
    else if (cardHighlightQuality(h) > cardHighlightQuality(prev)) byKey.set(k, h)
  }

  const mergedCardsByCoarse = new Map<string, Highlight>()
  const nonCardMerged: Highlight[] = []
  for (const h of byKey.values()) {
    if (h.type !== 'Carton') {
      nonCardMerged.push(h)
      continue
    }
    const cardKey =
      (cardTeamHints && cardEventIdentityKey(h, cardTeamHints.home, cardTeamHints.away)) ||
      cardCoarseDedupeKey(h)
    if (!cardKey) {
      nonCardMerged.push(h)
      continue
    }
    const prev = mergedCardsByCoarse.get(cardKey)
    if (!prev) {
      mergedCardsByCoarse.set(cardKey, h)
      continue
    }
    mergedCardsByCoarse.set(
      cardKey,
      cardHighlightQuality(h) > cardHighlightQuality(prev) ? h : prev,
    )
  }

  const merged = [...nonCardMerged, ...mergedCardsByCoarse.values()]
    .filter(shouldKeepTimelineHighlight)
    .sort((a, b) => {
      if (a.minute !== b.minute) return a.minute - b.minute
      return (a.order ?? 0) - (b.order ?? 0)
    })
  return merged.length > MAX_ROWS ? merged.slice(-MAX_ROWS) : merged
}

/** Buteurs + minute directement depuis les événements SM (repli si la timeline commentaires ne suffit pas). */
export function extractLiveGoalDisplayRowsFromSmFixture(
  fixture: SmFixture | null | undefined,
  home: LiveGoalTeamHints,
  away: LiveGoalTeamHints,
  scoreHint?: { home: number; away: number },
): LiveGoalDisplayRow[] {
  const normalized = normalizeSmFixtureIncludes(fixture)
  if (!normalized) return []
  const { homeId, awayId } = smFixtureHomeAwayParticipantIds(normalized)
  const rows: Highlight[] = []
  for (const ev of normalized.events ?? []) {
    const dev = String(ev.type?.developer_name ?? ev.type?.name ?? '').trim()
    if (!eventDevLooksLikeGoal(dev.toUpperCase(), ev)) continue
    const minute = displayMinute(ev)
    const inSecondHalf = eventInSecondHalf(ev, minute)
    const inExtraTime = isSmExtraTimeEvent(ev)
    const minuteLabel = formatEventMinuteLabel(ev) || `${minute}'`
    const side = sideFromParticipant(ev.participant_id, homeId, awayId)
    const scorerName = scorerFromEvent(ev)
    if (!scorerName) continue
    if (isMatchTeamLabel(scorerName, home, away)) continue
    const ownGoal = eventDevIsOwnGoal(dev)
    const assistName = ownGoal ? undefined : assistFromEvent(ev, scorerName)
    rows.push({
      id: `sm-event-goal-${ev.id ?? minute}`,
      matchId: 'direct',
      minute,
      type: 'But',
      title: scorerName,
      detail: `${minuteLabel} · ${scorerName}`,
      ...(inSecondHalf ? { inSecondHalf } : {}),
      ...(inExtraTime ? { inExtraTime } : {}),
      ...(side ? { side } : {}),
      scorerName,
      ...(assistName ? { assistName } : {}),
      ...(ownGoal ? { ownGoal: true } : {}),
    })
  }
  const fromEvents = parseLiveGoalRowsFromHighlights(rows, home, away, scoreHint)
  if (fromEvents.length > 0) return fromEvents
  const timeline = extractTimelineHighlightsFromSmFixture(normalized, 'direct')
  return parseLiveGoalRowsFromHighlights(
    timeline.filter((h) => h.type === 'But'),
    home,
    away,
    scoreHint,
  )
}

/** Cartons + minute sous le score (style Flashscore). */
export function extractLiveCardDisplayRowsFromSmFixture(
  fixture: SmFixture | null | undefined,
  home: LiveGoalTeamHints,
  away: LiveGoalTeamHints,
): LiveCardDisplayRow[] {
  const normalized = normalizeSmFixtureIncludes(fixture)
  if (!normalized) return []
  const { homeId, awayId } = smFixtureHomeAwayParticipantIds(normalized)
  const rows: Highlight[] = []
  for (const ev of normalized.events ?? []) {
    const dev = String(ev.type?.developer_name ?? ev.type?.name ?? '').trim()
    const u = dev.toUpperCase()
    if (!eventDevLooksLikeCard(u)) continue
    const minute = displayMinute(ev)
    const inSecondHalf = eventInSecondHalf(ev, minute)
    const minuteLabel = formatEventMinuteLabel(ev) || `${minute}'`
    const side = sideFromParticipant(ev.participant_id, homeId, awayId)
    const playerName = cardPlayerFromEvent(ev, dev)
    if (!playerName || isMatchTeamLabel(playerName, home, away)) continue
    const color = cardColorFromEventDev(dev)
    rows.push({
      id: `sm-event-card-${ev.id ?? minute}-${color}`,
      matchId: 'direct',
      minute,
      type: 'Carton',
      title: playerName,
      detail: `${minuteLabel} · ${color === 'red' ? 'Carton rouge' : 'Carton jaune'} · ${playerName}`,
      ...(inSecondHalf ? { inSecondHalf } : {}),
      ...(side ? { side } : {}),
      scorerName: playerName,
    })
  }
  const fromEvents = parseLiveCardRowsFromHighlights(rows, home, away)
  if (fromEvents.length > 0) return fromEvents
  const timeline = extractTimelineHighlightsFromSmFixture(normalized, 'direct')
  return parseLiveCardRowsFromHighlights(
    timeline.filter((h) => h.type === 'Carton'),
    home,
    away,
  )
}
