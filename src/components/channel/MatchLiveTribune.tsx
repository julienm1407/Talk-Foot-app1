import { useEffect, useMemo, useRef, useState } from 'react'
import type { Match } from '../../types/match'
import type { MatchTribuneZone } from '../../types/chat'
import { cn } from '../../utils/cn'
import { hubTeamLabel } from '../../utils/teamCardLabel'
import { formatSocialCount } from '../../utils/socialCountDisplay'
import { APP_ONELINK_URL } from '../../config/appStores'
import { nativeShareStory } from '../../utils/shareStoryCard'
import { renderTribuneSouvenir } from '../../utils/renderTribuneSouvenir'
import { officialTeamColors } from '../../utils/clubIdentity'
import {
  autoTribuneCamp,
  readLiveTribuneCamp,
  tifoRichnessTier,
  tifoTierThreshold,
  tribuneCampToZone,
  TRIBUNE_BUT_WINDOW_MS,
  TRIBUNE_FX_COOLDOWN_MS,
  writeLiveTribuneCamp,
  type TribuneCamp,
  type TribuneFxKind,
} from '../../utils/liveTribuneCamp'
import { useLiveTribunePresence } from '../../hooks/useLiveTribunePresence'
import { useFanPreferences } from '../../contexts/FanPreferencesContext'

function clubShort(team: Match['home']): string {
  const short = (team.shortName || '').trim()
  if (short && short.length <= 8) return short
  return hubTeamLabel(team)
}

function supporterLine(count: number): string | null {
  const n = formatSocialCount(count)
  return n ? `${n} supporters` : null
}

