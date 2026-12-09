export function playerPathForId(playerId: number | string): string {
  const id = String(playerId).trim()
  return `/joueur/${encodeURIComponent(id)}`
}

export function parsePlayerIdParam(raw: string | undefined | null): number | null {
  if (!raw) return null
  const n = Number(String(raw).trim())
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null
}
