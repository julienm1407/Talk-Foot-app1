const KEY = 'talkfoot.debateVotes.v2'

export type DebateVoteRecord = {
  picked: number
  counts: number[]
}

type Store = Record<string, DebateVoteRecord>

function storageKey(debateId: string, voterKey: string): string {
  return `${debateId}::${voterKey || 'anon'}`
}

function readAll(): Store {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    const p = JSON.parse(raw) as Store
    return p && typeof p === 'object' ? p : {}
  } catch {
    return {}
  }
}

function writeAll(next: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* private mode */
  }
}

export function readDebateVote(debateId: string, voterKey = 'anon'): DebateVoteRecord | null {
  const rec = readAll()[storageKey(debateId, voterKey)]
  if (!rec || !Array.isArray(rec.counts) || rec.picked < 0) return null
  return rec
}

/** Optimistic local : pick personnel uniquement (ne pas simuler les totaux cloud). */
export function castDebateVote(
  debateId: string,
  choiceIndex: number,
  choiceCount: number,
  voterKey = 'anon',
  baseCounts?: number[],
): DebateVoteRecord {
  const all = readAll()
  const key = storageKey(debateId, voterKey)
  const prev = all[key]
  const n = Math.max(2, Math.min(3, choiceCount))
  const counts =
    baseCounts?.length === n
      ? [...baseCounts]
      : prev?.counts?.length === n
        ? [...prev.counts]
        : Array.from({ length: n }, () => 0)
  const idx = Math.max(0, Math.min(n - 1, choiceIndex))
  if (prev && prev.picked >= 0 && prev.picked < n && (!baseCounts || baseCounts.length !== n)) {
    counts[prev.picked] = Math.max(0, (counts[prev.picked] ?? 0) - 1)
  }
  if (!baseCounts || baseCounts.length !== n) {
    counts[idx] = (counts[idx] ?? 0) + 1
  } else if (prev && prev.picked >= 0 && prev.picked < n && prev.picked !== idx) {
    counts[prev.picked] = Math.max(0, (counts[prev.picked] ?? 0) - 1)
    counts[idx] = (counts[idx] ?? 0) + 1
  } else if (!prev || prev.picked < 0) {
    counts[idx] = (counts[idx] ?? 0) + 1
  }
  const rec = { picked: idx, counts }
  all[key] = rec
  writeAll(all)
  return rec
}

export function votePercents(counts: number[]): number[] {
  const t = counts.reduce((s, n) => s + Math.max(0, n), 0)
  if (t <= 0) return counts.map(() => 0)
  const raw = counts.map((n) => Math.round((Math.max(0, n) / t) * 100))
  const drift = 100 - raw.reduce((s, n) => s + n, 0)
  if (raw.length) raw[raw.length - 1] = Math.max(0, (raw[raw.length - 1] ?? 0) + drift)
  return raw
}
