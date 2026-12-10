import { ALL_CLUBS_CATALOG } from '../data/allClubsCatalog'

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

/** Noms SM → libellé catalogue (ex. « Paris Saint Germain » → « Paris Saint-Germain »). */
export function formatSmClubName(raw?: string | null): string | undefined {
  const s = String(raw ?? '').trim()
  if (!s) return undefined

  if (/^paris\s+saint[\s-]?germain(\s+fc)?$/i.test(s)) return 'Paris Saint-Germain'
  if (/^paris\s+sg$/i.test(s)) return 'Paris Saint-Germain'

  const key = norm(s)
  const hit = ALL_CLUBS_CATALOG.find((c) => norm(c.name) === key || norm(c.shortName) === key)
  if (hit) return hit.name

  return s.replace(/\bSaint\s+Germain\b/gi, 'Saint-Germain')
}

/** Signature éditoriale affichée sous les articles. */
export function editorialByline(authorName?: string | null): string {
  const raw = String(authorName ?? '').trim()
  if (!raw) return 'la rédaction Talk Foot'
  if (/^dev\s*talk\s*foot/i.test(raw)) return 'la rédaction Talk Foot'
  if (/^talk\s*foot(\s*\d+)?$/i.test(raw)) return 'la rédaction Talk Foot'
  return raw
}

/** Petites coquilles fréquentes dans les corps d’articles. */
export function fixEditorialTypos(text: string): string {
  return text.replace(/\bi\s*concernant\b/gi, 'concernant').replace(/\biconcernant\b/gi, 'concernant')
}
