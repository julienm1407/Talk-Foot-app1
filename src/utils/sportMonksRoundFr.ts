/** Phases SportMonks (anglais) → libellé français des coupes. */
const PHASES: Array<[RegExp, string]> = [
  [/^\s*64(?:th)?\s*finals?\s*$/i, '64es de finale'],
  [/^\s*round of 64\s*$/i, '64es de finale'],
  [/^\s*32(?:nd)?\s*finals?\s*$/i, '32es de finale'],
  [/^\s*round of 32\s*$/i, '32es de finale'],
  [/^\s*16(?:th)?\s*finals?\s*$/i, '16es de finale'],
  [/^\s*round of 16\s*$/i, '8es de finale'],
  [/^\s*quarter[-\s]?finals?\s*$/i, 'Quarts de finale'],
  [/^\s*semi[-\s]?finals?\s*$/i, 'Demi-finales'],
  [/^\s*final\s*$/i, 'Finale'],
  [/^\s*regular\s*season\s*$/i, 'Saison régulière'],
  [/^\s*group\s*stage\s*$/i, 'Phase de groupes'],
  [/^\s*league\s*stage\s*$/i, 'Phase de ligue'],
]

export function translateSportMonksPhaseLabel(raw: string | null | undefined): string {
  const t = raw?.trim() ?? ''
  if (!t) return ''
  for (const [re, fr] of PHASES) {
    if (re.test(t)) return fr
  }
  return t
}