export function MatchLiveTribune({
  match,
  displayName,
  onCampChange,
  compact = false,
  fxEnabled = true,
}: {
  match: Match
  displayName: string
  onCampChange?: (zone: MatchTribuneZone) => void
  compact?: boolean
  fxEnabled?: boolean
}) {
  const { favoriteClubIds } = useFanPreferences()
  const homeName = hubTeamLabel(match.home)
  const awayName = hubTeamLabel(match.away)
  const homeShort = clubShort(match.home)
  const awayShort = clubShort(match.away)
  const [camp, setCamp] = useState<TribuneCamp | null>(() => {
    const auto = autoTribuneCamp(match.home, match.away, favoriteClubIds)
    if (auto) return auto
    return readLiveTribuneCamp(match.id)
  })
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [goalSide, setGoalSide] = useState<'home' | 'away' | null>(null)
  const [goalUntil, setGoalUntil] = useState(0)
  const [shareHint, setShareHint] = useState<string | null>(null)
  const [shareBusy, setShareBusy] = useState(false)
  const scoreRef = useRef({ home: match.score?.home ?? 0, away: match.score?.away ?? 0 })
  const onCampChangeRef = useRef(onCampChange)
  onCampChangeRef.current = onCampChange

  useEffect(() => {
    const auto = autoTribuneCamp(match.home, match.away, favoriteClubIds)
    if (auto) {
      setCamp(auto)
      writeLiveTribuneCamp(match.id, auto)
      onCampChangeRef.current?.(tribuneCampToZone(auto))
      return
    }
    if (favoriteClubIds.length === 0) {
      const stored = readLiveTribuneCamp(match.id)
      setCamp(stored)
      if (stored) onCampChangeRef.current?.(tribuneCampToZone(stored))
      return
    }
    const stored = readLiveTribuneCamp(match.id)
    if (stored) {
      setCamp(stored)
      onCampChangeRef.current?.(tribuneCampToZone(stored))
    }
  }, [match.id, match.home.id, match.away.id, match.home.sportMonksTeamId, match.away.sportMonksTeamId, favoriteClubIds])

  const pickCamp = (next: TribuneCamp) => {
    setCamp(next)
    writeLiveTribuneCamp(match.id, next)
    onCampChange?.(tribuneCampToZone(next))
  }

  const finished = match.status === 'finished'
  const { counts, burst, ambiance, butCries, publishFx } = useLiveTribunePresence({
    matchId: match.id,
    camp,
    displayName: displayName.trim() || 'Fan',
    enabled: Boolean(camp),
  })

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 400)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    const h = match.score?.home ?? 0
    const a = match.score?.away ?? 0
    const prev = scoreRef.current
    if (h > prev.home) {
      setGoalSide('home')
      setGoalUntil(Date.now() + TRIBUNE_BUT_WINDOW_MS)
    } else if (a > prev.away) {
      setGoalSide('away')
      setGoalUntil(Date.now() + TRIBUNE_BUT_WINDOW_MS)
    }
    scoreRef.current = { home: h, away: a }
  }, [match.score?.home, match.score?.away])

  const cooling = now < cooldownUntil
  const live = match.status === 'live'
  const butOpen = live && goalSide != null && now < goalUntil && camp === goalSide
  const showPct = !ambiance.crowdTooSmall && ambiance.displayHomePct != null && ambiance.displayAwayPct != null
  const homePct = ambiance.displayHomePct ?? 0
  const awayPct = ambiance.displayAwayPct ?? 0
  const myCount = camp ? counts[camp] : 0
  const butLabel = goalSide ? formatSocialCount(butCries[goalSide]) : null

  const tap = async (kind: TribuneFxKind) => {
    if (!camp || cooling || finished || !fxEnabled) return
    if (kind === 'but' && !butOpen) return
    setCooldownUntil(Date.now() + TRIBUNE_FX_COOLDOWN_MS)
    await publishFx(kind)
  }

  const share = async () => {
    if (!camp) return
    setShareBusy(true)
    setShareHint(null)
    try {
      const blob = await renderTribuneSouvenir({
        match,
        camp,
        campCount: myCount,
        ambiancePercent: camp === 'away' ? awayPct : homePct,
      })
      const vs = `${homeName}–${awayName}`
      const out = await nativeShareStory({
        blob,
        title: `Tribune ${vs}`,
        text: `J’étais dans la tribune ${camp === 'home' ? homeName : camp === 'away' ? awayName : 'Neutre'} · Talk Foot`,
        url: APP_ONELINK_URL,
        fileName: `talkfoot-tribune-${match.id}.png`,
      })
      if (out === 'unavailable') setShareHint('Partage indisponible sur cet appareil.')
    } catch {
      setShareHint('Impossible de générer l’image.')
    } finally {
      setShareBusy(false)
    }
  }

  const homeColors = officialTeamColors(match.home)
  const awayColors = officialTeamColors(match.away)
  const hp = homeColors.primary
  const hs = homeColors.secondary
  const ap = awayColors.primary
  const as = awayColors.secondary
  const homeTier = tifoRichnessTier(counts.home)
  const awayTier = tifoRichnessTier(counts.away)
  const selectedTifo =
    camp === 'home' && homeTier > 0
      ? { name: homeShort, palier: tifoTierThreshold(counts.home) }
      : camp === 'away' && awayTier > 0
        ? { name: awayShort, palier: tifoTierThreshold(counts.away) }
        : null

  const selectedOnLeft = camp === 'away'
  const left = selectedOnLeft
    ? { camp: 'away' as const, short: awayShort, p: ap, s: as, count: counts.away, tier: awayTier }
    : { camp: 'home' as const, short: homeShort, p: hp, s: hs, count: counts.home, tier: homeTier }
  const right = selectedOnLeft
    ? { camp: 'home' as const, short: homeShort, p: hp, s: hs, count: counts.home, tier: homeTier }
    : { camp: 'away' as const, short: awayShort, p: ap, s: as, count: counts.away, tier: awayTier }

  const cards = useMemo(
    () =>
      [
        { id: 'home' as const, title: `Tribune ${homeShort}`, count: counts.home, color: hp },
        { id: 'away' as const, title: `Tribune ${awayShort}`, count: counts.away, color: ap },
        { id: 'neutral' as const, title: 'Neutre', count: counts.neutral, color: '#334155' },
      ] as const,
    [homeShort, awayShort, counts.home, counts.away, counts.neutral, hp, ap],
  )

  const actionsOn = Boolean(camp) && fxEnabled && !finished

  return (
    <div className={cn('space-y-2.5', compact && 'space-y-2')}>
      <p className="text-[11px] font-semibold text-white/55">
        <span className="font-black uppercase tracking-[0.16em] text-tf-app-muted">Ma tribune</span>
        {' · '}
        un tap pour mettre l’ambiance
      </p>

      <div className="grid grid-cols-3 gap-1.5">
        {cards.map((c) => {
          const selected = camp === c.id
          const n = supporterLine(c.count)
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => pickCamp(c.id)}
              className={cn(
                'min-h-[3.4rem] rounded-xl border px-2 py-2 text-center transition',
                selected
                  ? 'border-white/25 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.12)]'
                  : 'border-white/10 bg-[#0b1728] text-white/70',
              )}
              style={selected ? { background: `linear-gradient(180deg, ${c.color}ee, #0b1724)` } : undefined}
            >
              <span className="block text-[11px] font-black leading-tight">{c.title}</span>
              {n ? <span className="mt-0.5 block text-[10px] font-bold text-white/70">{n}</span> : null}
            </button>
          )
        })}
      </div>

      <div
        className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#07111d] px-2.5 pb-3 pt-2.5"
        style={{ minHeight: compact ? 210 : 236 }}
      >
        {selectedTifo ? (
          <div className="mb-2 flex justify-center">
            <p className="rounded-full bg-black/45 px-3 py-1 text-center text-[10px] font-black text-white shadow-sm">
              🎉 Tifo {selectedTifo.name} déployé · palier {selectedTifo.palier} supporters
            </p>
          </div>
        ) : null}

        <div className="relative mx-auto flex h-[176px] max-w-[360px] items-stretch gap-2 sm:h-[196px]">
          <StandColumn
            side={left}
            selected={camp === left.camp}
            burst={burst?.camp === left.camp ? burst.kind : null}
            showTifo={left.tier > 0}
          />
          <PitchGraphic />
          <StandColumn
            side={right}
            selected={camp === right.camp}
            burst={burst?.camp === right.camp ? burst.kind : null}
            showTifo={right.tier > 0}
          />
        </div>

        <div className="mt-2 flex justify-between px-1 text-[10px] font-black text-white/80">
          <span>
            {supporterLine(left.count) ? (
              <>
                <span className="mr-1 inline-block size-1.5 rounded-full" style={{ background: left.p }} />
                {left.count} · {left.short}
              </>
            ) : (
              left.short
            )}
          </span>
          <span>
            {supporterLine(right.count) ? `${right.count} · ${right.short}` : right.short}
          </span>
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between text-[10px] font-black uppercase tracking-wide text-tf-app-muted">
          <span>Ambiance en direct</span>
          <span className="normal-case tracking-normal text-white/70">
            {showPct
              ? camp === 'away'
                ? `${awayShort} ${awayPct} % · ${homePct} % ${homeShort}`
                : `${homeShort} ${homePct} % · ${awayPct} % ${awayShort}`
              : 'pas encore assez de monde'}
          </span>
        </div>
        <div className="flex h-2.5 overflow-hidden rounded-full bg-white/10">
          {showPct && camp === 'away' ? (
            <>
              <div className="h-full" style={{ width: `${awayPct}%`, background: ap }} />
              <div className="h-full" style={{ width: `${homePct}%`, background: hp }} />
            </>
          ) : showPct ? (
            <>
              <div className="h-full" style={{ width: `${homePct}%`, background: hp }} />
              <div className="h-full" style={{ width: `${awayPct}%`, background: ap }} />
            </>
          ) : null}
        </div>
      </div>

      {butOpen ? (
        <button
          type="button"
          onClick={() => void tap('but')}
          disabled={cooling}
          className="tf-live-goal-burst w-full rounded-2xl bg-gradient-to-b from-amber-400 to-orange-600 py-3 text-lg font-black text-white shadow-lg disabled:opacity-60"
        >
          BUUUT !
        </button>
      ) : null}
      {goalSide && now < goalUntil && butLabel ? (
        <p className="text-center text-[11px] font-bold text-amber-200">
          {butLabel} supporters ont crié BUUUT
        </p>
      ) : null}

      {actionsOn ? (
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              ['clap', '👏', 'Applaudir'],
              ['smoke', '🔥', 'Fumigène'],
              ['chant', '📣', 'Chant'],
              ['flash', '📱', 'Flash'],
            ] as const
          ).map(([kind, emoji, label]) => (
            <button
              key={kind}
              type="button"
              disabled={cooling}
              onClick={() => void tap(kind)}
              className={cn(
                'flex min-h-[4.1rem] flex-col items-center justify-center rounded-2xl border bg-[#0b1728] text-[10px] font-black text-white disabled:opacity-45',
                burst?.kind === kind && burst.camp === camp
                  ? 'border-amber-300/80 shadow-[0_0_0_1px_rgba(251,191,36,0.45)]'
                  : 'border-white/12',
              )}
            >
              <span className="text-2xl leading-none">{emoji}</span>
              <span className="mt-1">{label}</span>
            </button>
          ))}
        </div>
      ) : null}
      {actionsOn ? (
        <p className="text-center text-[10px] font-semibold text-white/45">
          Chaque tap anime la tribune en direct pour tout le monde
        </p>
      ) : null}

      {finished ? (
        <button
          type="button"
          disabled={shareBusy || !camp}
          onClick={() => void share()}
          className="w-full rounded-xl bg-tf-cta py-2.5 text-sm font-black text-white disabled:opacity-50"
        >
          {shareBusy ? '…' : 'Partager'}
        </button>
      ) : null}
      {shareHint ? <p className="text-center text-[11px] font-semibold text-tf-app-muted">{shareHint}</p> : null}
    </div>
  )
}

