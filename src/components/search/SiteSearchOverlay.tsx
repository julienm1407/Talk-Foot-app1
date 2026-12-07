import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useMatches } from '../../contexts/MatchesContext'
import { useSupporterGroups } from '../../hooks/useSupporterGroups'
import { useDebates } from '../../contexts/DebatesContext'
import { useArticles } from '../../contexts/ArticlesContext'
import { useAppearance } from '../../contexts/AppearanceContext'
import { cn } from '../../utils/cn'
import { kindLabel, runSiteSearch } from '../../utils/siteSearch'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'
import { getModalPortalRoot } from '../../utils/modalPortalRoot'

export function SiteSearchOverlay({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const { matches } = useMatches()
  const { groups } = useSupporterGroups()
  const { debates } = useDebates()
  const { articles } = useArticles()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    const id = window.setTimeout(() => inputRef.current?.focus(), 40)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const results = useMemo(
    () => runSiteSearch(query, { matches, groups, debates, news: articles }, 20),
    [query, matches, groups, debates, articles],
  )

  if (!open) return null
  const portal = getModalPortalRoot()
  if (!portal) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-[color:var(--tf-page-bg-dark)] pt-[env(safe-area-inset-top)]"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche Talk Foot"
      data-tf-modal="true"
    >
      <div
        className={cn(
          'flex items-center gap-2 border-b px-3 py-2.5',
          L ? 'border-tf-dark/10 bg-[#f3f7fb]' : 'border-white/12 bg-[#071422]',
        )}
      >
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Club, match, compétition, tribune…"
          className={cn(
            'min-h-11 min-w-0 flex-1 rounded-xl border px-3 text-base font-semibold outline-none',
            L
              ? 'border-tf-dark/15 bg-white text-tf-dark'
              : 'border-white/15 bg-white/10 text-white placeholder:text-sky-200/55',
          )}
        />
        <button
          type="button"
          className={cn(TF_FOCUS_VISIBLE, 'shrink-0 px-2 text-sm font-black text-sky-300')}
          onClick={onClose}
        >
          Annuler
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {query.trim().length < 2 ? (
          <p className="px-1 py-6 text-center text-sm font-semibold text-sky-200/70">
            Tape un club, un match ou une compétition.
          </p>
        ) : results.length === 0 ? (
          <p className="px-1 py-6 text-center text-sm font-semibold text-sky-200/70">
            Aucun résultat pour « {query.trim()} ».
          </p>
        ) : (
          <ul className="divide-y divide-white/10">
            {results.map((r) => (
              <li key={`${r.kind}-${r.id}`}>
                <button
                  type="button"
                  className="flex w-full flex-col items-start gap-0.5 py-3 text-left"
                  onClick={() => {
                    navigate(r.href)
                    onClose()
                  }}
                >
                  <span className="text-[10px] font-black uppercase tracking-wide text-sky-400">
                    {kindLabel(r.kind)}
                  </span>
                  <span className="text-sm font-black text-white">{r.title}</span>
                  {r.subtitle ? (
                    <span className="line-clamp-2 text-xs font-semibold text-sky-100/75">{r.subtitle}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>,
    portal,
  )
}
