const STORAGE_KEY = 'talkfoot.homeDebate.v1'

export type HomeDebateOverride = {
  title: string
  excerpt: string
  pinned: boolean
}

export function readHomeDebateOverride(): HomeDebateOverride | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as HomeDebateOverride
    if (!p || typeof p.title !== 'string') return null
    return {
      title: p.title.trim(),
      excerpt: typeof p.excerpt === 'string' ? p.excerpt.trim() : '',
      pinned: Boolean(p.pinned),
    }
  } catch {
    return null
  }
}

export function writeHomeDebateOverride(next: HomeDebateOverride): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* private mode */
  }
}

export function clearHomeDebateOverride(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* private mode */
  }
}
