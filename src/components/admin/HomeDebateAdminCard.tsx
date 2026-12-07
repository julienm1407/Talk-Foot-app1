import { useMemo, useState } from 'react'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import {
  clearHomeDebateOverride,
  readHomeDebateOverride,
  writeHomeDebateOverride,
} from '../../utils/debateEditorialStore'

export function HomeDebateAdminCard() {
  const [tick, setTick] = useState(0)
  const current = useMemo(() => {
    void tick
    return readHomeDebateOverride()
  }, [tick])
  const [title, setTitle] = useState(current?.title ?? '')
  const [excerpt, setExcerpt] = useState(current?.excerpt ?? '')

  return (
    <Card className="p-4">
      <h2 className="font-display text-lg font-black text-tf-app-fg">Débat du jour</h2>
      <p className="mt-1 text-xs font-semibold text-tf-app-muted">
        Écrire et épingler le débat affiché sur l’accueil (cet appareil). Désépingle pour laisser l’algo.
      </p>
      <label className="mt-3 block text-[11px] font-black uppercase tracking-wide text-tf-app-muted">
        Titre
      </label>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
        placeholder="Le PSG peut-il gagner à Villa Park ?"
      />
      <label className="mt-3 block text-[11px] font-black uppercase tracking-wide text-tf-app-muted">
        Chapô
      </label>
      <textarea
        value={excerpt}
        onChange={(e) => setExcerpt(e.target.value)}
        rows={3}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          className="rounded-xl px-3 text-xs"
          onClick={() => {
            writeHomeDebateOverride({ title: title.trim(), excerpt: excerpt.trim(), pinned: true })
            setTick((n) => n + 1)
          }}
        >
          Épingler
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="rounded-xl text-xs"
          onClick={() => {
            clearHomeDebateOverride()
            setTitle('')
            setExcerpt('')
            setTick((n) => n + 1)
          }}
        >
          Retirer l’épingle
        </Button>
      </div>
      {current?.pinned ? (
        <p className="mt-2 text-xs font-bold text-emerald-600">En ligne : {current.title}</p>
      ) : (
        <p className="mt-2 text-xs font-semibold text-tf-app-muted">Aucun débat épinglé.</p>
      )}
    </Card>
  )
}
