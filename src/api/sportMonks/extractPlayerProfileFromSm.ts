import { formatSmClubName } from '../../utils/formatSmClubName'
import { smIncludeRows } from './normalizeSmFixtureIncludes'
import { extractPlayerRecentMatchesFromSmPlayerPayload, type PlayerRecentMatch } from './extractPlayerRecentMatchesFromSm'
import { aggregatePlayerCareerFromLineups } from './aggregatePlayerCareerFromLineups'

export type PlayerSeasonStat = { key: string; label: string; value: string }

export type PlayerSeasonBlock = {
  key: string
  tabLabel: string
  seasonLabel?: string
  stats: PlayerSeasonStat[]
}

export type PlayerPitchSlot =
  | 'gk'
  | 'def-l'
  | 'def-c'
  | 'def-r'
  | 'mid-l'
  | 'mid-c'
  | 'mid-r'
  | 'att-l'
  | 'att-c'
  | 'att-r'

export type PlayerCareerSpell = {
  team: string
  /** Id équipe SportMonks quand connu (lineups / teams). */
  teamSmId?: number
  logoUrl?: string
  start?: string
  end?: string | null
  current: boolean
  /** Prêt (pas un transfert définitif). */
  loan?: boolean
  /** club | national | unknown — best-effort (pas de donnée inventée). */
  scope?: 'club' | 'national' | 'unknown'
  matches?: number
  starts?: number
  minutes?: number
  goals?: number
  assists?: number
  yellow?: number
  red?: number
  cleanSheets?: number
  penaltiesScored?: number
  penaltiesMissed?: number
  shots?: number
  shotsOnTarget?: number
  /** Provenance des totaux club (transparence si SM stats saison incomplètes). */
  statsSource?: 'lineups' | 'season_statistics' | 'unavailable'
}

export type PlayerTransfer = {
  date?: string
  fromTeam?: string
  fromLogoUrl?: string
  toTeam?: string
  toLogoUrl?: string
  amountLabel?: string
  kind?: 'transfer' | 'loan' | 'end_loan'
}

export type PlayerTrophyKind = 'winner' | 'runner' | 'other'

export type PlayerTrophyRow = {
  title: string
  team?: string
  teamLogo?: string
  season?: string
  kind: PlayerTrophyKind
}

export type PlayerTrophyGroup = {
  team: string
  logoUrl?: string
  items: PlayerTrophyRow[]
}

export type PlayerProfile = {
  name: string
  photoUrl?: string
  country?: string
  countryFlagUrl?: string
  currentTeam?: string
  currentTeamLogo?: string
  position?: string
  pitchSlot: PlayerPitchSlot
  dateOfBirth?: string
  age?: number
  height?: string
  weight?: string
  foot?: string
  seasonLabel?: string
  seasonStats: PlayerSeasonStat[]
  /** Onglets saison (Toutes + compétitions de la saison courante). */
  seasonBlocks: PlayerSeasonBlock[]
  career: PlayerCareerSpell[]
  transfers: PlayerTransfer[]
  /** Uniquement si SportMonks la fournit (pas de scraping Transfermarkt). */
  marketValueLabel?: string
  trophies: PlayerTrophyRow[]
  trophyGroups: PlayerTrophyGroup[]
  matches: PlayerRecentMatch[]
}

