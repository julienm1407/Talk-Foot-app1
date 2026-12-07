const KEY = 'talkfoot.debateVotes.v1'

export type DebateVoteRecord = {
  picked: number
  counts: number[]
}

function readAll(): Record<string, DebateVoteRecord> {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    const p = JSON.parse(raw) as Record<string, DebateVoteRecord>
    return p && typeof p === 'object' ? p : {}
  } catch {
    return {}
  }
}

function writeAll(next: Record<string, DebateVoteRecord>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* private mode */
  }
}

export function readDebateVote(debateId: string): DebateVoteRecord | null {
  const rec = readAll()[debateId]
  if (!rec || !Array.isArray(rec.counts) || rec.picked < 0) return null
  return rec
}

export function castDebateVote(debateId: string, choiceIndex: number, choiceCount: number): DebateVoteRecord {
  const all = readAll()
  const prev = all[debateId]
  const n = Math.max(2, Math.min(3, choiceCount))
  const counts = prev?.counts?.length === n ? [...prev.counts] : Array.from({ length: n }, () => 0)
  const idx = Math.max(0, Math.min(n - 1, choiceIndex))
  if (prev && prev.picked >= 0 && prev.picked < n) {
    counts[prev.picked] = Math.max(0, (counts[prev.picked] ?? 0) - 1)
  }
  counts[idx] = (counts[idx] ?? 0) + 1
  const rec = { picked: idx, counts }
  all[debateId] = rec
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
