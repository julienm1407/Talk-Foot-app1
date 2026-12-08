function parts(raw: string): number[] {
  return String(raw ?? '')
    .trim()
    .split(/[^\d]+/)
    .filter(Boolean)
    .map((n) => Number.parseInt(n, 10))
    .filter((n) => Number.isFinite(n))
}

/** Compare `1.0.27` / `28` : négatif si a < b. */
export function compareAppVersions(a: string, b: string): number {
  const pa = parts(a)
  const pb = parts(b)
  const n = Math.max(pa.length, pb.length, 1)
  for (let i = 0; i < n; i += 1) {
    const da = pa[i] ?? 0
    const db = pb[i] ?? 0
    if (da !== db) return da - db
  }
  return 0
}

export function isMinVersionActive(min: string | null | undefined): boolean {
  const s = String(min ?? '').trim()
  if (!s || s === '0' || s === '0.0' || s === '0.0.0') return false
  return parts(s).some((n) => n > 0)
}

export function isInstalledBelowMin(installed: string, min: string | null | undefined): boolean {
  if (!isMinVersionActive(min)) return false
  return compareAppVersions(installed, String(min).trim()) < 0
}

/** Afficher une invitation store seulement si la version du store est strictement supérieure. */
export function storeVersionIsStrictlyNewer(installed: string, store: string | null | undefined): boolean {
  const a = String(installed ?? '').trim()
  const b = String(store ?? '').trim()
  if (!a || !b) return false
  return compareAppVersions(a, b) < 0
}
