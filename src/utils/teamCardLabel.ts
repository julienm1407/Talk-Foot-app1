/** Libellé club sur les cartes accueil — évite « FC » pour FC Bayern, « LIL · FC », etc. */

const CLUB_PREFIX =
  /^(1\.\s*)?(fc|afc|cf|ac|as|sc|ssc|ud|cd|rc|us|ogc|vfl|vfb|tsv|sv|bk|if|sk)\s+/i

const NAME_ALIASES: { test: RegExp; label: string }[] = [
  { test: /\bbarça\b|\bbarcelona\b|\bfc\s+barcelona\b/i, label: 'Barça' },
  { test: /\bbayern\b/i, label: 'Bayern' },
  { test: /\b(manchester\s+united|man\s+united|man\.\s*united)\b/i, label: 'Man United' },
  { test: /\b(manchester\s+city|man\s+city|man\.\s*city)\b/i, label: 'Man City' },
  { test: /\bparis\s+saint[- ]germain|\bparis\s+sg\b/i, label: 'PSG' },
  { test: /\breal\s+madrid\b/i, label: 'Real Madrid' },
  { test: /\batl[eé]tico(\s+madrid)?\b/i, label: 'Atlético' },
  { test: /\binter\s+milan\b|\bfc\s+internazionale\b/i, label: 'Inter' },
  { test: /\b(borussia\s+)?dortmund\b/i, label: 'Dortmund' },
  { test: /lillestr[øo]m/i, label: 'Lillestrøm' },
  { test: /\bolympiak?os\b|\bolympiacos\b/i, label: 'Olympiakos' },
  { test: /endoume/i, label: 'Endoume' },
  { test: /olympique\s+(de\s+)?marseille/i, label: 'OM' },
  { test: /olympique lyonnais|\blyon\b/i, label: 'OL' },
  { test: /\blille(\s+osc)?\b/i, label: 'Lille' },
  { test: /union\s+saint[- ]gilloise|saint[- ]gilloise/i, label: 'Union Saint-Gilloise' },
  { test: /bod[øo].*glimt/i, label: 'Bodø/Glimt' },
  { test: /feyenoord/i, label: 'Feyenoord' },
  { test: /villarreal/i, label: 'Villarreal' },
  { test: /slavia/i, label: 'Slavia Prague' },
  { test: /club\s+brugge|club\s+bruges/i, label: 'Club Brugge' },
  { test: /galatasaray/i, label: 'Galatasaray' },
  { test: /aston\s+villa/i, label: 'Aston Villa' },
  { test: /sporting/i, label: 'Sporting' },
]

const SHORT_CODES: { test: RegExp; code: string }[] = [
  { test: /lillestr[øo]m/i, code: 'LSK' },
  { test: /\bolympiak?os\b|\bolympiacos\b/i, code: 'OLY' },
  { test: /endoume/i, code: 'Endoume' },
  { test: /olympique\s+(de\s+)?marseille/i, code: 'OM' },
  { test: /olympique lyonnais|\blyon\b/i, code: 'OL' },
  { test: /\blille(\s+osc)?\b/i, code: 'LIL' },
]

function collapseSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

export function localizeClubDisplayName(raw: string): string {
  const name = collapseSpaces(raw)
  if (!name) return ''
  for (const a of NAME_ALIASES) {
    if (a.test.test(name)) return a.label
  }
  const stripped = collapseSpaces(name.replace(CLUB_PREFIX, ''))
  return stripped || name
}

function isWeakShortName(short: string, name: string): boolean {
  const s = collapseSpaces(short)
  if (!s) return true
  if (s.length <= 2) return true
  if (/^(FC|CF|AC|AS|SC|US|RC|SV|BK)$/i.test(s)) return true
  const naive = name.slice(0, 3).toUpperCase()
  if (s.toUpperCase() === naive && name.length > 3) return true
  return false
}

/** Abréviation 3 lettres quand le nom API n’est pas au catalogue (FC Bayern → BAY, pas FC). */
export function shortNameFromApiTeamName(apiName: string): string {
  const name = collapseSpaces(apiName)
  if (!name) return '?'
  for (const a of SHORT_CODES) {
    if (a.test.test(name)) return a.code
  }
  const localized = localizeClubDisplayName(name)
  if (localized.length <= 8) return localized
  const stripped = collapseSpaces(localized.replace(CLUB_PREFIX, ''))
  const letters = stripped.replace(/[^A-Za-zÀ-ÿ]/g, '')
  if (letters.length >= 3) return letters.slice(0, 3).toUpperCase()
  return name.slice(0, 3).toUpperCase()
}

const CARD_LABEL_BY_ID: Record<string, string> = {
  fcb: 'Barça',
  mci: 'Man City',
  mun: 'Man United',
  rma: 'Real',
  bvb: 'Dortmund',
  dortmund: 'Dortmund',
}

export function hubTeamLabel(team: { id?: string; name?: string; shortName?: string }): string {
  if (team.id && CARD_LABEL_BY_ID[team.id]) return CARD_LABEL_BY_ID[team.id]
  const name = localizeClubDisplayName(team.name ?? '')
  const short = collapseSpaces(team.shortName ?? '')
  if (name && name.length > 3) {
    if (name.length <= 22) return name
    if (short.length > 3 && short.length <= 22 && !isWeakShortName(short, team.name ?? '')) return short
    return name
  }
  if (short.length > 3 && !isWeakShortName(short, team.name ?? '')) return short
  return name || short || '?'
}

/** Carte carrousel : nom court lisible en entier (jamais « R » / « M… »). */
export function posterTeamLabel(team: { id?: string; name?: string; shortName?: string }): string {
  const fromName = localizeClubDisplayName(team.name ?? '')
  if (fromName && fromName.length <= 18) return fromName
  const short = collapseSpaces(team.shortName ?? '')
  if (short && short.length <= 18 && !isWeakShortName(short, team.name ?? '')) return short
  if (fromName) return fromName
  if (team.id && CARD_LABEL_BY_ID[team.id]) return CARD_LABEL_BY_ID[team.id]
  return short || '?'
}
