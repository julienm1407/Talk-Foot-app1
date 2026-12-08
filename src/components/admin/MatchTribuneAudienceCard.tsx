import { useCallback, useEffect, useMemo, useState } from 'react'
import { Card } from '../ui/Card'
import { useMatches } from '../../contexts/MatchesContext'
import { getSupabaseBrowserClient } from '../../lib/supabase/client'
import { isSupabaseConfigured } from '../../lib/supabase/isEnabled'
import {
  fetchMatchTribuneAudience,
  type MatchTribuneAudienceRow,
} from '../../lib/supabase/matchTribuneAudience'

function looksLikeVillaPsg(label: string, matchId: string): boolean {
  const s = `${label} ${matchId}`.toLowerCase()
  return (s.includes('aston') || s.includes('villa')) && (s.includes('psg') || s.includes('paris'))
}

export function MatchTribuneAudienceCard() {
  const { matches } = useMatches()
  const [rows, setRows] = useState<MatchTribuneAudienceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [lookupId, setLookupId] = useState('')
  const [lookupRow, setLookupRow] = useState<MatchTribuneAudienceRow | null>(null)

  const labels = useMemo(() => {
    const next: Record<string, string> = {}
    for (const m of matches) {
      next[m.id] = `${m.home.name} – ${m.away.name}`
    }
    return next
  }, [matches])

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false)
      setError('Supabase non configuré')
      return
    }
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setLoading(false)
      setError('Client Supabase indisponible')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const audience = await fetchMatchTribuneAudience(sb, { limitMatches: 50 })
      setRows(audience)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur audience')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const runLookup = useCallback(async () => {
    const id = lookupId.trim()
    if (!id || !isSupabaseConfigured()) return
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    try {
      const [row] = await fetchMatchTribuneAudience(sb, { matchId: id })
      setLookupRow(row ?? { matchId: id, uniqueWriters: 0, messageCount: 0 })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur lookup')
    }
  }, [lookupId])

  const filtered = rows.filter((r) => {
    const q = filter.trim().toLowerCase()
    if (!q) return true
    const label = (labels[r.matchId] ?? '').toLowerCase()
    return r.matchId.toLowerCase().includes(q) || label.includes(q)
  })

  const villaRow =
    rows.find((r) => looksLikeVillaPsg(labels[r.matchId] ?? '', r.matchId)) ??
    (lookupRow && looksLikeVillaPsg(labels[lookupRow.matchId] ?? '', lookupRow.matchId) ? lookupRow : null)

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-black text-tf-app-fg">Audience tribunes</h2>
          <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
            Personnes uniques ayant écrit ≥ 1 message par match (user_id distinct).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-black text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
        >
          Actualiser
        </button>
      </div>

      {villaRow ? (
        <p className="mt-3 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2 text-sm font-bold text-sky-950 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-100">
          Aston Villa – PSG : <span className="tabular-nums">{villaRow.uniqueWriters}</span> auteurs
          uniques · {villaRow.messageCount} messages
          <span className="mt-0.5 block text-[11px] font-semibold opacity-80">{villaRow.matchId}</span>
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <input
          type="text"
          value={lookupId}
          onChange={(e) => setLookupId(e.target.value)}
          placeholder="match id (ex. m-sm-…)"
          className="min-w-[12rem] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium outline-none focus:border-sky-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          onClick={() => void runLookup()}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
        >
          Compter ce match
        </button>
      </div>
      {lookupRow ? (
        <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
          {labels[lookupRow.matchId] ?? lookupRow.matchId} → {lookupRow.uniqueWriters} auteurs ·{' '}
          {lookupRow.messageCount} msg
        </p>
      ) : null}

      <input
        type="search"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Filtrer la liste (Villa, PSG, id…)"
        className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium outline-none focus:border-sky-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
      />

      <div className="mt-3 space-y-2">
        {loading ? (
          <p className="text-sm font-semibold text-slate-500">Chargement…</p>
        ) : error ? (
          <p className="text-sm font-semibold text-rose-600">{error}</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm font-semibold text-slate-500">Aucune donnée.</p>
        ) : (
          filtered.slice(0, 30).map((r) => (
            <div
              key={r.matchId}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                  {labels[r.matchId] ?? r.matchId}
                </p>
                {labels[r.matchId] ? (
                  <p className="truncate text-[10px] font-mono text-slate-500">{r.matchId}</p>
                ) : null}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-black tabular-nums text-tf-app-fg">{r.uniqueWriters}</p>
                <p className="text-[10px] font-semibold text-slate-500">{r.messageCount} msg</p>
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  )
}
