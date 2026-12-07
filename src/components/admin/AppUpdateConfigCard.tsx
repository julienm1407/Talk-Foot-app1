import { useEffect, useState } from 'react'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { getSupabaseBrowserClient } from '../../lib/supabase/client'
import {
  fetchAppUpdateConfig,
  saveAppUpdateConfig,
  type AppUpdateConfig,
} from '../../lib/supabase/appUpdateConfig'

const EMPTY: AppUpdateConfig = {
  minVersionAndroid: '0',
  minVersionIos: '0',
  whatsNewTitle: 'Nouveautés',
  whatsNewItems: ['', '', ''],
}

export function AppUpdateConfigCard() {
  const [form, setForm] = useState<AppUpdateConfig>(EMPTY)
  const [status, setStatus] = useState<'idle' | 'loading' | 'saving' | 'saved' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      const sb = getSupabaseBrowserClient()
      if (!sb) {
        setStatus('error')
        setError('Supabase non configuré.')
        return
      }
      const cfg = await fetchAppUpdateConfig(sb)
      if (cancelled) return
      if (!cfg) {
        setStatus('error')
        setError('Table app_update_config introuvable. Colle la migration SQL dans Supabase.')
        return
      }
      setForm({
        ...cfg,
        whatsNewItems: [...cfg.whatsNewItems, '', '', ''].slice(0, 3),
      })
      setStatus('idle')
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [])

  const save = async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    setStatus('saving')
    setError(null)
    const r = await saveAppUpdateConfig(sb, {
      ...form,
      whatsNewItems: form.whatsNewItems.map((s) => s.trim()).filter(Boolean).slice(0, 3),
    })
    if (!r.ok) {
      setStatus('error')
      setError(r.error)
      return
    }
    setStatus('saved')
    window.setTimeout(() => setStatus('idle'), 1600)
  }

  const setItem = (i: number, v: string) => {
    setForm((prev) => {
      const items = [...prev.whatsNewItems]
      items[i] = v
      return { ...prev, whatsNewItems: items }
    })
  }

  return (
    <Card className="p-4">
      <h2 className="font-display text-lg font-black text-tf-app-fg">Mises à jour store</h2>
      <p className="mt-1 text-xs font-semibold text-tf-app-muted">
        Versions minimales (force l’écran bloquant) et textes « Nouveautés ». Prend effet sans republier
        l’appli. Laisse 0 pour ne jamais forcer.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-[11px] font-black uppercase tracking-wide text-tf-app-muted">
          min_version_android
          <input
            value={form.minVersionAndroid}
            onChange={(e) => setForm((p) => ({ ...p, minVersionAndroid: e.target.value }))}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
            placeholder="0"
          />
        </label>
        <label className="block text-[11px] font-black uppercase tracking-wide text-tf-app-muted">
          min_version_ios
          <input
            value={form.minVersionIos}
            onChange={(e) => setForm((p) => ({ ...p, minVersionIos: e.target.value }))}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
            placeholder="0"
          />
        </label>
      </div>
      <label className="mt-3 block text-[11px] font-black uppercase tracking-wide text-tf-app-muted">
        Titre nouveautés
        <input
          value={form.whatsNewTitle}
          onChange={(e) => setForm((p) => ({ ...p, whatsNewTitle: e.target.value }))}
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
        />
      </label>
      <p className="mt-3 text-[11px] font-black uppercase tracking-wide text-tf-app-muted">2–3 points</p>
      {[0, 1, 2].map((i) => (
        <input
          key={i}
          value={form.whatsNewItems[i] ?? ''}
          onChange={(e) => setItem(i, e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
          placeholder={`Point ${i + 1}`}
        />
      ))}
      {error ? <p className="mt-2 text-xs font-bold text-rose-600">{error}</p> : null}
      {status === 'saved' ? <p className="mt-2 text-xs font-bold text-emerald-600">Enregistré.</p> : null}
      <Button className="mt-3" type="button" onClick={() => void save()} disabled={status === 'saving' || status === 'loading'}>
        {status === 'saving' ? 'Enregistrement…' : 'Enregistrer'}
      </Button>
    </Card>
  )
}
