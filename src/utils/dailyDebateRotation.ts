import type { Debate } from '../data/debates'
import { DEBATE_QUESTION_BANK } from '../data/debateQuestionBank'
import type { Match } from '../types/match'
import type { FormResult } from '../types/standings'
import { teamIsClub } from './clubIdentity'
import { hubTeamLabel } from './teamCardLabel'
import { parisWallClock, toParisDayKey } from './dailyTokenBonus'
import { matchCalendarDayKeyParis } from './time'
import { readHomeDebateOverride } from './debateEditorialStore'
import {
  readCachedMatchDebateContext,
  type MatchDebateAbsence,
  type MatchDebateContext,
  type MatchDebateRecent,
} from './matchDebateContext'

function dailySeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const WINNER_STYLE_RE =
  /qui gagne|peut-il (gagner|battre)|ton vainqueur|qui a le plus d[’']arguments|qui tient le match|en ce moment\s*:/i

export function debateLooksLikeProno(title: string, excerpt = ''): boolean {
  return WINNER_STYLE_RE.test(`${title} ${excerpt}`)
}

export function debateIsArchived(d: Debate, now = Date.now()): boolean {
  const blob = `${d.title} ${d.excerpt}`.toLowerCase()
  if (/\b(mondial|coupe du monde|cdm 2026|transfert)\b/.test(blob)) return true
  if (d.createdAt) {
    const t = Date.parse(d.createdAt)
    if (Number.isFinite(t) && now - t > 30 * 86_400_000 && (d.messagesCount ?? 0) === 0) return true
  }
  return false
}

export function listBankDebates(): Debate[] {
  return DEBATE_QUESTION_BANK.map((_, i) => bankDebate(i))
}

function bankDebate(index: number): Debate {
  const item = DEBATE_QUESTION_BANK[index % DEBATE_QUESTION_BANK.length]!
  return {
    id: `d-${item.id}`,
    title: item.title,
    excerpt: item.excerpt,
    accent: item.category === 'fun' ? '#f59e0b' : item.category === 'actu' ? '#0ea5e9' : '#e11d48',
    messagesCount: 0,
    participantsCount: 0,
    previewMessages: [],
    featured: false,
    choices: [...item.choices],
  }
}

export function pickDailyDebateOfTheDay(
  ranked: Debate[],
  dayKey = toParisDayKey(),
): Debate | null {
  const pool = ranked.filter((d) => !debateLooksLikeProno(d.title, d.excerpt))
  if (pool.length) {
    const idx = dailySeed(`debate-day:${dayKey}`) % pool.length
    return pool[idx] ?? null
  }
  return bankDebate(dailySeed(`debate-bank:${dayKey}`))
}

function debateTokens(d: Debate): string {
  return `${d.title} ${d.excerpt}`.toLowerCase()
}

function sideKeys(team: Match['home']): string[] {
  return [team.name, team.shortName, team.id]
    .map((s) => s.replace(/\s+/g, ' ').trim().toLowerCase())
    .filter((s) => s.length >= 3)
}

export function debateIsAboutMatch(d: Debate, match: Match): boolean {
  const blob = debateTokens(d)
  return sideKeys(match.home).some((k) => blob.includes(k)) && sideKeys(match.away).some((k) => blob.includes(k))
}

function parisDayOffset(match: Match, now: Date): number {
  const today = matchCalendarDayKeyParis(now)
  const day = matchCalendarDayKeyParis(match.kickoffAt)
  const a = Date.parse(`${today}T12:00:00+01:00`)
  const b = Date.parse(`${day}T12:00:00+01:00`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 99
  return Math.round((b - a) / 86_400_000)
}

function weekdayFr(iso: string): string {
  const w = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' }).format(
    new Date(iso),
  )
  return w
}

function whenForMatch(match: Match, now: Date): { when: string; whenCap: string } {
  if (match.status === 'live') return { when: 'là', whenCap: 'Là' }
  const offset = parisDayOffset(match, now)
  if (offset <= 0) {
    const hour = parisWallClock(new Date(match.kickoffAt)).hour
    if (hour < 12) return { when: 'ce matin', whenCap: 'Ce matin' }
    if (hour < 17) return { when: 'cet après-midi', whenCap: 'Cet après-midi' }
    if (hour < 19) return { when: 'en fin d’après-midi', whenCap: 'En fin d’après-midi' }
    return { when: 'ce soir', whenCap: 'Ce soir' }
  }
  if (offset === 1) return { when: 'demain', whenCap: 'Demain' }
  const day = weekdayFr(match.kickoffAt)
  if (offset <= 6 && (day === 'samedi' || day === 'dimanche')) {
    return { when: 'ce week-end', whenCap: 'Ce week-end' }
  }
  return { when: day, whenCap: day.charAt(0).toUpperCase() + day.slice(1) }
}

type MatchAngle = {
  score: number
  title: string
  excerpt: string
  choices: [string, string] | [string, string, string]
}

function playerLabel(row: MatchDebateAbsence): string {
  return row.name.trim() || row.shortName.trim()
}

function notableAbsences(rows: MatchDebateAbsence[]): MatchDebateAbsence[] {
  return rows.filter((r) => r.kind === 'injury' || r.kind === 'suspension' || r.kind === 'doubt')
}

function parseScoreLine(scoreLine: string): { home: number; away: number } | null {
  const m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(scoreLine.trim())
  if (!m) return null
  return { home: Number(m[1]), away: Number(m[2]) }
}

function teamGoals(row: MatchDebateRecent): { scored: number; conceded: number } | null {
  const score = parseScoreLine(row.scoreLine)
  if (!score) return null
  return row.result === 'D'
    ? { scored: Math.min(score.home, score.away), conceded: Math.max(score.home, score.away) }
    : row.result === 'V'
      ? { scored: Math.max(score.home, score.away), conceded: Math.min(score.home, score.away) }
      : { scored: score.home, conceded: score.away }
}

function isHeavyResult(row: MatchDebateRecent): boolean {
  const goals = teamGoals(row)
  if (!goals) return false
  return Math.abs(goals.scored - goals.conceded) >= 3 || goals.scored + goals.conceded >= 5
}

function streak(form: FormResult[], letter: FormResult): number {
  let n = 0
  for (let i = form.length - 1; i >= 0; i--) {
    if (form[i] !== letter) break
    n += 1
  }
  return n
}

function debateShell(match: Match, angle: MatchAngle): Debate {
  return {
    id: `d-motd-${match.id}`,
    title: angle.title,
    excerpt: angle.excerpt,
    accent: match.home.colors.primary || '#e11d48',
    messagesCount: 0,
    participantsCount: 0,
    previewMessages: [],
    featured: true,
    choices: [...angle.choices],
    matchId: match.id,
  }
}

function absenceAngle(
  team: string,
  opponent: string,
  absence: MatchDebateAbsence,
  when: string,
): MatchAngle {
  const name = playerLabel(absence)
  const reason = absence.reason.trim()
  const doubtful = absence.kind === 'doubt'
  return {
    score: absence.kind === 'suspension' ? 96 : doubtful ? 78 : 92,
    title: doubtful
      ? `${name} incertain : ${team} doit-il déjà changer son plan face à ${opponent} ?`
      : `Sans ${name}, ${team} peut-il tenir face à ${opponent} ?`,
    excerpt: doubtful
      ? `${name} est incertain${reason ? ` (${reason})` : ''}. ${team} joue ${opponent} ${when}.`
      : `${name} est absent${reason ? ` (${reason})` : ''}. ${team} joue ${opponent} ${when}.`,
    choices: doubtful
      ? ['Oui, prévoir sans lui', 'Attendre la dernière minute', 'Non, même plan']
      : ['Oui, le groupe suit', 'Ça va peser', 'Non, trop important'],
  }
}

function recentAngle(team: string, opponentTonight: string, last: MatchDebateRecent, whenCap: string): MatchAngle | null {
  if (!isHeavyResult(last) && !(last.result === 'N' && (teamGoals(last)?.scored ?? 0) >= 3)) return null
  const goals = teamGoals(last)
  if (last.result === 'V' && isHeavyResult(last)) {
    return {
      score: 80,
      title: `Après le ${last.scoreLine} contre ${last.opponent}, ${team} est-il vraiment relancé ?`,
      excerpt: `${team} arrive sur un large succès. ${whenCap}, il retrouve ${opponentTonight}.`,
      choices: ['Oui, vrai déclic', 'Non, adversaire trop faible', 'On verra ce soir'],
    }
  }
  if (last.result === 'D' && isHeavyResult(last)) {
    return {
      score: 84,
      title: `Après le ${last.scoreLine} contre ${last.opponent}, ${team} a-t-il encore la tête au match ?`,
      excerpt: `${team} sort d’une lourde défaite. ${whenCap}, il joue ${opponentTonight}.`,
      choices: ['Oui, réaction attendue', 'Non, trop touché', 'Ça dépend du onze'],
    }
  }
  if (last.result === 'N' && goals && goals.scored >= 3) {
    return {
      score: 74,
      title: `Le ${last.scoreLine} contre ${last.opponent}, ça rassure ${team} avant ${opponentTonight} ?`,
      excerpt: `${team} a pris et mis beaucoup de buts au dernier match. Coup d’envoi ${whenCap.toLowerCase()}.`,
      choices: ['Oui, ça joue', 'Non, trop de buts pris', 'Neutre'],
    }
  }
  return null
}

function buildMatchAngles(
  match: Match,
  now: Date,
  context: MatchDebateContext | null | undefined,
): MatchAngle[] {
  const home = hubTeamLabel(match.home)
  const away = hubTeamLabel(match.away)
  const { when, whenCap } = whenForMatch(match, now)
  const live = match.status === 'live'
  const finished = match.status === 'finished'
  const angles: MatchAngle[] = []
  const ctx = context ?? null

  if (live && match.score) {
    const { home: hs, away: as } = match.score
    if (hs === as) {
      angles.push({
        score: 88,
        title: `À ${hs}-${as}, qui doit prendre plus de risques ?`,
        excerpt: `${home} – ${away} est en cours. Le score est encore ouvert.`,
        choices: [home, away, 'Personne, ça va comme ça'],
      })
    } else {
      const leader = hs > as ? home : away
      angles.push({
        score: 88,
        title: `${leader} mène ${Math.max(hs, as)}-${Math.min(hs, as)} : fermer ou chercher le break ?`,
        excerpt: `${home} – ${away} est en cours.`,
        choices: ['Fermer', 'Chercher le break', 'Changer le plan'],
      })
    }
  }

  if (finished && match.score) {
    const abs = [...(ctx?.absencesHome ?? []), ...(ctx?.absencesAway ?? [])][0]
    angles.push({
      score: 86,
      title: `${home} ${match.score.home}-${match.score.away} ${away} : le match s’est joué sur quoi ?`,
      excerpt: abs
        ? `${playerLabel(abs)} était absent. Le débat porte sur le tournant, pas sur le vainqueur.`
        : `Le débat porte sur le tournant du match, pas sur le vainqueur.`,
      choices: abs ? ['Un fait de jeu', 'Le plan', 'Les absents'] : ['Un fait de jeu', 'Le plan', 'L’intensité'],
    })
  }

  const homeAbs = notableAbsences(ctx?.absencesHome ?? [])
  const awayAbs = notableAbsences(ctx?.absencesAway ?? [])
  if (!finished && homeAbs[0] && awayAbs[0]) {
    angles.push({
      score: 98,
      title: `${playerLabel(homeAbs[0])} et ${playerLabel(awayAbs[0])} absents : qui perd le plus ?`,
      excerpt: `${home} sans ${playerLabel(homeAbs[0])}${homeAbs[0].reason ? ` (${homeAbs[0].reason})` : ''}. ${away} sans ${playerLabel(awayAbs[0])}${awayAbs[0].reason ? ` (${awayAbs[0].reason})` : ''}.`,
      choices: [home, away, 'Les deux pareil'],
    })
  } else if (!finished && homeAbs[0]) {
    angles.push(absenceAngle(home, away, homeAbs[0], when))
  } else if (!finished && awayAbs[0]) {
    angles.push(absenceAngle(away, home, awayAbs[0], when))
  }

  if (!finished) {
    const homeRecent = ctx?.recentHome[0] ? recentAngle(home, away, ctx.recentHome[0], whenCap) : null
    const awayRecent = ctx?.recentAway[0] ? recentAngle(away, home, ctx.recentAway[0], whenCap) : null
    if (homeRecent) angles.push(homeRecent)
    if (awayRecent) angles.push(awayRecent)

    const homeLosses = streak(ctx?.formHome ?? [], 'L')
    const awayLosses = streak(ctx?.formAway ?? [], 'L')
    if (homeLosses >= 3) {
      angles.push({
        score: 76,
        title: `${home} arrive sur ${homeLosses} défaites : crise ou simple passage ?`,
        excerpt: `${whenCap}, ${home} reçoit ${away}.`,
        choices: ['Crise', 'Simple passage', 'Ça dépend de ce soir'],
      })
    }
    if (awayLosses >= 3) {
      angles.push({
        score: 76,
        title: `${away} arrive sur ${awayLosses} défaites : crise ou simple passage ?`,
        excerpt: `${whenCap}, ${away} se déplace chez ${home}.`,
        choices: ['Crise', 'Simple passage', 'Ça dépend de ce soir'],
      })
    }
  }

  if (!finished && ctx?.coachHome && ctx.coachAway) {
    angles.push({
      score: 58,
      title: `${ctx.coachHome} contre ${ctx.coachAway} : qui impose son idée ${when} ?`,
      excerpt: `${home} reçoit ${away} ${when}. Le débat porte sur le plan, pas sur le vainqueur.`,
      choices: [ctx.coachHome, ctx.coachAway, 'Les joueurs trancheront'],
    })
  }

  const sh = ctx?.standingHome
  const sa = ctx?.standingAway
  if (!finished && sh && sa && sh.played >= 8 && Math.abs(sh.rank - sa.rank) <= 2) {
    angles.push({
      score: 62,
      title: `${home} (${sh.rank}e) face à ${away} (${sa.rank}e) : ce match compte d’abord pour quoi ?`,
      excerpt: `${Math.abs(sh.points - sa.points)} point${Math.abs(sh.points - sa.points) > 1 ? 's' : ''} d’écart au classement. ${home} reçoit ${away} ${when}.`,
      choices: ['Le classement', 'Le moral', 'La manière'],
    })
  }

  if (!finished && ctx?.lastH2h) {
    const score = parseScoreLine(ctx.lastH2h.scoreLine)
    if (score && score.home !== score.away) {
      const loser = score.home < score.away ? ctx.lastH2h.homeName : ctx.lastH2h.awayName
      angles.push({
        score: 52,
        title: `Après le ${ctx.lastH2h.scoreLine} de la dernière, ${loser} a-t-il une revanche à prendre ?`,
        excerpt: `Dernière confrontation : ${ctx.lastH2h.homeName} ${ctx.lastH2h.scoreLine} ${ctx.lastH2h.awayName}.`,
        choices: ['Oui, vraie revanche', 'Non, autre match', 'Surtout une question d’orgueil'],
      })
    }
  }

  if (!angles.length) {
    angles.push({
      score: 10,
      title: `${whenCap}, ${home}–${away} : le vrai sujet, c’est quoi ?`,
      excerpt: `${home} reçoit ${away} ${when}.`,
      choices: ['Les absents', 'La forme du moment', 'Le duel des coachs'],
    })
  }

  return angles
}

/** Débat calé sur l’affiche et le contexte du jour — jamais un quiz de formation, jamais le vainqueur. */
export function featuredMatchNightDebate(
  match: Match,
  now: Date = new Date(),
  context: MatchDebateContext | null = readCachedMatchDebateContext(match.id),
): Debate {
  const finished = match.status === 'finished'
  const villaPsg =
    (teamIsClub(match.home, 'avl') && teamIsClub(match.away, 'psg')) ||
    (teamIsClub(match.home, 'psg') && teamIsClub(match.away, 'avl'))
  if (villaPsg && !finished && !context) {
    return {
      id: `d-motd-${match.id}`,
      title: 'Sans Doué ni Kvara, le PSG peut-il faire mal à Villa Park ?',
      excerpt: '',
      accent: match.home.colors.primary || '#e11d48',
      messagesCount: 0,
      participantsCount: 0,
      previewMessages: [],
      featured: true,
      choices: ['Oui facile', 'Ça va être dur', 'Non'],
      matchId: match.id,
    }
  }
  const angles = buildMatchAngles(match, now, context)
  const best = angles.reduce((a, b) => (b.score > a.score ? b : a))
  return debateShell(match, best)
}

function adminPinnedDebate(dayKey: string): Debate | null {
  const o = typeof window === 'undefined' ? null : readHomeDebateOverride(dayKey)
  if (!o?.pinned || !o.title) return null
  return {
    id: 'd-admin-pin',
    title: o.title,
    excerpt: o.excerpt || 'Débat du jour',
    accent: '#e11d48',
    messagesCount: 0,
    participantsCount: 0,
    previewMessages: [],
    featured: true,
    choices: o.choices && o.choices.length >= 2 ? o.choices : undefined,
  }
}

function fillFromBank(out: Debate[], dayKey: string, need: number): void {
  if (need <= 0) return
  const start = dailySeed(`debate-bank:${dayKey}`) % DEBATE_QUESTION_BANK.length
  for (let i = 0; i < DEBATE_QUESTION_BANK.length && out.length < need; i++) {
    const d = bankDebate(start + i)
    if (out.some((x) => x.id === d.id || x.title === d.title)) continue
    out.push({ ...d, featured: out.length === 0 })
  }
}

export function pickHomeDebatesOfTheDay(
  ranked: Debate[],
  board: { featured?: Match | null; clubMatch?: Match | null; weekChocs?: Match[] },
  dayKey = toParisDayKey(),
  now: Date = new Date(),
  context: MatchDebateContext | null = board.featured ? readCachedMatchDebateContext(board.featured.id) : null,
): Debate[] {
  const out: Debate[] = []
  const pinned = adminPinnedDebate(dayKey)
  if (pinned) out.push(pinned)
  const featured = board.featured
  const bigNight = featured && (featured.status === 'upcoming' || featured.status === 'live')
  if (bigNight && !out.length) {
    out.push(featuredMatchNightDebate(featured, now, context))
  }
  fillFromBank(out, dayKey, 3)
  if (!out.length) {
    const fallback = pickDailyDebateOfTheDay(ranked, dayKey)
    if (fallback) out.push(fallback)
  }
  return out.slice(0, 3).map((d, i) => ({ ...d, featured: i === 0 }))
}

/** Match du jour : débat généré sur cette affiche, sinon rotation du catalogue. */
export function pickHomeDebateOfTheDay(
  ranked: Debate[],
  featuredMatch: Match | null | undefined,
  dayKey = toParisDayKey(),
  context: MatchDebateContext | null = featuredMatch ? readCachedMatchDebateContext(featuredMatch.id) : null,
): Debate | null {
  return pickHomeDebatesOfTheDay(ranked, { featured: featuredMatch ?? null }, dayKey, new Date(), context)[0] ?? null
}

export function pickDailyTrendingDebates(
  ranked: Debate[],
  debateOfTheDay: Debate | null,
  topN: number,
  dayKey = toParisDayKey(),
): Debate[] {
  const pool = (debateOfTheDay ? ranked.filter((d) => d.id !== debateOfTheDay.id) : [...ranked]).filter(
    (d) => !debateLooksLikeProno(d.title, d.excerpt),
  )
  if (!pool.length) return []
  const start = dailySeed(`debate-trend:${dayKey}`) % pool.length
  const limit = Math.min(topN, pool.length)
  const out: Debate[] = []
  for (let i = 0; i < limit; i++) {
    out.push(pool[(start + i) % pool.length]!)
  }
  return out
}
