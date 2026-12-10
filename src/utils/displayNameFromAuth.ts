/** Vrai si la chaîne ressemble à une adresse email (à ne pas afficher comme pseudo). */
export function isEmailLikeDisplayName(value: string | null | undefined): boolean {
  if (!value) return false
  const t = value.trim()
  if (!t) return false
  if (t.includes('@')) return true
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(t)
}

const RESERVED_PUBLIC_NAMES = new Set(
  ['tribune', 'talk foot', 'talkfoot', 'admin', 'modérateur', 'moderateur', 'système', 'systeme'],
)

/** Pseudo public sûr : jamais d’e-mail, jamais vide, jamais un nom réservé. */
export function sanitizePublicDisplayName(
  value: string | null | undefined,
  fallbackSeed?: string | null,
): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (raw && !isEmailLikeDisplayName(raw) && !RESERVED_PUBLIC_NAMES.has(raw.toLowerCase())) {
    return raw
  }

  let local = ''
  if (raw.includes('@')) {
    local = raw.split('@')[0]?.trim() ?? ''
  }
  local = local.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 12)
  if (local.length >= 3) {
    const digits = String(
      Math.abs(
        Array.from(fallbackSeed || local).reduce((a, c) => a + c.charCodeAt(0), 0),
      ) % 9000 +
        1000,
    )
    return `${local}${digits}`.slice(0, 18)
  }

  const n =
    Math.abs(
      Array.from(fallbackSeed || 'fan').reduce((a, c) => a + c.charCodeAt(0), 0),
    ) %
      9000 +
    1000
  return `Supporter${n}`
}

/**
 * Choisit un nom d’affichage humain.
 * Ignore les emails (même tronqués avec @) ; sinon génère un pseudo sûr.
 */
export function pickHumanDisplayName(
  ...candidates: Array<string | null | undefined>
): string {
  for (const c of candidates) {
    const t = typeof c === 'string' ? c.trim() : ''
    if (t && !isEmailLikeDisplayName(t)) return t
  }
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) {
      return sanitizePublicDisplayName(c, c)
    }
  }
  return sanitizePublicDisplayName(null, candidates.find((c) => c)?.toString() ?? 'fan')
}