function rec(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function unwrap(v: unknown): Record<string, unknown> | null {
  const o = rec(v)
  if (!o) return null
  return rec(o.data) ?? o
}

function num(v: unknown): number | null {
  if (v == null) return null
  if (typeof v === 'number' && Number.isFinite(v)) return v
  const nested = rec(v)
  if (nested) return num(nested.value ?? nested.total)
  const n = Number(String(v).replace(',', '.').replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

function str(v: unknown): string | undefined {
  const s = String(v ?? '').trim()
  return s || undefined
}

function named(v: unknown): string | undefined {
  const o = unwrap(v)
  return str(o?.name ?? o?.display_name ?? o?.developer_name)
}

function namedTeam(v: unknown): string | undefined {
  return formatSmClubName(named(v))
}

/** SportMonks v3 renvoie souvent `fromteam` / `toteam` en minuscules. */
function transferSide(row: Record<string, unknown>, side: 'from' | 'to'): unknown {
  if (side === 'from') return row.fromTeam ?? row.fromteam ?? row.from_team ?? row.team_from
  return row.toTeam ?? row.toteam ?? row.to_team ?? row.team_to
}

function typeDev(d: Record<string, unknown>): string {
  const t = unwrap(d.type)
  return String(t?.developer_name ?? t?.name ?? '')
    .trim()
    .toUpperCase()
}

function detailNum(d: Record<string, unknown>): number | null {
  return num(d.value ?? rec(d.data)?.value ?? rec(d.data)?.total ?? d.data)
}

function formatCmKg(raw: unknown, unit: 'cm' | 'kg'): string | undefined {
  const s = str(raw)
  if (!s) return undefined
  if (/[a-z]/i.test(s)) return s
  const n = num(s)
  return n != null ? `${n} ${unit}` : s
}

function ageFromDob(iso: string): number | undefined {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return undefined
  const born = new Date(t)
  const now = new Date()
  let age = now.getFullYear() - born.getFullYear()
  const m = now.getMonth() - born.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < born.getDate())) age -= 1
  return age >= 14 && age <= 60 ? age : undefined
}

function formatDob(iso: string): string | undefined {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return undefined
  return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatYear(raw: unknown): string | undefined {
  const s = str(raw)
  if (!s) return undefined
  const y = s.slice(0, 4)
  return /^\d{4}$/.test(y) ? y : s
}

function endDateStillOpen(raw: unknown): boolean {
  const s = str(raw)
  if (!s) return true
  const t = Date.parse(s)
  if (!Number.isNaN(t)) return t > Date.now()
  const y = Number(String(formatYear(s) ?? '').slice(0, 4))
  return Number.isFinite(y) && y >= new Date().getFullYear()
}

function transferKindOf(row: Record<string, unknown>): 'transfer' | 'loan' | 'end_loan' {
  const type = unwrap(row.type)
  const blob = `${type?.developer_name ?? ''} ${type?.name ?? ''} ${row.type_id ?? ''} ${row.amount ?? ''}`.toLowerCase()
  if (/loan|pr[eê]t/.test(blob) && /end|return|retour|back/.test(blob)) return 'end_loan'
  if (/loan|pr[eê]t|\b218\b/.test(blob)) return 'loan'
  return 'transfer'
}

function translateFoot(raw: string): string {
  const k = raw.toLowerCase()
  if (k.includes('left') || k.includes('gauch')) return 'Pied gauche'
  if (k.includes('right') || k.includes('droit')) return 'Pied droit'
  if (k.includes('both') || k.includes('two') || k.includes('ambi')) return 'Ambidextre'
  return raw
}

function translatePosition(raw: string): string {
  const k = raw.toLowerCase().trim()
  const map: [RegExp, string][] = [
    [/goalkeeper|^gk\b|gardien/, 'Gardien'],
    [/centre.?back|center.?back|^cb\b/, 'Défenseur central'],
    [/left.?back|^lb\b/, 'Latéral gauche'],
    [/right.?back|^rb\b/, 'Latéral droit'],
    [/wing.?back/, 'Piston'],
    [/defensive.?mid|defensive midfielder|^dm\b/, 'Milieu défensif'],
    [/attacking.?mid|^am\b|^cam\b/, 'Milieu offensif'],
    [/central.?mid|^cm\b/, 'Milieu'],
    [/left.?mid|^lm\b/, 'Milieu gauche'],
    [/right.?mid|^rm\b/, 'Milieu droit'],
    [/left.?wing|^lw\b/, 'Ailier gauche'],
    [/right.?wing|^rw\b/, 'Ailier droit'],
    [/second.?striker/, 'Second attaquant'],
    [/centre.?forward|center.?forward|striker|^st\b|^cf\b/, 'Attaquant'],
    [/^attack(er|ing)?$|forward/, 'Attaquant'],
    [/midfield|midfielder/, 'Milieu'],
    [/defend|defender/, 'Défenseur'],
  ]
  for (const [re, label] of map) {
    if (re.test(k)) return label
  }
  return raw
}

function translateCompetitionLabel(raw: string): string {
  const k = raw.toLowerCase()
  if (/uefa\s*super\s*cup|super\s*cup|supercoupe/.test(k)) return "Supercoupe de l'UEFA"
  if (/champions?\s*league|\bucl\b|ligue des champions/.test(k)) return 'Ligue des champions'
  if (/europa\s*conference|conference\s*league|\buecl\b/.test(k)) return 'Ligue Europa Conférence'
  if (/europa\s*league|\buel\b/.test(k)) return 'Ligue Europa'
  if (/trophee?\s*des\s*champions|trophée des champions/.test(k)) return 'Trophée des Champions'
  if (/coupe\s*de\s*france/.test(k)) return 'Coupe de France'
  if (/ligue\s*1|ligue un/.test(k)) return 'Ligue 1'
  if (/premier\s*league|\bepl\b/.test(k)) return 'Premier League'
  if (/la\s*liga|laliga/.test(k)) return 'La Liga'
  if (/serie\s*a/.test(k)) return 'Serie A'
  if (/bundesliga/.test(k)) return 'Bundesliga'
  return raw
}

function competitionTabKey(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const SEASON_STAT_ORDER: { keys: string[]; label: string }[] = [
  { keys: ['APPEARANCES', 'MATCHES', 'GAMES_PLAYED'], label: 'Matchs' },
  { keys: ['GOALS'], label: 'Buts' },
  { keys: ['ASSISTS'], label: 'Passes D' },
  { keys: ['YELLOWCARDS', 'YELLOW_CARDS'], label: 'Jaunes' },
  { keys: ['REDCARDS', 'RED_CARDS'], label: 'Rouges' },
  { keys: ['SAVES'], label: 'Arrêts' },
  { keys: ['CLEAN_SHEETS', 'CLEANSHEET'], label: 'Cleansheets' },
  { keys: ['RATING'], label: 'Note' },
  { keys: ['MINUTES_PLAYED'], label: 'Minutes' },
]

function imagePath(v: unknown): string | undefined {
  const o = unwrap(v)
  if (!o) {
    const direct = str(v)
    return direct && /^https?:\/\//i.test(direct) ? direct : undefined
  }
  return str(o.image_path) ?? str(o.logo_path) ?? str(o.image)
}

function trophyKind(name: string | undefined): PlayerTrophyKind {
  const k = (name ?? '').toLowerCase()
  if (/runner|finalist|vice/.test(k)) return 'runner'
  if (/winner|champion|vainqueur/.test(k)) return 'winner'
  return 'other'
}

function positionSlotFromName(raw: string): PlayerPitchSlot {
  const k = raw.toLowerCase()
  if (/goalkeeper|^gk\b|gardien/.test(k)) return 'gk'
  if (/left.?back|^lb\b/.test(k)) return 'def-l'
  if (/right.?back|^rb\b/.test(k)) return 'def-r'
  if (/centre.?back|center.?back|^cb\b|defend/.test(k)) return 'def-c'
  if (/left.?wing|^lw\b|left.?mid|^lm\b/.test(k)) return /wing|forward|attack/.test(k) ? 'att-l' : 'mid-l'
  if (/right.?wing|^rw\b|right.?mid|^rm\b/.test(k)) return /wing|forward|attack/.test(k) ? 'att-r' : 'mid-r'
  if (/attacking.?mid|^am\b|^cam\b/.test(k)) return 'mid-c'
  if (/defensive.?mid|^dm\b/.test(k)) return 'mid-c'
  if (/central.?mid|^cm\b|midfield/.test(k)) return 'mid-c'
  if (/second.?striker|centre.?forward|center.?forward|striker|^st\b|^cf\b|forward|attack/.test(k)) return 'att-c'
  return 'mid-c'
}

function pickFoot(metadata: Record<string, unknown>[]): string | undefined {
  for (const row of metadata) {
    const blob = `${typeDev(row)} ${named(row.type) ?? ''}`
    if (!/FOOT|PIED/.test(blob)) continue
    const values = row.values ?? row.value ?? rec(row.data)?.value ?? rec(row.data)?.values
    const text = Array.isArray(values)
      ? values.map((x) => str(x) ?? named(x) ?? '').filter(Boolean).join(' ')
      : str(values) ?? named(values)
    if (text) return translateFoot(text)
  }
  return undefined
}

function seasonSortKey(block: Record<string, unknown>): number {
  const season = unwrap(block.season)
  return num(block.season_id ?? season?.id ?? season?.name) ?? 0
}

function appearancesInBlock(details: Record<string, unknown>[]): number {
  for (const d of details) {
    if (!['APPEARANCES', 'MATCHES', 'GAMES_PLAYED', 'MINUTES_PLAYED'].includes(typeDev(d))) continue
    const v = detailNum(d)
    if (v != null) return v
  }
  return 0
}

function statsFromByDev(byDev: Map<string, number>): PlayerSeasonStat[] {
  const stats: PlayerSeasonStat[] = []
  const used = new Set<string>()
  for (const row of SEASON_STAT_ORDER) {
    for (const key of row.keys) {
      const v = byDev.get(key)
      if (v == null || used.has(row.label)) continue
      used.add(row.label)
      const value = key === 'RATING' ? v.toFixed(1).replace('.', ',') : String(Math.round(v))
      stats.push({ key, label: row.label, value })
      break
    }
  }
  return stats
}

function detailsToByDev(details: Record<string, unknown>[]): Map<string, number> {
  const byDev = new Map<string, number>()
  for (const d of details) {
    const v = detailNum(d)
    if (v == null) continue
    byDev.set(typeDev(d), v)
  }
  return byDev
}

function mergeByDev(into: Map<string, number>, from: Map<string, number>) {
  const fromRating = from.get('RATING')
  for (const [key, v] of from) {
    if (key === 'RATING') continue
    into.set(key, (into.get(key) ?? 0) + v)
  }
  if (fromRating != null) {
    const prev = into.get('RATING')
    into.set('RATING', prev == null ? fromRating : (prev + fromRating) / 2)
  }
}

function extractSeasonBlocks(player: Record<string, unknown>): {
  label?: string
  stats: PlayerSeasonStat[]
  blocks: PlayerSeasonBlock[]
} {
  const blocks = smIncludeRows<Record<string, unknown>>(player.statistics)
    .map((b) => rec(b))
    .filter((b): b is Record<string, unknown> => Boolean(b))
    .filter((b) => smIncludeRows(b.details).length > 0)
    .sort(
      (a, b) =>
        seasonSortKey(b) - seasonSortKey(a) ||
        appearancesInBlock(smIncludeRows(b.details)) - appearancesInBlock(smIncludeRows(a.details)),
    )

  if (!blocks.length) return { stats: [], blocks: [] }

  const latestKey = seasonSortKey(blocks[0]!)
  const seasonName = str(unwrap(blocks[0]!.season)?.name)
  const peer = blocks.filter((b) => {
    if (latestKey > 0 && seasonSortKey(b) === latestKey) return true
    if (seasonName && str(unwrap(b.season)?.name) === seasonName) return true
    return false
  })
  const seasonPeer = peer.length ? peer : [blocks[0]!]

  const byComp = new Map<string, { label: string; byDev: Map<string, number> }>()
  const allByDev = new Map<string, number>()

  for (const block of seasonPeer) {
    const season = unwrap(block.season)
    const leagueRaw = named(season?.league)
    const league = leagueRaw ? translateCompetitionLabel(leagueRaw) : 'Autres'
    const details = smIncludeRows<Record<string, unknown>>(block.details)
    const byDev = detailsToByDev(details)
    mergeByDev(allByDev, byDev)
    const prev = byComp.get(league)
    if (!prev) byComp.set(league, { label: league, byDev: new Map(byDev) })
    else mergeByDev(prev.byDev, byDev)
  }

  const seasonBlocks: PlayerSeasonBlock[] = [
    {
      key: 'all',
      tabLabel: 'Toutes compétitions',
      seasonLabel: seasonName ? `Saison ${seasonName}` : undefined,
      stats: statsFromByDev(allByDev),
    },
  ]

  const preferredOrder = ['Ligue 1', 'Ligue des champions', "Supercoupe de l'UEFA", 'Coupe de France', 'Ligue Europa']
  const compLabels = [...byComp.keys()].sort((a, b) => {
    const ia = preferredOrder.indexOf(a)
    const ib = preferredOrder.indexOf(b)
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    return a.localeCompare(b, 'fr')
  })

  for (const label of compLabels) {
    const row = byComp.get(label)
    if (!row) continue
    const stats = statsFromByDev(row.byDev)
    if (!stats.length) continue
    seasonBlocks.push({
      key: competitionTabKey(label),
      tabLabel: label,
      seasonLabel: [label, seasonName].filter(Boolean).join(' · ') || undefined,
      stats,
    })
  }

  const all = seasonBlocks[0]!
  return {
    label: all.seasonLabel ?? seasonName,
    stats: all.stats,
    blocks: seasonBlocks,
  }
}

/**
 * Totaux club depuis les blocs `statistics` (repli si lineups absents).
 *
 * SportMonks : chaque compétition a souvent son propre `season_id` — on regroupe
 * aussi par nom de saison (ex. 2024/2025) pour détecter un bloc « overall ».
 * Si overall + compétitions : on prend le max (overall vs somme comps) pour
 * éviter le double-compte ET le sous-compte quand les comps sont partielles.
 */
function teamStatsTotals(player: Record<string, unknown>): Map<string, { matches: number; goals: number }> {
  type Cell = { matches: number; goals: number }
  // teamKey -> seasonGroupKey -> leagueKey -> stats
  const nested = new Map<string, Map<string, Map<string, Cell>>>()

  for (const raw of smIncludeRows<Record<string, unknown>>(player.statistics)) {
    const block = rec(raw)
    if (!block) continue
    const team = namedTeam(block.team)
    if (!team) continue
    const tKey = teamKey(team)
    const seasonName = str(unwrap(block.season)?.name) ?? ''
    const seasonId = num(block.season_id) ?? seasonSortKey(block)
    // Groupe par année de saison quand dispo (L1+UCL+CdF même année).
    const seasonKey = seasonName || (seasonId > 0 ? `s${seasonId}` : 'unknown')
    const leagueObj = unwrap(unwrap(block.season)?.league) ?? unwrap(block.league)
    const leagueId = num(leagueObj?.id)
    const leagueName = named(leagueObj)
    const leagueKey =
      leagueId != null
        ? `l${leagueId}`
        : leagueName
          ? `n:${teamKey(leagueName)}`
          : 'overall'

    const details = smIncludeRows<Record<string, unknown>>(block.details)
    let matches = 0
    let goals = 0
    for (const d of details) {
      const key = typeDev(d)
      const v = detailNum(d)
      if (v == null) continue
      if (['APPEARANCES', 'MATCHES', 'GAMES_PLAYED'].includes(key)) matches = Math.max(matches, v)
      if (key === 'GOALS') goals = Math.max(goals, v)
    }
    if (matches <= 0 && goals <= 0) continue

    let bySeason = nested.get(tKey)
    if (!bySeason) {
      bySeason = new Map()
      nested.set(tKey, bySeason)
    }
    let byLeague = bySeason.get(seasonKey)
    if (!byLeague) {
      byLeague = new Map()
      bySeason.set(seasonKey, byLeague)
    }
    const prev = byLeague.get(leagueKey) ?? { matches: 0, goals: 0 }
    byLeague.set(leagueKey, {
      matches: Math.max(prev.matches, matches),
      goals: Math.max(prev.goals, goals),
    })
  }

  const map = new Map<string, { matches: number; goals: number }>()
  for (const [tKey, bySeason] of nested) {
    let matches = 0
    let goals = 0
    for (const byLeague of bySeason.values()) {
      let compsM = 0
      let compsG = 0
      let overallM = 0
      let overallG = 0
      let hasComps = false
      let hasOverall = false
      for (const [leagueKey, cell] of byLeague) {
        if (leagueKey === 'overall') {
          hasOverall = true
          overallM = Math.max(overallM, cell.matches)
          overallG = Math.max(overallG, cell.goals)
        } else {
          hasComps = true
          compsM += cell.matches
          compsG += cell.goals
        }
      }
      if (hasOverall && hasComps) {
        matches += Math.max(overallM, compsM)
        goals += Math.max(overallG, compsG)
      } else if (hasOverall) {
        matches += overallM
        goals += overallG
      } else {
        matches += compsM
        goals += compsG
      }
    }
    if (matches > 0 || goals > 0) map.set(tKey, { matches, goals })
  }

  // Alias nom affiché → même totaux (lookup carrière).
  for (const raw of smIncludeRows<Record<string, unknown>>(player.statistics)) {
    const block = rec(raw)
    const team = namedTeam(block?.team)
    if (!team) continue
    const tKey = teamKey(team)
    const totals = map.get(tKey)
    if (totals) map.set(team, totals)
  }
  return map
}

function teamSmIdOf(v: unknown): number | undefined {
  const o = unwrap(v)
  const id = num(o?.id ?? o?.team_id)
  return id != null && id > 0 ? id : undefined
}

function inferTeamScope(team: Record<string, unknown> | null | undefined): 'club' | 'national' | 'unknown' {
  if (!team) return 'unknown'
  if (team.national_team === true || team.national_team === 1 || team.national_team === '1') return 'national'
  if (team.national_team === false || team.national_team === 0 || team.national_team === '0') return 'club'
  const t = String(team.type ?? team.team_type ?? '').toLowerCase()
  if (t.includes('national')) return 'national'
  return 'unknown'
}

function teamKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

function isYouthOrReserveTeam(name: string): boolean {
  const n = name.toLowerCase()
  if (/\bu(1[5-9]|2[0-3])\b/.test(n)) return true
  if (/\b(youth|r[ée]serve|academy|f[ée]minin|women)\b/.test(n)) return true
  if (/\sii$/i.test(name.trim()) || /\s[bB]$/.test(name.trim())) return true
  return false
}

function extractCareer(player: Record<string, unknown>): PlayerCareerSpell[] {
  const statsByTeam = teamStatsTotals(player)
  const lineupByTeamId = aggregatePlayerCareerFromLineups({ data: player })
  const byTeam = new Map<string, PlayerCareerSpell>()
  const keyBySmId = new Map<number, string>()

  const applySeasonStats = (spell: PlayerCareerSpell, nameKey: string, rawName?: string) => {
    const totals =
      statsByTeam.get(nameKey) ?? statsByTeam.get(spell.team) ?? (rawName ? statsByTeam.get(rawName) : undefined)
    if (!totals) return
    if (spell.statsSource === 'lineups') return
    spell.matches = totals.matches || spell.matches
    spell.goals = totals.goals || spell.goals
    spell.statsSource = totals.matches || totals.goals ? 'season_statistics' : spell.statsSource
  }

  const applyLineupStats = (spell: PlayerCareerSpell, teamSmId?: number) => {
    const id = teamSmId ?? spell.teamSmId
    if (id == null) return
    const totals = lineupByTeamId.get(id)
    if (!totals || (totals.matches <= 0 && totals.goals <= 0)) return
    spell.teamSmId = id
    spell.matches = totals.matches
    spell.starts = totals.starts || undefined
    spell.minutes = totals.minutes || undefined
    spell.goals = totals.goals
    spell.assists = totals.assists || undefined
    spell.yellow = totals.yellow || undefined
    spell.red = totals.red || undefined
    spell.cleanSheets = totals.cleanSheets || undefined
    spell.penaltiesScored = totals.penaltiesScored || undefined
    spell.penaltiesMissed = totals.penaltiesMissed || undefined
    spell.shots = totals.shots || undefined
    spell.shotsOnTarget = totals.shotsOnTarget || undefined
    spell.statsSource = 'lineups'
  }

  const upsert = (opts: {
    team?: string
    teamSmId?: number
    logoUrl?: string
    start?: string
    end?: string | null
    current?: boolean
    loan?: boolean
    scope?: 'club' | 'national' | 'unknown'
  }) => {
    const team = formatSmClubName(opts.team) ?? opts.team?.trim()
    if (!team) return
    if (isYouthOrReserveTeam(team)) return
    const key = teamKey(team)
    const prev = byTeam.get(key)
    if (!prev) {
      const spell: PlayerCareerSpell = {
        team,
        teamSmId: opts.teamSmId,
        logoUrl: opts.logoUrl,
        start: opts.start,
        end: opts.current ? null : (opts.end ?? null),
        current: Boolean(opts.current),
        loan: opts.loan || undefined,
        scope: opts.scope ?? 'unknown',
        statsSource: 'unavailable',
      }
      applySeasonStats(spell, key, opts.team)
      applyLineupStats(spell, opts.teamSmId)
      if (opts.teamSmId) keyBySmId.set(opts.teamSmId, key)
      byTeam.set(key, spell)
      return
    }
    if (!prev.logoUrl && opts.logoUrl) prev.logoUrl = opts.logoUrl
    if (opts.teamSmId && !prev.teamSmId) prev.teamSmId = opts.teamSmId
    if (opts.scope && prev.scope === 'unknown') prev.scope = opts.scope
    if (opts.loan) prev.loan = true
    if (opts.start && (!prev.start || opts.start < prev.start)) prev.start = opts.start
    if (opts.current) {
      prev.current = true
      prev.end = null
    } else if (opts.end) {
      if (prev.current) {
        /* keep current open */
      } else if (!prev.end || opts.end > prev.end) {
        prev.end = opts.end
      }
    }
    applySeasonStats(prev, key, opts.team)
    applyLineupStats(prev, opts.teamSmId ?? prev.teamSmId)
    if (opts.teamSmId) keyBySmId.set(opts.teamSmId, key)
  }

  // 1) Transferts d’abord = vraie chronologie (Rennes → Dortmund → Barça → PSG).
  const transferRows = smIncludeRows<Record<string, unknown>>(player.transfers)
    .map((raw) => rec(raw))
    .filter((row): row is Record<string, unknown> => Boolean(row))
    .sort((a, b) => {
      const da = Date.parse(String(a.date ?? a.completed_at ?? a.starting_at ?? a.created_at ?? '')) || 0
      const db = Date.parse(String(b.date ?? b.completed_at ?? b.starting_at ?? b.created_at ?? '')) || 0
      return da - db
    })

  if (transferRows.length) {
    const first = transferRows[0]!
    const firstFrom = namedTeam(transferSide(first, 'from'))
    const firstYear = formatYear(first.date ?? first.completed_at ?? first.starting_at ?? first.created_at)
    // Club d’origine : début inconnu, fin = 1er transfert.
    upsert({
      team: firstFrom,
      teamSmId: teamSmIdOf(transferSide(first, 'from')),
      logoUrl: imagePath(transferSide(first, 'from')),
      end: firstYear,
      current: false,
      scope: 'club',
    })
    for (let i = 0; i < transferRows.length; i++) {
      const row = transferRows[i]!
      const year = formatYear(row.date ?? row.completed_at ?? row.starting_at ?? row.created_at)
      const toTeam = namedTeam(transferSide(row, 'to'))
      const nextYear =
        i + 1 < transferRows.length
          ? formatYear(
              transferRows[i + 1]!.date ??
                transferRows[i + 1]!.completed_at ??
                transferRows[i + 1]!.starting_at ??
                transferRows[i + 1]!.created_at,
            )
          : undefined
      const isLast = i === transferRows.length - 1
      const kind = transferKindOf(row)
      upsert({
        team: toTeam,
        teamSmId: teamSmIdOf(transferSide(row, 'to')),
        logoUrl: imagePath(transferSide(row, 'to')),
        start: year,
        end: isLast ? null : nextYear ?? null,
        current: false,
        loan: kind === 'loan',
        scope: 'club',
      })
    }
  }

  // 2) player.teams (SM) — complète dates / logos / ids.
  // Une date de fin future = fin de contrat, pas un départ du club.
  for (const raw of smIncludeRows<Record<string, unknown>>(player.teams)) {
    const row = rec(raw)
    if (!row) continue
    const teamObj = unwrap(row.team)
    const team = namedTeam(row.team) ?? formatSmClubName(str(row.team_name))
    const endRaw = row.end ?? row.ended_at ?? row.to
    const current = endDateStillOpen(endRaw)
    upsert({
      team,
      teamSmId: teamSmIdOf(row.team) ?? num(row.team_id) ?? undefined,
      logoUrl: imagePath(row.team),
      start: formatYear(row.start ?? row.started_at ?? row.from),
      end: current ? null : formatYear(endRaw),
      current,
      scope: inferTeamScope(teamObj),
    })
  }

  // 3) Stats : clubs présents en statistiques mais absents des transferts.
  for (const raw of smIncludeRows<Record<string, unknown>>(player.statistics)) {
    const block = rec(raw)
    if (!block) continue
    const team = namedTeam(block.team)
    if (!team) continue
    const key = teamKey(team)
    if (byTeam.has(key)) {
      applyLineupStats(byTeam.get(key)!, teamSmIdOf(block.team) ?? byTeam.get(key)!.teamSmId)
      continue
    }
    const seasonYear = formatYear(unwrap(block.season)?.starting_at ?? unwrap(block.season)?.name)
    upsert({
      team,
      teamSmId: teamSmIdOf(block.team),
      logoUrl: imagePath(block.team),
      start: seasonYear,
      current: false,
      scope: inferTeamScope(unwrap(block.team)),
    })
  }

  // 4) Lineups : équipes présentes en compositions mais absentes ailleurs (sélections…).
  for (const [teamSmId, totals] of lineupByTeamId) {
    if (totals.matches <= 0 && totals.goals <= 0) continue
    const existingKey = keyBySmId.get(teamSmId)
    if (existingKey) {
      applyLineupStats(byTeam.get(existingKey)!, teamSmId)
      continue
    }
    const already = [...byTeam.values()].find((s) => s.teamSmId === teamSmId)
    if (already) {
      applyLineupStats(already, teamSmId)
      continue
    }
    // Pas de nom d’équipe fiable → on n’invente pas d’entrée « Club #id ».
  }

  // Re-applique les lineups sur tous les spells ayant un teamSmId.
  for (const spell of byTeam.values()) {
    if (spell.teamSmId) applyLineupStats(spell, spell.teamSmId)
  }

  const playingKey = resolvePlayingClubKey(player, transferRows, byTeam)
  const out = [...byTeam.values()]
  for (const spell of out) {
    const key = teamKey(spell.team)
    const isPlaying = Boolean(playingKey && key === playingKey)
    spell.current = isPlaying
    if (isPlaying) {
      spell.end = null
    } else if (spell.end && endDateStillOpen(spell.end)) {
      spell.end = String(new Date().getFullYear())
    } else if (spell.loan && !spell.end) {
      spell.end = String(new Date().getFullYear())
    }
  }
  if (!out.some((s) => s.current) && out.length) {
    out.sort((a, b) => String(b.start ?? '').localeCompare(String(a.start ?? '')))
    out[0]!.current = true
    out[0]!.end = null
  }
  out.sort((a, b) => {
    if (a.current !== b.current) return a.current ? -1 : 1
    return String(b.start ?? '').localeCompare(String(a.start ?? ''))
  })
  return out.slice(0, 20)
}

function resolvePlayingClubKey(
  player: Record<string, unknown>,
  transferRows: Record<string, unknown>[],
  byTeam: Map<string, PlayerCareerSpell>,
): string | null {
  const namedCurrent =
    namedTeam(player.team) ??
    namedTeam(player.currentteam) ??
    namedTeam(player.currentTeam) ??
    namedTeam(player.current_team)
  if (namedCurrent) {
    const key = teamKey(formatSmClubName(namedCurrent) ?? namedCurrent)
    if (byTeam.has(key)) return key
  }

  const last = transferRows[transferRows.length - 1]
  if (last) {
    const kind = transferKindOf(last)
    const toTeam = namedTeam(transferSide(last, 'to'))
    const fromTeam = namedTeam(transferSide(last, 'from'))
    const dateRaw = str(last.date ?? last.completed_at ?? last.starting_at ?? last.created_at)
    const dateMs = dateRaw ? Date.parse(dateRaw) : NaN
    const loanEndRaw = str(last.end ?? last.ended_at ?? last.loan_end)
    const loanEnded =
      (loanEndRaw && Date.parse(loanEndRaw) < Date.now()) ||
      (!loanEndRaw && Number.isFinite(dateMs) && Date.now() - dateMs > 340 * 24 * 60 * 60 * 1000)

    if (kind === 'end_loan' && toTeam) return teamKey(formatSmClubName(toTeam) ?? toTeam)
    if (kind === 'loan' && loanEnded && fromTeam) return teamKey(formatSmClubName(fromTeam) ?? fromTeam)
    if (toTeam) {
      const destKey = teamKey(formatSmClubName(toTeam) ?? toTeam)
      const olderOpen = [...byTeam.values()].find(
        (s) =>
          s.scope !== 'national' &&
          s.current &&
          !s.loan &&
          teamKey(s.team) !== destKey &&
          String(s.start ?? '') <= String(formatYear(dateRaw) ?? '9999'),
      )
      if (olderOpen && loanEnded) return teamKey(olderOpen.team)
      return destKey
    }
  }

  const open = [...byTeam.values()].filter((s) => s.scope !== 'national' && s.current && !s.loan)
  if (open.length) {
    open.sort((a, b) => String(b.start ?? '').localeCompare(String(a.start ?? '')))
    return teamKey(open[0]!.team)
  }
  return null
}

function formatTransferAmount(raw: unknown): string | undefined {
  const n = num(raw)
  if (n == null || n <= 0) {
    const s = str(raw)
    if (!s) return undefined
    if (/free|gratuit|loan|prêt/i.test(s)) return s
    return undefined
  }
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1).replace('.', ',')} M€`
  if (n >= 1_000) return `${Math.round(n / 1_000)} k€`
  return `${Math.round(n)} €`
}

function extractTransfers(player: Record<string, unknown>): PlayerTransfer[] {
  const rows = smIncludeRows<Record<string, unknown>>(player.transfers)
    .map((raw) => rec(raw))
    .filter((row): row is Record<string, unknown> => Boolean(row))
    .sort((a, b) => {
      const da = Date.parse(String(a.date ?? a.completed_at ?? a.starting_at ?? a.created_at ?? '')) || 0
      const db = Date.parse(String(b.date ?? b.completed_at ?? b.starting_at ?? b.created_at ?? '')) || 0
      return db - da
    })
  const out: PlayerTransfer[] = []
  for (const row of rows) {
    const fromTeam = namedTeam(transferSide(row, 'from'))
    const toTeam = namedTeam(transferSide(row, 'to'))
    if (!fromTeam && !toTeam) continue
    const dateRaw = str(row.date ?? row.completed_at ?? row.starting_at ?? row.created_at)
    const date = dateRaw
      ? new Date(dateRaw).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
      : undefined
    const kind = transferKindOf(row)
    out.push({
      date: date && date !== 'Invalid Date' ? date : dateRaw?.slice(0, 10),
      fromTeam,
      fromLogoUrl: imagePath(transferSide(row, 'from')),
      toTeam,
      toLogoUrl: imagePath(transferSide(row, 'to')),
      amountLabel:
        kind === 'loan'
          ? 'Prêt'
          : kind === 'end_loan'
            ? 'Retour de prêt'
            : formatTransferAmount(row.amount ?? row.fee ?? row.value),
      kind,
    })
  }
  return out.slice(0, 16)
}

function extractMarketValueLabel(player: Record<string, unknown>): string | undefined {
  const direct =
    formatTransferAmount(player.market_value ?? player.market_value_currency ?? player.value) ??
    str(player.market_value_string)
  if (direct) return direct
  for (const raw of smIncludeRows<Record<string, unknown>>(player.metadata)) {
    const row = rec(raw)
    if (!row) continue
    const blob = `${typeDev(row)} ${named(row.type) ?? ''}`
    if (!/MARKET|VALUE|VALEUR/.test(blob)) continue
    const label = formatTransferAmount(row.value ?? rec(row.data)?.value ?? row.values)
    if (label) return label
  }
  return undefined
}

function extractTrophies(player: Record<string, unknown>): PlayerTrophyRow[] {
  const rows = smIncludeRows<Record<string, unknown>>(player.trophies)
  const out: PlayerTrophyRow[] = []
  for (const raw of rows) {
    const row = rec(raw)
    if (!row) continue
    const trophyName = named(row.trophy)
    const leagueName = named(row.league)
    const kind = trophyKind(trophyName)
    const title =
      kind !== 'other' ? leagueName ?? trophyName : trophyName ?? leagueName ?? str(row.name)
    if (!title) continue
    out.push({
      title,
      kind,
      team: namedTeam(row.team),
      teamLogo: imagePath(row.team),
      season: str(unwrap(row.season)?.name) ?? formatYear(unwrap(row.season)?.starting_at),
    })
  }
  out.sort((a, b) => String(b.season ?? '').localeCompare(String(a.season ?? '')))
  return out.slice(0, 24)
}

function groupTrophies(rows: PlayerTrophyRow[]): PlayerTrophyGroup[] {
  const order: string[] = []
  const map = new Map<string, PlayerTrophyGroup>()
  for (const row of rows) {
    const team = row.team ?? 'Palmarès'
    let g = map.get(team)
    if (!g) {
      g = { team, logoUrl: row.teamLogo, items: [] }
      map.set(team, g)
      order.push(team)
    }
    if (!g.logoUrl && row.teamLogo) g.logoUrl = row.teamLogo
    g.items.push(row)
  }
  return order.map((k) => map.get(k)!).filter((g) => g.items.length > 0)
}

export function extractPlayerProfileFromSmPayload(
  payload: unknown,
  opts?: { excludeFixtureId?: number; matchLimit?: number },
): PlayerProfile | null {
  const root = rec(payload)
  if (!root) return null
  const player = rec(root.data) ?? (Array.isArray(root.data) ? rec(root.data[0]) : root)
  if (!player) return null

  const name =
    str(player.display_name) ??
    str(player.name) ??
    `${str(player.firstname) ?? ''} ${str(player.lastname) ?? ''}`.trim()
  if (!name) return null

  const dob = str(player.date_of_birth)
  const season = extractSeasonBlocks(player)
  const photo = str(player.image_path)
  const rawPos = named(player.detailedPosition) ?? named(player.position) ?? named(player.detailed_position)
  const career = extractCareer(player)
  const current = career.find((c) => c.current) ?? career[0]
  const trophies = extractTrophies(player)
  const transfers = extractTransfers(player)
  const marketValueLabel = extractMarketValueLabel(player)

  return {
    name,
    photoUrl: photo,
    country: named(player.nationality) ?? named(player.country),
    countryFlagUrl: imagePath(player.nationality) ?? imagePath(player.country),
    currentTeam: current?.team,
    currentTeamLogo: current?.logoUrl,
    position: rawPos ? translatePosition(rawPos) : undefined,
    pitchSlot: positionSlotFromName(rawPos ?? ''),
    dateOfBirth: dob ? formatDob(dob) : undefined,
    age: dob ? ageFromDob(dob) : undefined,
    height: formatCmKg(player.height, 'cm'),
    weight: formatCmKg(player.weight, 'kg'),
    foot: pickFoot(smIncludeRows(player.metadata)),
    seasonLabel: season.label,
    seasonStats: season.stats,
    seasonBlocks: season.blocks,
    career,
    transfers,
    marketValueLabel,
    trophies,
    trophyGroups: groupTrophies(trophies),
    matches: extractPlayerRecentMatchesFromSmPlayerPayload(payload, {
      excludeFixtureId: opts?.excludeFixtureId,
      limit: opts?.matchLimit ?? 20,
    }),
  }
}

export function careerSpellLabel(spell: PlayerCareerSpell): string {
  const dates = spell.current
    ? spell.start
      ? `${spell.start} — auj.`
      : 'En cours'
    : spell.start && spell.end
      ? spell.start === spell.end
        ? spell.start
        : `${spell.start}–${spell.end}`
      : (spell.start ?? spell.end ?? '')
  return spell.loan ? `${dates} · Prêt` : dates
}
