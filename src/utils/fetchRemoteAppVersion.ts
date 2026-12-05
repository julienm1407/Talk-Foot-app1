import { getPublicSiteOrigin, getTalkFootApiOrigin } from './sportMonksRelayOrigin'

export type AppVersionManifest = {
  id: string
  versionLabel: string
  androidVersionCode: number
  iosBuild: number
}

function asPositiveInt(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

export function parseAppVersionManifest(raw: unknown): AppVersionManifest | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const androidVersionCode = asPositiveInt(o.androidVersionCode)
  const iosBuild = asPositiveInt(o.iosBuild)
  const versionLabel = String(o.versionLabel ?? '').trim()
  const id = String(o.id ?? versionLabel ?? '').trim()
  if (!id || !versionLabel) return null
  if (androidVersionCode <= 0 && iosBuild <= 0) return null
  return { id, versionLabel, androidVersionCode, iosBuild }
}

export async function fetchRemoteAppVersion(): Promise<AppVersionManifest | null> {
  let origin: string
  try {
    origin = getTalkFootApiOrigin()
  } catch {
    origin = getPublicSiteOrigin() || ''
  }
  if (!origin) return null
  try {
    const res = await fetch(`${origin}/app-version.json`, { cache: 'no-store' })
    if (!res.ok) return null
    return parseAppVersionManifest(await res.json())
  } catch {
    return null
  }
}
