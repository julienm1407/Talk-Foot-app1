const SNOOZE_KEY = 'talkfoot.updateBanner.snooze.v1'
const LAST_INSTALLED_KEY = 'talkfoot.installedVersion.v1'
const WHATS_NEW_SEEN_KEY = 'talkfoot.whatsNew.seenVersion.v1'
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000

type SnoozeRec = { version: string; until: number }

function readJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function isUpdateBannerSnoozed(availableVersion: string, now = Date.now()): boolean {
  const rec = readJson<SnoozeRec>(SNOOZE_KEY)
  if (!rec?.version || rec.version !== availableVersion) return false
  return typeof rec.until === 'number' && rec.until > now
}

export function snoozeUpdateBanner(availableVersion: string, now = Date.now()): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      SNOOZE_KEY,
      JSON.stringify({ version: availableVersion, until: now + THREE_DAYS_MS } satisfies SnoozeRec),
    )
  } catch {
    /* private mode */
  }
}

export function readLastInstalledVersion(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(LAST_INSTALLED_KEY)
  } catch {
    return null
  }
}

export function writeLastInstalledVersion(version: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LAST_INSTALLED_KEY, version)
  } catch {
    /* private mode */
  }
}

export function hasSeenWhatsNewFor(version: string): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(WHATS_NEW_SEEN_KEY) === version
  } catch {
    return true
  }
}

export function markWhatsNewSeen(version: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(WHATS_NEW_SEEN_KEY, version)
  } catch {
    /* private mode */
  }
}
