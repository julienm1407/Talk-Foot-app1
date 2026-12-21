import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Bet } from '../../types/bet'
import type { Match } from '../../types/match'
import { useAuth } from '../../contexts/AuthContext'
import { useUserBets } from '../../hooks/useUserBets'
import { useLeaderboard } from '../../hooks/useLeaderboard'
import { useMatches } from '../../contexts/MatchesContext'
import { useFanPreferences } from '../../contexts/FanPreferencesContext'
import { cn } from '../../utils/cn'
import { resolveTeamLogoUrl } from '../../utils/catalogLogos'
import {
  formatFinalScoreLine,
  formatPronoShareInvite,
  formatShareStoryPick,
  matchWhenLabel,
  pronoSharePageUrl,
  recentFormLine,
  tribuneShareUrl,
} from '../../utils/tribuneShareLinks'
import { nativeShareStory } from '../../utils/shareStoryCard'
import { renderPronoShareCards } from '../../utils/renderPronoShareCard'
import { renderTribuneSouvenir } from '../../utils/renderTribuneSouvenir'
import { fetchMatchPronoTally } from '../../lib/supabase/matchPronoTally'
import { publishPronoShare } from '../../lib/supabase/pronoShares'
import type { PronoSharePayload } from '../../utils/pronoSharePayload'
import { MIN_COMMUNITY_VOTES, randomShareId } from '../../utils/pronoSharePayload'
import { formatScorersLine, scorersFromHighlights } from '../../utils/matchRecap'
import type { Highlight } from '../../data/highlights'
import { readLiveTribuneCamp, type TribuneCamp } from '../../utils/liveTribuneCamp'
import { hubTeamLabel } from '../../utils/teamCardLabel'
import { teamIsClub } from '../../utils/clubIdentity'
import { talkFootKickoffLine } from '../../utils/talkFootMatchWhen'
import { APP_ONELINK_URL } from '../../config/appStores'

type Props = {
  match: Match
  bet?: Bet | null
  kind: 'prono' | 'tribune'
  bestMessage?: string | null
  highlights?: Highlight[]
  campCount?: number
  messageCount?: number
  smokeCount?: number
  motmLabel?: string | null
  camp?: TribuneCamp | null
  className?: string
  tone?: 'light' | 'dark'
}

type Preview = {
  objectUrl: string
  blob: Blob
  fileName: string
  text: string
  shareUrl: string
}

