import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useDebates } from '../contexts/DebatesContext'
import { useMatches } from '../contexts/MatchesContext'
import { useEffect, useState } from 'react'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { fetchDebateById } from '../lib/supabase/debates'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import type { Debate } from '../data/debates'
import { Button } from '../components/ui/Button'
import { cn } from '../utils/cn'
import { getAppSectionTheme } from '../theme/appSectionThemes'
import { DebateSalonPanel } from '../components/debate/DebateSalonPanel'
import { DebateGroupBadge } from '../components/debate/DebateGroupBadge'
import { DebateQuickVote } from '../components/debate/DebateQuickVote'
import { ReportUserModal } from '../components/social/ReportUserModal'
import { useAuth } from '../contexts/AuthContext'
import { formatSocialCount } from '../utils/socialCountDisplay'
import { hubTeamLabel } from '../utils/teamCardLabel'

export function DebateDetailPage() {
  const { debateId } = useParams()
  const navigate = useNavigate()
  const { user: authUser } = useAuth()
  const isSiteAdmin = Boolean(authUser?.isAdmin)
  const { getDebateById, refresh, deleteDebateAsAdmin, loading: debatesLoading } = useDebates()
  const { matches, hydrated } = useMatches()
  const [debate, setDebate] = useState<Debate | undefined>(
    debateId ? getDebateById(debateId) : undefined,
  )
  const [loading, setLoading] = useState(Boolean(debateId && !debate))
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)

  useEffect(() => {
    if (!debateId) {
      setDebate(undefined)
      setLoading(false)
      return
    }
    const cached = getDebateById(debateId)
    if (cached) {
      setDebate(cached)
      setLoading(false)
      return
    }
    const catalogId =
      debateId.startsWith('d-motd-') || debateId.startsWith('d-bank-') || debateId.startsWith('d-admin-')
    if (catalogId) {
      if (debatesLoading || !hydrated) return
      setDebate(undefined)
      setLoading(false)
      return
    }
    if (!isSupabaseConfigured()) {
      setDebate(undefined)
      setLoading(false)
      return
    }
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    void fetchDebateById(sb, debateId).then((row) => {
      if (!cancelled) {
        setDebate(row)
        setLoading(false)
        if (row) void refresh()
      }
    })
    return () => {
      cancelled = true
    }
  }, [debateId, debatesLoading, getDebateById, hydrated, refresh])

  if (loading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
        <p className="text-sm font-semibold text-tf-grey">Chargement du débat…</p>
      </div>
    )
  }

  if (!debate) {
    return <Navigate to="/debates" replace />
  }

  const dth = getAppSectionTheme('debates')
  const linkedGroupId = debate.groupId?.trim() || null
  const linkedMatchId =
    debate.matchId ?? (debate.id.startsWith('d-motd-') ? debate.id.slice('d-motd-'.length) : null)
  const linkedMatch = linkedMatchId ? matches.find((m) => m.id === linkedMatchId) : null
  const choices = (debate.choices ?? []).map((c) => c.trim()).filter(Boolean)

  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 max-w-full flex-1 flex-col overflow-x-clip',
        'max-lg:h-full max-lg:gap-1 max-lg:overflow-hidden',
        'lg:gap-3 lg:space-y-6',
      )}
      data-no-swipe="true"
    >
      <div className="hidden flex-wrap items-center gap-3 text-sm font-bold lg:flex">
        <Link to="/" className="text-tf-grey hover:text-tf-dark">
          Accueil
        </Link>
        <span className="text-tf-grey-pastel">/</span>
        <Link
          to="/debates"
          className={cn('text-tf-grey hover:text-tf-dark', dth.page.eyebrowClass, 'hover:underline')}
        >
          Débats
        </Link>
        <span className="text-tf-grey-pastel">/</span>
        <span className="truncate text-tf-dark">Fil</span>
      </div>

      <header
        className={cn(
          'shrink-0 overflow-hidden rounded-2xl border border-orange-200/40 shadow-tf-card max-lg:rounded-xl',
          'max-lg:max-h-[min(42dvh,18rem)] max-lg:overflow-y-auto max-lg:overscroll-y-contain',
        )}
        style={{ ['--debate-accent' as string]: debate.accent }}
      >
        <div
          className="relative px-4 py-4 sm:px-6 sm:py-6 max-lg:px-2.5 max-lg:py-2"
          style={{
            background: `linear-gradient(155deg, ${debate.accent} 0%, color-mix(in srgb, ${debate.accent} 42%, #0a1628) 52%, #061018 100%)`,
          }}
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.12]"
            style={{
              background: `radial-gradient(ellipse 100% 70% at 15% 0%, #fff, transparent 50%)`,
            }}
            aria-hidden
          />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-1.5 max-lg:gap-1">
              {debate.trending ? (
                <span className="inline-flex rounded-full bg-white/18 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white ring-1 ring-white/35 max-lg:px-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]">
                  🔥 Tendance
                </span>
              ) : null}
              <span className="inline-flex rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white ring-1 ring-emerald-300/40 max-lg:px-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]">
                Ouvert à tous
              </span>
              {linkedGroupId ? <DebateGroupBadge groupId={linkedGroupId} /> : null}
            </div>
            {linkedMatch ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/30 px-2.5 py-2">
                <p className="text-[11px] font-black text-white">
                  {hubTeamLabel(linkedMatch.home)} – {hubTeamLabel(linkedMatch.away)}
                </p>
                <Link
                  to={`/channel/${linkedMatch.id}`}
                  className="rounded-lg bg-white/15 px-2.5 py-1 text-[10px] font-black text-white"
                >
                  Aller à la tribune du match
                </Link>
              </div>
            ) : null}
            <h1 className="mt-1.5 font-display text-xl font-black leading-[1.15] tracking-tight text-white [text-shadow:0_2px_18px_rgba(0,0,0,0.4),0_1px_2px_rgba(0,0,0,0.55)] max-lg:line-clamp-2 max-lg:text-[0.95rem] sm:mt-3 sm:text-3xl sm:leading-[1.12]">
              {debate.title}
            </h1>
            {debate.excerpt ? (
            <p
              className={cn(
                'mt-2 line-clamp-1 max-w-2xl text-sm font-semibold leading-relaxed text-white/85',
                'sm:mt-3 sm:text-[0.9375rem]',
              )}
            >
              {debate.excerpt}
            </p>
            ) : null}
            {choices.length >= 2 ? (
              <div className="mt-3">
                <DebateQuickVote debateId={debate.id} choices={choices} />
              </div>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-black max-lg:mt-1.5 sm:mt-4 sm:gap-2 sm:text-sm">
              {formatSocialCount(debate.participantsCount) ? (
              <span className="rounded-lg border border-white/30 bg-white/14 px-2 py-1 text-white/95 backdrop-blur-sm sm:rounded-xl sm:px-4 sm:py-2">
                👥 {formatSocialCount(debate.participantsCount)} participants
              </span>
              ) : null}
              {formatSocialCount(debate.messagesCount) ? (
              <span className="rounded-lg border border-white/30 bg-white/14 px-2 py-1 text-white/95 backdrop-blur-sm sm:rounded-xl sm:px-4 sm:py-2">
                💬 {formatSocialCount(debate.messagesCount)} messages
              </span>
              ) : null}
              <button
                type="button"
                className="rounded-lg border border-rose-300/50 bg-rose-500/25 px-2 py-1 text-white backdrop-blur-sm transition hover:bg-rose-500/40 max-lg:text-[10px] sm:rounded-xl sm:px-4 sm:py-2"
                onClick={() => setReportOpen(true)}
              >
                Signaler
              </button>
              {isSiteAdmin ? (
                <button
                  type="button"
                  disabled={deleteBusy}
                  className="rounded-lg border border-rose-300/50 bg-rose-500/25 px-2 py-1 text-white backdrop-blur-sm transition hover:bg-rose-500/40 disabled:opacity-60 max-lg:text-[10px] sm:rounded-xl sm:px-4 sm:py-2"
                  onClick={() => {
                    if (deleteBusy) return
                    const ok = window.confirm(
                      `Supprimer définitivement le débat « ${debate.title} » ?\n\nTous les messages du fil seront effacés. Action admin irréversible.`,
                    )
                    if (!ok) return
                    setDeleteBusy(true)
                    void deleteDebateAsAdmin(debate.id).then((result) => {
                      setDeleteBusy(false)
                      if (!result.ok) {
                        window.alert('Suppression impossible (droits admin requis).')
                        return
                      }
                      navigate('/debates', { replace: true })
                    })
                  }}
                >
                  {deleteBusy ? 'Suppression…' : '🗑 Supprimer (admin)'}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <DebateSalonPanel debate={debate} className="min-h-0 flex-1" />

      <ReportUserModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="debate"
        targetId={debate.id}
        reportedDisplayName={debate.title}
        title="Signaler ce débat"
      />

      <div className="hidden shrink-0 flex-wrap justify-center gap-3 lg:flex">
        <Link to="/debates">
          <Button variant="soft" className="tf-interactive-press rounded-2xl px-5 py-3 text-sm font-black">
            Autres débats
          </Button>
        </Link>
        {linkedGroupId ? (
          <Link to={`/group/${linkedGroupId}`}>
            <Button variant="ghost" className="tf-interactive-press rounded-2xl px-5 py-3 text-sm font-black">
              Voir la tribune liée
            </Button>
          </Link>
        ) : null}
      </div>
    </div>
  )
}
