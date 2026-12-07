const STORAGE_KEY = 'talkfoot.homeDebate.v2'
const LEGACY_KEY = 'talkfoot.homeDebate.v1'

export type HomeDebateProgram = {
  id: string
  title: string
  excerpt: string
  choices: string[]
  /** Jour Paris YYYY-MM-DD. Vide = disponible tout de suite si épinglé. */
  dayKey: string
  pinned: boolean
}

export type HomeDebateOverride = {
  title: string
  excerpt: string
  pinned: boolean
  choices?: string[]
  dayKey?: string
}

function newId(): string {
  return `d-admin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function normalizeChoices(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.map((c) => String(c).trim()).filter(Boolean).slice(0, 3)
}

function readPrograms(): HomeDebateProgram[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const p = JSON.parse(raw) as { items?: HomeDebateProgram[] }
      if (Array.isArray(p?.items)) {
        return p.items
          .filter((x) => x && typeof x.title === 'string')
          .map((x) => ({
            id: typeof x.id === 'string' && x.id ? x.id : newId(),
            title: x.title.trim(),
            excerpt: typeof x.excerpt === 'string' ? x.excerpt.trim() : '',
            choices: normalizeChoices(x.choices),
            dayKey: typeof x.dayKey === 'string' ? x.dayKey : '',
            pinned: Boolean(x.pinned),
          }))
      }
    }
    const legacyRaw = localStorage.getItem(LEGACY_KEY)
    if (legacyRaw) {
      const p = JSON.parse(legacyRaw) as HomeDebateOverride
      if (p?.title && p.pinned) {
        return [
          {
            id: 'd-admin-legacy',
            title: p.title.trim(),
            excerpt: typeof p.excerpt === 'string' ? p.excerpt.trim() : '',
            choices: normalizeChoices(p.choices),
            dayKey: typeof p.dayKey === 'string' ? p.dayKey : '',
            pinned: true,
          },
        ]
      }
    }
  } catch {
    /* private mode */
  }
  return []
}

function writePrograms(items: HomeDebateProgram[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items }))
  } catch {
    /* private mode */
  }
}

export function listHomeDebatePrograms(): HomeDebateProgram[] {
  return readPrograms()
}

export function upsertHomeDebateProgram(input: Omit<HomeDebateProgram, 'id'> & { id?: string }): HomeDebateProgram {
  const items = readPrograms()
  const row: HomeDebateProgram = {
    id: input.id || newId(),
    title: input.title.trim(),
    excerpt: input.excerpt.trim(),
    choices: normalizeChoices(input.choices),
    dayKey: input.dayKey.trim(),
    pinned: Boolean(input.pinned),
  }
  const i = items.findIndex((x) => x.id === row.id)
  const next = i >= 0 ? items.map((x, idx) => (idx === i ? row : x)) : [row, ...items]
  writePrograms(next)
  return row
}

export function removeHomeDebateProgram(id: string): void {
  writePrograms(readPrograms().filter((x) => x.id !== id))
}

export function readHomeDebateOverride(dayKey?: string): HomeDebateOverride | null {
  const items = readPrograms()
  const forDay = dayKey ? items.find((x) => x.pinned && x.dayKey === dayKey) : undefined
  const pinnedAny = items.find((x) => x.pinned && !x.dayKey)
  const hit = forDay ?? pinnedAny
  if (!hit?.title) return null
  return {
    title: hit.title,
    excerpt: hit.excerpt,
    pinned: true,
    choices: hit.choices,
    dayKey: hit.dayKey,
  }
}

export function writeHomeDebateOverride(next: HomeDebateOverride): void {
  upsertHomeDebateProgram({
    title: next.title,
    excerpt: next.excerpt,
    choices: next.choices ?? [],
    dayKey: next.dayKey ?? '',
    pinned: next.pinned,
  })
}

export function clearHomeDebateOverride(): void {
  writePrograms(readPrograms().map((x) => ({ ...x, pinned: false })))
}
