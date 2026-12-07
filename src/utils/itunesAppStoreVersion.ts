import { getPublicSiteOrigin, getTalkFootApiOrigin } from './sportMonksRelayOrigin'

export const TALKFOOT_APPLE_ID = '6825731470'
export const TALKFOOT_APP_STORE_URL = `https://apps.apple.com/fr/app/id${TALKFOOT_APPLE_ID}`

export function parseItunesLookupVersion(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (typeof o.version === 'string' && o.version.trim()) return o.version.trim()
  const results = o.results
  if (Array.isArray(results) && results[0] && typeof results[0] === 'object') {
    const v = (results[0] as { version?: unknown }).version
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return null
}

export async function fetchLiveAppStoreVersion(): Promise<string | null> {
  let origin = ''
  try {
    origin = getTalkFootApiOrigin()
  } catch {
    origin = getPublicSiteOrigin() || ''
  }
  if (origin) {
    try {
      const res = await fetch(`${origin}/api/app-store-version`, { cache: 'no-store' })
      if (res.ok) {
        const v = parseItunesLookupVersion(await res.json())
        if (v) return v
      }
    } catch {
      /* relais indisponible */
    }
  }
  try {
    const res = await fetch(
      `https://itunes.apple.com/lookup?id=${TALKFOOT_APPLE_ID}&country=fr`,
      { cache: 'no-store' },
    )
    if (!res.ok) return null
    return parseItunesLookupVersion(await res.json())
  } catch {
    return null
  }
}
