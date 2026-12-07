import { useMemo, useState } from 'react'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { toParisDayKey } from '../../utils/dailyTokenBonus'
import {
  listHomeDebatePrograms,
  removeHomeDebateProgram,
  upsertHomeDebateProgram,
  type HomeDebateProgram,
} from '../../utils/debateEditorialStore'
import { DEBATE_QUESTION_BANK } from '../../data/debateQuestionBank'

function emptyForm(): Omit<HomeDebateProgram, 'id'> {
  return {
    title: '',
    excerpt: '',
    choices: ['', ''],
    dayKey: toParisDayKey(),
    pinned: true,
  }
}

export function HomeDebateAdminCard() {
  const [tick, setTick] = useState(0)
  const items = useMemo(() => {
    void tick
    return listHomeDebatePrograms()
  }, [tick])
  const [title, setTitle] = useState('')
  const [excerpt, setExcerpt] = useState('')
  const [c1, setC1] = useState('')
  const [c2, setC2] = useState('')
  const [c3, setC3] = useState('')
  const [dayKey, setDayKey] = useState(toParisDayKey())
  const [pinned, setPinned] = useState(true)

  const save = () => {
    const choices = [c1, c2, c3].map((s) => s.trim()).filter(Boolean)
    if (!title.trim() || choices.length < 2) return
    upsertHomeDebateProgram({
      title: title.trim(),
      excerpt: excerpt.trim(),
      choices,
      dayKey: dayKey.trim(),
      pinned,
    })
    setTitle('')
    setExcerpt('')
    setC1('')
    setC2('')
    setC3('')
    setTick((n) => n + 1)
  }

  return (
    <Card className="p-4">
      <h2 className="font-display text-lg font-black text-tf-app-fg">Débat du jour</h2>
      <p className="mt-1 text-xs font-semibold text-tf-app-muted">
        Écrire, programmer (date Paris) et épingler. Question d’opinion + 2 ou 3 choix — pas « qui gagne ».
      </p>
      <label className="mt-3 block text-[11px] font-black uppercase tracking-wide text-tf-app-muted">
        Question
      </label>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
        placeholder="Sans Doué ni Kvara, qui doit jouer à gauche ?"
      />
      <label className="mt-3 block text-[11px] font-black uppercase tracking-wide text-tf-app-muted">
        Chapô
      </label>
      <textarea
        value={excerpt}
        onChange={(e) => setExcerpt(e.target.value)}
        rows={2}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
      />
      <div className="mt-3 grid grid-cols-3 gap-2">
        <input
          value={c1}
          onChange={(e) => setC1(e.target.value)}
          placeholder="Choix 1"
          className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
        />
        <input
          value={c2}
          onChange={(e) => setC2(e.target.value)}
          placeholder="Choix 2"
          className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
        />
        <input
          value={c3}
          onChange={(e) => setC3(e.target.value)}
          placeholder="Choix 3 (optionnel)"
          className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="text-[11px] font-black uppercase tracking-wide text-tf-app-muted">
          Jour
          <input
            type="date"
            value={dayKey}
            onChange={(e) => setDayKey(e.target.value)}
            className="ml-2 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="flex items-center gap-1.5 text-xs font-bold text-tf-app-fg">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
          Épingler
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" className="rounded-xl px-3 text-xs" onClick={save}>
          Enregistrer
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="rounded-xl text-xs"
          onClick={() => {
            const empty = emptyForm()
            setTitle(empty.title)
            setExcerpt(empty.excerpt)
            setC1('')
            setC2('')
            setC3('')
            setDayKey(empty.dayKey)
            setPinned(true)
          }}
        >
          Nouveau
        </Button>
      </div>
      {items.length ? (
        <ul className="mt-4 space-y-2">
          {items.map((it) => (
            <li
              key={it.id}
              className="flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs dark:border-slate-700"
            >
              <div className="min-w-0">
                <p className="font-black text-tf-app-fg">
                  {it.pinned ? '📌 ' : ''}
                  {it.title}
                </p>
                <p className="text-tf-app-muted">
                  {it.dayKey || 'sans date'} · {it.choices.join(' / ') || 'sans choix'}
                </p>
              </div>
              <button
                type="button"
                className="shrink-0 font-black text-rose-500"
                onClick={() => {
                  removeHomeDebateProgram(it.id)
                  setTick((n) => n + 1)
                }}
              >
                Retirer
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs font-semibold text-tf-app-muted">Aucun débat programmé — la banque (30 questions) tourne toute seule.</p>
      )}
      <p className="mt-3 text-[10px] font-semibold uppercase tracking-wide text-tf-app-muted">
        Banque auto · {DEBATE_QUESTION_BANK.length} sujets actu / général / fun
      </p>
    </Card>
  )
}
