import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useMatches } from '../../contexts/MatchesContext'
import { useSupporterGroups } from '../../hooks/useSupporterGroups'
import { useDebates } from '../../contexts/DebatesContext'
import { useArticles } from '../../contexts/ArticlesContext'
import { useAppearance } from '../../contexts/AppearanceContext'
import { cn } from '../../utils/cn'
import { groupSiteSearchResults, runSiteSearch } from '../../utils/siteSearch'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'
import { getModalPortalRoot } from '../../utils/modalPortalRoot'
import { readPlayerSearchIndex } from '../../data/playerSearchIndex'
import { appNavigate } from '../../utils/appNavigate'

function PlayerThumb({
  photoUrl,
  name,
  light,
}: {
  photoUrl?: string
  name: string
  light: boolean
}) {
  const [failed, setFailed] = useState(false)
  if (!photoUrl || failed) {
    return (
      <span
        className={cn(
          'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-black',
          light ? 'bg-slate-200 text-[#0a223a]' : 'bg-white/15 text-white',
        )}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
    )
  }
  return (
    <img
      src={photoUrl}
      alt=""
      className={cn('h-9 w-9 shrink-0 rounded-full object-cover ring-1', light ? 'ring-tf-dark/10' : 'ring-white/20')}
      onError={() => setFailed(true)}
    />
  )
}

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
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [seeAll, setSeeAll] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const wasOpenRef = useRef(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setQuery('')
      setDebouncedQuery('')
      setSeeAll(null)
      const id = window.setTimeout(() => inputRef.current?.focus(), 40)
      wasOpenRef.current = true
      return () => window.clearTimeout(id)
    }
    if (!open) wasOpenRef.current = false
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query), 300)
    return () => window.clearTimeout(t)
  }, [query])

  const players = useMemo(() => readPlayerSearchIndex(), [open])

  const results = useMemo(
    () => runSiteSearch(debouncedQuery, { matches, groups, debates, news: articles, players }, 60),
    [debouncedQuery, matches, groups, debates, articles, players],
  )

  const sections = useMemo(
    () => groupSiteSearchResults(results, seeAll ? 40 : 3),
    [results, seeAll],
  )

  if (!open) return null
  const portal = getModalPortalRoot()
  if (!portal) return null

  return createPortal(
    <div
      className={cn(
        'pointer-events-auto fixed inset-0 z-[2147482950] flex flex-col pt-[var(--tf-sys-top-inset,env(safe-area-inset-top,0px))]',
        L ? 'bg-[#f4f8fb] text-[#0a223a]' : 'bg-[color:var(--tf-page-bg-dark)]',
      )}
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
          onChange={(e) => {
            setQuery(e.target.value)
            setSeeAll(null)
          }}
          placeholder="Joueur, club, match, compétition…"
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
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {debouncedQuery.trim().length < 2 ? (
          <p className={cn('px-1 py-6 text-center text-sm font-semibold', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>
            Tape un joueur, un club, un match ou une compétition.
          </p>
        ) : sections.length === 0 ? (
          <p className={cn('px-1 py-6 text-center text-sm font-semibold', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>
            Aucun résultat pour « {debouncedQuery.trim()} ».
          </p>
        ) : (
          <div className="space-y-4">
            {sections.map((section) => (
              <section key={section.key}>
                <div className="mb-1 flex items-center justify-between gap-2 px-1">
                  <h2 className={cn('text-[10px] font-black uppercase tracking-[0.16em]', L ? 'text-sky-800' : 'text-sky-400')}>
                    {section.title}
                  </h2>
                  {section.total > 3 && seeAll !== section.key ? (
                    <button
                      type="button"
                      className={cn('text-[10px] font-black uppercase tracking-wide', L ? 'text-sky-800' : 'text-sky-300')}
                      onClick={() => setSeeAll(section.key)}
                    >
                      Voir tout ({section.total})
                    </button>
                  ) : null}
                </div>
                <ul
                  className={cn(
                    'overflow-hidden rounded-xl border',
                    L ? 'divide-y divide-tf-dark/10 border-tf-dark/10 bg-white' : 'divide-y divide-white/10 border-white/10 bg-white/[0.03]',
                  )}
                >
                  {section.items.map((r) => (
                    <li key={`${r.kind}-${r.id}`}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left touch-manipulation"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          appNavigate(navigate, r.href, { beforeNavigate: onClose })
                        }}
                      >
                        {r.kind === 'player' ? (
                          <PlayerThumb photoUrl={r.meta?.photoUrl} name={r.title} light={L} />
                        ) : null}
                        <span className="min-w-0 flex-1">
                          <span className={cn('block truncate text-sm font-black', L ? 'text-[#0a223a]' : 'text-white')}>{r.title}</span>
                          {r.subtitle ? (
                            <span className={cn('mt-0.5 flex min-w-0 items-center gap-1.5 text-xs font-semibold', L ? 'text-[#3d5670]' : 'text-sky-100/75')}>
                              {r.kind === 'player' && r.meta?.teamLogoUrl ? (
                                <img
                                  src={r.meta.teamLogoUrl}
                                  alt=""
                                  className="h-3.5 w-3.5 rounded-full object-contain"
                                />
                              ) : null}
                              <span className="truncate">{r.subtitle}</span>
                            </span>
                          ) : null}
                        </span>
                        {r.kind === 'player' && r.meta?.positionShort ? (
                          <span
                            className={cn(
                              'shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black',
                              L ? 'bg-slate-100 text-[#0a223a]' : 'bg-white/10 text-sky-100',
                            )}
                          >
                            {r.meta.positionShort}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>,
    portal,
  )
}