function PitchGraphic() {
  return (
    <div className="relative h-full w-[42%] min-w-[100px] overflow-hidden rounded-md border border-emerald-300/25 bg-[#1f7a3a]">
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, transparent 0 10px, rgba(0,0,0,0.12) 10px 20px)',
        }}
      />
      <div className="absolute inset-[8%] rounded-sm border border-white/35" />
      <div className="absolute left-1/2 top-[8%] h-[84%] w-px -translate-x-1/2 bg-white/35" />
      <div className="absolute left-1/2 top-1/2 size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/35" />
      <div className="absolute left-[8%] top-[28%] h-[44%] w-[14%] border border-white/30" />
      <div className="absolute right-[8%] top-[28%] h-[44%] w-[14%] border border-white/30" />
    </div>
  )
}

function StandColumn({
  side,
  selected,
  burst,
  showTifo,
}: {
  side: { camp: 'home' | 'away'; short: string; p: string; s: string; count: number; tier: number }
  selected: boolean
  burst: TribuneFxKind | null
  showTifo: boolean
}) {
  const dots = Math.min(18, Math.max(0, side.count))
  return (
    <div
      className={cn(
        'relative w-[31%] overflow-hidden rounded-lg border',
        selected ? 'border-white/35 shadow-[0_0_18px_rgba(225,29,72,0.28)]' : 'border-white/10',
      )}
      style={{
        background: `linear-gradient(180deg, ${side.p} 0%, ${side.s} 52%, ${side.p} 100%)`,
      }}
    >
      {showTifo ? (
        <div
          className="absolute inset-[6%] flex items-center justify-center rounded-sm border border-white/20"
          style={{
            background: `repeating-linear-gradient(90deg, ${side.p} 0 8px, #fff 8px 11px, ${side.s} 11px 19px, ${side.p} 19px 27px)`,
          }}
        >
          <span
            className="text-[11px] font-black uppercase tracking-[0.18em] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            {side.short}
          </span>
        </div>
      ) : null}

      {burst === 'smoke' ? (
        <>
          <div
            className="pointer-events-none absolute inset-x-1 bottom-0 h-3/4 rounded-full blur-md"
            style={{ background: side.p, animation: 'tf-tribune-smoke 1.6s ease-out forwards', opacity: 0.55 }}
          />
          <div
            className="pointer-events-none absolute inset-x-3 bottom-2 h-1/2 rounded-full blur-lg"
            style={{ background: side.s, animation: 'tf-tribune-smoke 1.8s ease-out 0.1s forwards' }}
          />
        </>
      ) : null}
      {burst === 'flash'
        ? Array.from({ length: 8 }, (_, i) => (
            <span
              key={i}
              className="pointer-events-none absolute size-1.5 rounded-full bg-white"
              style={{
                left: `${12 + (i * 11) % 76}%`,
                top: `${18 + (i * 17) % 64}%`,
                animation: `tf-phone-flash ${0.9 + (i % 3) * 0.15}s ease-out`,
              }}
            />
          ))
        : null}
      {burst === 'clap' ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-full origin-bottom bg-white/25 [animation:tf-tribune-wave_0.9s_ease-in-out]" />
      ) : null}
      {burst === 'chant' ? (
        <>
          {['Olé', side.short, 'Allez'].map((txt, i) => (
            <span
              key={txt}
              className="pointer-events-none absolute rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] font-black text-white"
              style={{
                left: `${10 + i * 22}%`,
                bottom: `${12 + i * 10}%`,
                animation: `tf-tribune-chant 1.6s ease-out ${i * 0.12}s forwards`,
              }}
            >
              {txt}
            </span>
          ))}
        </>
      ) : null}
      {burst === 'but' ? <div className="tf-live-goal-burst pointer-events-none absolute inset-0 bg-amber-300/35" /> : null}

      {!showTifo && dots > 0 ? (
        <div className="absolute inset-0 flex flex-wrap content-center justify-center gap-1 p-2">
          {Array.from({ length: Math.min(dots, 14) }, (_, i) => (
            <span key={i} className="size-1 rounded-full bg-white/70" />
          ))}
        </div>
      ) : null}
    </div>
  )
}
