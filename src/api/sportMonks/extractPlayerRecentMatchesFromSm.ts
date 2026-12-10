import { formatSmClubName } from '../../utils/formatSmClubName'
import { smIncludeRows } from './normalizeSmFixtureIncludes'
import { extractCurrentGoalsFromSmFixture } from './transformSportMonksToMatch'
import { smFixtureHomeAwayParticipantIds } from './smFixtureParticipantSides'
import type { SmFixture, SmParticipant } from './types'

export type PlayerRecentMatch = {
  fixtureId: number
  kickoffAt: string
  opponent: string
  opponentLogoUrl?: string
  competition?: string
  competitionLogoUrl?: string
  scoreHome: number
  scoreAway: number
  isHome: boolean
  result: 'W' | 'D' | 'L' | null
  minutes: number | null
  goals: number
  assists: number
  yellow: number
  red: number
  cameOn: boolean
  wentOff: boolean
  /** Note SportMonks du match (souvent /10). */
  rating?: number
  /** Absent du match (données sidelined SportMonks). */
  absence?: 'injured' | 'suspended'
}

function rec(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function num(v: unknown): number | null {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function teamShort(p: SmParticipant | undefined): string {
  const raw = String(p?.name ?? '').trim()
  if (!raw) return 'Adversaire'
  const n = formatSmClubName(raw) ?? raw
  const parts = n.split(/\s+/).filter(Boolean)
  if (/saint-germain/i.test(n)) return 'PSG'
  return parts.length <= 2 ? n : (parts[parts.length - 1] ?? n)
}

function translateMatchCompetition(raw?: string): string | undefined {
  if (!raw) return undefined
  const k = raw.toLowerCase()
  if (/uefa\s*super\s*cup|super\s*cup|supercoupe/.test(k)) return "Supercoupe de l'UEFA"
  if (/champions?\s*league|\bucl\b|ligue des champions/.test(k)) return 'Ligue des champions'
  if (/europa\s*conference|conference\s*league|\buecl\b/.test(k)) return 'Ligue Europa Conférence'
  if (/europa\s*league|\buel\b/.test(k)) return 'Ligue Europa'
  if (/trophee?\s*des\s*champions|trophée des champions/.test(k)) return 'Trophée des Champions'
  if (/coupe\s*de\s*france/.test(k)) return 'Coupe de France'
  if (/ligue\s*1|ligue un/.test(k)) return 'Ligue 1'
  return raw
}

function typeDevName(d: Record<string, unknown>): string {
  const t = rec(d.type)
  return String(t?.developer_name ?? '').trim().toUpperCase()
}

function typeDisplayName(d: Record<string, unknown>): string {
  const t = rec(d.type)
  return String(t?.name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
}

function detailValue(d: Record<string, unknown>): number | null {
  const data = rec(d.data)
  return num(d.value ?? data?.value ?? data?.total ?? d.data)
}

/** Uniquement le code SM exact — `GOAL` dans `GOAL_KICKS` / `SHOTS_ON_GOAL` n’est pas un but. */
function pickExactStat(details: Record<string, unknown>[], names: string[]): number {
  const want = new Set(names.map((n) => n.toUpperCase()))
  for (const d of details) {
    if (!want.has(typeDevName(d))) continue
    const v = detailValue(d)
    if (v != null && v >= 0) return v
  }
  return 0
}

function pickOptionalStat(details: Record<string, unknown>[], names: string[]): number | null {
  const want = new Set(names.map((n) => n.toUpperCase()))
  for (const d of details) {
    if (!want.has(typeDevName(d))) continue
    const v = detailValue(d)
    if (v != null && v > 0) return v
  }
  return null
}

function pickMinutes(details: Record<string, unknown>[]): number | null {
  const exact = pickExactStat(details, ['MINUTES_PLAYED'])
  if (exact > 0) return exact
  for (const d of details) {
    const dev = typeDevName(d)
    const label = typeDisplayName(d)
    if (!dev.includes('MINUTE') && !label.includes('MINUTE')) continue
    if ((dev.includes('EXTRA') || label.includes('EXTRA')) && !dev.includes('PLAYED')) continue
    const v = detailValue(d)
    if (v != null && v >= 0) return v
  }
  return null
}

function appearanceTeamId(row: Record<string, unknown>): number | null {
  return num(row.team_id ?? row.participant_id ?? rec(row.team)?.id ?? rec(row.participant)?.id)
}

function asFixture(raw: unknown): SmFixture | null {
  const f = rec(raw)
  if (!f) return null
  const nested = rec(f.data) ?? f
  if (num(nested.id) == null) return null
  return {
    ...(nested as unknown as SmFixture),
    participants: smIncludeRows<SmParticipant>(nested.participants),
    scores: smIncludeRows(nested.scores),
    sidelined: smIncludeRows(nested.sidelined),
  }
}

function logoFrom(v: unknown): string | undefined {
  const o = rec(v)
  const nested = o ? rec(o.data) ?? o : null
  const path = String(nested?.image_path ?? nested?.logo_path ?? nested?.image ?? '').trim()
  return path || undefined
}

function competitionLabel(fixture: SmFixture): { name?: string; logoUrl?: string } {
  const league = rec((fixture as { league?: unknown }).league)
  const nested = league ? rec(league.data) ?? league : null
  const name = String(nested?.name ?? nested?.short_code ?? '').trim() || undefined
  return { name, logoUrl: logoFrom(nested) }
}

function classifyAbsence(blob: string): 'injured' | 'suspended' | null {
  const t = blob.toLowerCase()
  if (/susp|ban|exclu|carto|red card/.test(t)) return 'suspended'
  if (/injur|bless|ill|maladie|knock|hamstring|knee|ankle|muscle/.test(t)) return 'injured'
  return null
}

function absenceForPlayer(
  fixture: SmFixture,
  playerId: number | null,
): 'injured' | 'suspended' | undefined {
  if (playerId == null) return undefined
  const list = Array.isArray(fixture.sidelined) ? fixture.sidelined : []
  for (const raw of list) {
    const row = rec(raw)
    if (!row) continue
    const sideline = rec(row.sideline) ?? row
    const player = rec(sideline.player) ?? rec(row.player)
    const pid = num(player?.id ?? sideline.player_id ?? row.player_id)
    if (pid !== playerId) continue
    const blob = [
      rec(sideline.type)?.name,
      rec(sideline.type)?.developer_name,
      sideline.category,
      sideline.reason,
      row.category,
      row.reason,
    ]
      .map((x) => (x == null ? '' : String(x)))
      .join(' ')
    const kind = classifyAbsence(blob)
    if (kind) return kind
  }
  return undefined
}

export function extractPlayerRecentMatchesFromSmPlayerPayload(
  payload: unknown,
  opts?: { excludeFixtureId?: number; limit?: number },
): PlayerRecentMatch[] {
  const root = rec(payload)
  if (!root) return []
  const player = rec(root.data) ?? (Array.isArray(root.data) ? rec(root.data[0]) : root)
  if (!player) return []
  const latest = smIncludeRows<Record<string, unknown>>(player.latest)
  const playerId = num(player.id)
  const exclude = opts?.excludeFixtureId
  const limit = opts?.limit ?? 6
  const out: PlayerRecentMatch[] = []

  for (const row of latest) {
    const fixture = asFixture(row.fixture ?? rec(row.fixture)?.data)
    if (!fixture) continue
    const fixtureId = num(fixture.id)
    if (fixtureId == null) continue
    if (exclude != null && fixtureId === exclude) continue

    const sides = smFixtureHomeAwayParticipantIds(fixture)
    const teamId = appearanceTeamId(row)
    const isHome = teamId != null && teamId === sides.homeId
    const isAway = teamId != null && teamId === sides.awayId
    if (!isHome && !isAway) continue

    const score = extractCurrentGoalsFromSmFixture(fixture)
    if (!score) continue

    const parts = fixture.participants ?? []
    const homeP = parts.find((p) => p.id === sides.homeId)
    const awayP = parts.find((p) => p.id === sides.awayId)
    const opponentP = isHome ? awayP : homeP
    const opponent = teamShort(opponentP)
    const opponentLogoUrl = logoFrom(opponentP)
    const comp = competitionLabel(fixture)
    const ours = isHome ? score.home : score.away
    const theirs = isHome ? score.away : score.home
    const result: PlayerRecentMatch['result'] =
      ours > theirs ? 'W' : ours < theirs ? 'L' : 'D'

    const details = smIncludeRows<Record<string, unknown>>(row.details)
    const minutes = pickMinutes(details)
    const goals = pickExactStat(details, ['GOALS'])
    const assists = pickExactStat(details, ['ASSISTS'])
    const yellow = pickExactStat(details, ['YELLOWCARDS', 'YELLOW_CARDS', 'YELLOWCARD'])
    const red = pickExactStat(details, ['REDCARDS', 'RED_CARDS', 'REDCARD'])
    const ratingRaw = pickOptionalStat(details, ['RATING', 'PLAYER_RATING'])
    const rating = ratingRaw != null && ratingRaw <= 10 ? Math.round(ratingRaw * 10) / 10 : undefined
    const cameOn = details.some((d) => {
      const b = `${typeDevName(d)} ${typeDisplayName(d)}`
      return b.includes('SUBSTITUTE IN') || b.includes('SUB IN') || (b.includes('SUBSTITUT') && b.includes('IN'))
    })
    const wentOff = details.some((d) => {
      const b = `${typeDevName(d)} ${typeDisplayName(d)}`
      return b.includes('SUBSTITUTE OUT') || b.includes('SUB OUT') || (b.includes('SUBSTITUT') && b.includes('OUT'))
    })
    const absence =
      (minutes == null || minutes <= 0) && !cameOn
        ? absenceForPlayer(fixture, playerId)
        : undefined

    const kickoffAt = String(fixture.starting_at ?? fixture.name ?? '').trim()

    out.push({
      fixtureId,
      kickoffAt,
      opponent,
      opponentLogoUrl,
      competition: translateMatchCompetition(comp.name) ?? comp.name,
      competitionLogoUrl: comp.logoUrl,
      scoreHome: score.home,
      scoreAway: score.away,
      isHome,
      result,
      minutes,
      goals,
      assists,
      yellow,
      red,
      cameOn,
      wentOff,
      rating,
      absence,
    })
  }

  out.sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt) || b.fixtureId - a.fixtureId)
  return out.slice(0, limit)
}

export function minutesPlayedLabel(m: PlayerRecentMatch): string {
  if (m.minutes == null) return '—′'
  if (m.minutes >= 89 && !m.cameOn) return `${m.minutes}′ · tout le match`
  if (m.cameOn && m.wentOff) return `${m.minutes}′ · entré puis sorti`
  if (m.cameOn) return `${m.minutes}′ · entré`
  if (m.wentOff) return `${m.minutes}′ · sorti`
  if (m.minutes === 0) return '0′ · pas joué'
  return `${m.minutes}′`
}