export function ShareStoryActions({
  match,
  bet,
  kind,
  bestMessage,
  highlights = [],
  campCount = 0,
  messageCount = 0,
  smokeCount = 0,
  motmLabel = null,
  camp: campProp = null,
  className,
  tone = 'dark',
}: Props) {
  const { user } = useAuth()
  const [allBets] = useUserBets()
  const { myRank } = useLeaderboard()
  const { matches } = useMatches()
  const { favoriteClubIds } = useFanPreferences()
  const [busy, setBusy] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const displayName = user?.displayName?.trim() || 'Supporteur'
  const lost = kind === 'prono' && bet?.status === 'lost'

  const nextMatch = useMemo(() => {
    const clubIds = favoriteClubIds.filter(Boolean)
    const pool = matches
      .filter((m) => m.status === 'upcoming' && m.id !== match.id)
      .sort((a, b) => +new Date(a.kickoffAt) - +new Date(b.kickoffAt))
    if (clubIds.length) {
      const hit = pool.find(
        (m) => clubIds.some((id) => teamIsClub(m.home, id) || teamIsClub(m.away, id)),
      )
      if (hit) return hit
    }
    return (
      pool.find(
        (m) =>
          teamIsClub(m.home, match.home.id) ||
          teamIsClub(m.away, match.home.id) ||
          teamIsClub(m.home, match.away.id) ||
          teamIsClub(m.away, match.away.id),
      ) ?? null
    )
  }, [matches, favoriteClubIds, match])

  useEffect(() => {
    return () => {
      if (preview?.objectUrl) URL.revokeObjectURL(preview.objectUrl)
    }
  }, [preview?.objectUrl])

  const openPreview = async () => {
    if (!bet && kind === 'prono') {
      setHint('Valide d’abord un prono.')
      return
    }
    setBusy(true)
    setHint(null)
    try {
      if (kind === 'tribune') {
        const camp = campProp ?? readLiveTribuneCamp(match.id) ?? 'neutral'
        const scorersLine = formatScorersLine(scorersFromHighlights(highlights))
        const pick = bet ? formatShareStoryPick(bet, match) : null
        const blob = await renderTribuneSouvenir({
          match,
          camp,
          campCount: Math.max(campCount, camp === 'neutral' ? 1 : campCount),
          messageCount,
          smokeCount,
          scorersLine: scorersLine || undefined,
          pronoLabel: pick ? pick.hero : null,
          pronoWon: bet ? bet.status === 'won' : null,
          bestMoment: bestMessage ?? null,
          motmLabel,
          nextMatchLabel: nextMatch
            ? `${hubTeamLabel(nextMatch.home)} – ${hubTeamLabel(nextMatch.away)}`
            : null,
          nextMatchWhen: nextMatch ? talkFootKickoffLine(nextMatch.kickoffAt) : null,
        })
        const shareUrl = tribuneShareUrl(match.id, 'share_tribune')
        if (preview?.objectUrl) URL.revokeObjectURL(preview.objectUrl)
        setPreview({
          objectUrl: URL.createObjectURL(blob),
          blob,
          fileName: 'talk-foot-tribune.png',
          text: `J’étais en tribune ${match.home.shortName}–${match.away.shortName} 👉 ${APP_ONELINK_URL.replace(/^https?:\/\//, '')}`,
          shareUrl,
        })
        return
      }

      const pick = formatShareStoryPick(bet!, match)
      const vote = await fetchMatchPronoTally(match.id)
      const form = recentFormLine(allBets)
      const state = bet?.status === 'won' ? 'won' : bet?.status === 'lost' ? 'lost' : 'open'
      const sharerId = user?.id ?? 'anon'
      const payload: PronoSharePayload = {
        v: 1,
        matchId: match.id,
        home: match.home.name,
        away: match.away.name,
        homeShort: match.home.shortName,
        awayShort: match.away.shortName,
        homeColor: match.home.colors.primary,
        awayColor: match.away.colors.primary,
        homeLogoUrl:
          resolveTeamLogoUrl(match.home.id, {
            apiLogoUrl: match.home.logoUrl,
            sportMonksTeamId: match.home.sportMonksTeamId,
          }) ?? undefined,
        awayLogoUrl:
          resolveTeamLogoUrl(match.away.id, {
            apiLogoUrl: match.away.logoUrl,
            sportMonksTeamId: match.away.sportMonksTeamId,
          }) ?? undefined,
        competition: match.competition.name,
        when: matchWhenLabel(match),
        displayName,
        outcome: pick.outcome,
        team: pick.team,
        odds: pick.oddsLabel,
        form,
        state,
        sharerId,
        vote: vote && vote.home + vote.draw + vote.away >= MIN_COMMUNITY_VOTES ? vote : undefined,
        wonScore: state === 'won' ? formatFinalScoreLine(match) : undefined,
        week:
          state === 'won'
            ? {
                rank: myRank,
                tokens: Math.max(0, Math.round((bet?.payout ?? 0) - (bet?.stake ?? 0))),
                pct:
                  vote && bet?.market === 'result_1x2'
                    ? Math.round(
                        (100 *
                          (bet.selection === 'home' ? vote.home : bet.selection === 'away' ? vote.away : vote.draw)) /
                          Math.max(1, vote.home + vote.draw + vote.away),
                      )
                    : 0,
              }
            : undefined,
        invite: '',
      }
      const reservedId = randomShareId()
      let shareUrl = pronoSharePageUrl(reservedId, { src: 'share_prono', from: sharerId })
      payload.invite = formatPronoShareInvite(bet!, match, shareUrl)
      let { story: finalStory, og } = await renderPronoShareCards(payload, shareUrl)
      const published = await publishPronoShare({ id: reservedId, payload, story: finalStory, og })
      if (published.id !== reservedId) {
        shareUrl = published.id.startsWith('b.')
          ? tribuneShareUrl(match.id, 'share_prono')
          : pronoSharePageUrl(published.id, { src: 'share_prono', from: sharerId })
        payload.invite = formatPronoShareInvite(bet!, match, shareUrl)
        const again = await renderPronoShareCards(payload, shareUrl)
        finalStory = again.story
      }
      if (preview?.objectUrl) URL.revokeObjectURL(preview.objectUrl)
      setPreview({
        objectUrl: URL.createObjectURL(finalStory),
        blob: finalStory,
        fileName: 'talk-foot-prono.png',
        text: payload.invite,
        shareUrl,
      })
    } catch (err) {
      setHint(err instanceof Error ? `Impossible de générer la carte (${err.message}).` : 'Impossible de générer la carte.')
    } finally {
      setBusy(false)
    }
  }

  const shareFromPreview = async () => {
    if (!preview) return
    setBusy(true)
    setHint(null)
    const result = await nativeShareStory({
      blob: preview.blob,
      title: 'Talk Foot',
      text: preview.text,
      url: preview.shareUrl,
      fileName: preview.fileName,
    })
    setBusy(false)
    if (result === 'unavailable') {
      setHint('Choisis Instagram, Snapchat ou WhatsApp dans la feuille du téléphone.')
    }
  }

  const closePreview = () => {
    if (preview?.objectUrl) URL.revokeObjectURL(preview.objectUrl)
    setPreview(null)
    setHint(null)
  }

  return (
    <div className={cn('mt-2 flex flex-wrap items-center gap-2', className)}>
      <button
        type="button"
        disabled={busy || (kind === 'prono' && !bet)}
        onClick={() => void openPreview()}
        className={cn(
          'rounded-full px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-50',
          lost ? 'bg-slate-600' : 'bg-tf-cta',
        )}
      >
        {busy && !preview
          ? 'Préparation de la carte…'
          : kind === 'tribune'
            ? 'Partager « J’étais en tribune »'
            : lost
              ? 'Revanche ?'
              : 'Partager mon prono'}
      </button>
      {hint && !preview ? (
        <p className={cn('w-full text-[11px] font-semibold', tone === 'light' ? 'text-emerald-800' : 'text-sky-200/90')}>
          {hint}
        </p>
      ) : null}
      {preview
        ? createPortal(
            <div
              className="fixed inset-0 z-[2147483600] flex items-end justify-center bg-black/75 p-3 sm:items-center"
              role="dialog"
              aria-modal="true"
              aria-label="Carte à partager"
              onClick={closePreview}
            >
              <div
                className="max-h-[94dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-[#071525] p-3 text-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-sky-200/80">Aperçu story</p>
                <img
                  src={preview.objectUrl}
                  alt=""
                  className="mt-2 w-full rounded-xl border border-white/10"
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void shareFromPreview()}
                    className="flex-1 rounded-xl bg-tf-cta py-2.5 text-sm font-black text-white disabled:opacity-60"
                  >
                    Partager
                  </button>
                  <button
                    type="button"
                    onClick={closePreview}
                    className="rounded-xl border border-white/20 px-3 py-2.5 text-sm font-bold text-white/80"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
