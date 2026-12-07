import { useEffect, useMemo, useRef, useState } from 'react'
import type { Match } from '../../types/match'
import type { MatchTribuneZone } from '../../types/chat'
import { cn } from '../../utils/cn'
import { hubTeamLabel } from '../../utils/teamCardLabel'
import { formatSocialCount } from '../../utils/socialCountDisplay'
import { APP_ONELINK_URL } from '../../config/appStores'
import { nativeShareStory } from '../../utils/shareStoryCard'
import { renderTribuneSouvenir } from '../../utils/renderTribuneSouvenir'
import {
  ambiancePercents,
  autoTribuneCamp,
  readLiveTribuneCamp,
  tifoRichnessTier,
  TRIBUNE_BUT_WINDOW_MS,
  TRIBUNE_FX_COOLDOWN_MS,
  writeLiveTribuneCamp,
  type TribuneCamp,
  type TribuneFxKind,
} from '../../utils/liveTribuneCamp'
import { useLiveTribunePresence } from '../../hooks/useLiveTribunePresence'
import { useFanPreferences } from '../../contexts/FanPreferencesContext'

function campToZone(camp: TribuneCamp): MatchTribuneZone {
  if (camp === 'home') return 'home-ultras'
  if (camp === 'away') return 'away-ultras'
  return 'neutres'
}

function seatDots(count: number, max = 48): boolean[] {
  const n = Math.min(max, Math.max(1, count))
  return Array.from({ length: max }, (_, i) => i < n)
}

export function MatchLiveTribune({
  match,
  displayName,
  onCampChange,
  compact = false,
}: {
  match: Match
  displayName: string
  onCampChange?: (zone: MatchTribuneZone) => void
  compact?: boolean
}) {
  const { favoriteClubIds } = useFanPreferences()
  const homeName = hubTeamLabel(match.home)
  const awayName = hubTeamLabel(match.away)
  const [camp, setCamp] = useState<TribuneCamp | null>(() => readLiveTribuneCamp(match.id))
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [tifoOn, setTifoOn] = useState(false)
  const [tifoMsg, setTifoMsg] = useState<string | null>(null)
  const [goalSide, setGoalSide] = useState<'home' | 'away' | null>(null)
  const [goalUntil, setGoalUntil] = useState(0)
  const [shareHint, setShareHint] = useState<string | null>(null)
  const [shareBusy, setShareBusy] = useState(false)
  const scoreRef = useRef({ home: match.score?.home ?? 0, away: match.score?.away ?? 0 })
  const tifoShownRef = useRef(false)
  const onCampChangeRef = useRef(onCampChange)
  onCampChangeRef.current = onCampChange

  useEffect(() => {
    const stored = readLiveTribuneCamp(match.id)
    if (stored) {
      setCamp(stored)
      onCampChangeRef.current?.(campToZone(stored))
      return
    }
    const auto = autoTribuneCamp(match.home.id, match.away.id, favoriteClubIds)
    if (auto) {
      setCamp(auto)
      writeLiveTribuneCamp(match.id, auto)
      onCampChangeRef.current?.(campToZone(auto))
    }
  }, [match.id, match.home.id, match.away.id, favoriteClubIds])

  const pickCamp = (next: TribuneCamp) => {
    setCamp(next)
    writeLiveTribuneCamp(match.id, next)
    onCampChange?.(campToZone(next))
  }

  const live = match.status === 'live'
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
    if (!live || tifoShownRef.current || !camp) return
    const kick = Date.parse(match.kickoffAt)
    if (!Number.isFinite(kick)) return
    if (now - kick < 0 || now - kick > 4 * 60_000) return
    tifoShownRef.current = true
    setTifoOn(true)
    const n = camp === 'neutral' ? counts.neutral : counts[camp]
    const label = camp === 'home' ? homeName : camp === 'away' ? awayName : 'Neutres'
    setTifoMsg(`Votre tifo est déployé ! ${n} supporter${n > 1 ? 's' : ''} ${label} présent${n > 1 ? 's' : ''}.`)
    const hide = window.setTimeout(() => setTifoOn(false), 8000)
    return () => window.clearTimeout(hide)
  }, [live, camp, match.kickoffAt, now, counts, homeName, awayName])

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
  const butOpen = live && goalSide != null && now < goalUntil && camp === goalSide
  const amp = ambiancePercents(ambiance.home, ambiance.away)
  const myCount = camp ? counts[camp] : 0
  const homeLabel = formatSocialCount(counts.home)
  const awayLabel = formatSocialCount(counts.away)
  const butLabel = goalSide ? formatSocialCount(butCries[goalSide]) : null

  const tap = async (kind: TribuneFxKind) => {
    if (!camp || cooling || finished) return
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
        ambiancePercent: camp === 'away' ? amp.away : amp.home,
      })
      const vs = `${homeName}–${awayName}`
      const out = await nativeShareStory({
        blob,
        title: `Tribune ${vs}`,
        text: `J’étais dans la tribune ${camp === 'home' ? homeName : camp === 'away' ? awayName : 'Neutres'} · Talk Foot`,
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

  const homeSeats = useMemo(() => seatDots(Math.max(counts.home, camp === 'home' ? 1 : 0)), [counts.home, camp])
  const awaySeats = useMemo(() => seatDots(Math.max(counts.away, camp === 'away' ? 1 : 0)), [counts.away, camp])
  const neuSeats = useMemo(
    () => seatDots(Math.max(counts.neutral, camp === 'neutral' ? 1 : 0), 18),
    [counts.neutral, camp],
  )

  const hp = match.home.colors.primary
  const hs = match.home.colors.secondary
  const ap = match.away.colors.primary
  const as = match.away.colors.secondary
  const homeTier = tifoRichnessTier(counts.home)
  const awayTier = tifoRichnessTier(counts.away)

  return (
    <div className={cn('space-y-2.5', compact && 'space-y-2')}>
      <p className="text-[11px] font-black uppercase tracking-[0.16em] text-tf-app-muted">Ma tribune</p>

      {!camp ? (
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['home', `Je supporte ${homeName}`, hp],
              ['away', `Je supporte ${awayName}`, ap],
              ['neutral', 'Neutre', '#64748b'],
            ] as const
          ).map(([id, label, color]) => (
            <button
              key={id}
              type="button"
              onClick={() => pickCamp(id)}
              className="min-h-[3.25rem] rounded-xl border border-white/15 px-2 py-2 text-center text-[11px] font-black text-white shadow-sm"
              style={{ background: `linear-gradient(180deg, ${color}cc, #0b1724)` }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex gap-1.5">
          {(
            [
              ['home', homeName, hp],
              ['away', awayName, ap],
              ['neutral', 'Neutres', '#475569'],
            ] as const
          ).map(([id, label, color]) => (
            <button
              key={id}
              type="button"
              onClick={() => pickCamp(id)}
              className={cn(
                'min-h-9 flex-1 rounded-lg px-2 text-[10px] font-black transition',
                camp === id ? 'ring-2 ring-white/80 text-white' : 'text-white/70 opacity-80',
              )}
              style={{ backgroundColor: color }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div
        className="relative overflow-hidden rounded-2xl border border-white/12"
        style={{ minHeight: compact ? 168 : 200, background: '#050b14' }}
      >
        <div
          className="absolute inset-y-0 left-0 w-1/2 opacity-90"
          style={{ background: `linear-gradient(90deg, ${hp} 0%, ${hs}88 70%, transparent)` }}
        />
        <div
          className="absolute inset-y-0 right-0 w-1/2 opacity-90"
          style={{ background: `linear-gradient(270deg, ${ap} 0%, ${as}88 70%, transparent)` }}
        />
        <div className="absolute inset-x-[18%] top-[6%] h-[16%] rounded-md bg-slate-600/50">
          <div className="flex h-full flex-wrap content-center justify-center gap-0.5 px-2">
            {neuSeats.map((on, i) => (
              <span
                key={i}
                className={cn('size-1.5 rounded-full', on ? 'bg-white/90' : 'bg-white/15')}
              />
            ))}
          </div>
        </div>
        <div className="absolute bottom-[38%] left-[8%] right-[8%] h-[22%] rounded-[45%] border border-emerald-300/30 bg-emerald-800/50" />
        <div className="absolute bottom-[8%] left-[4%] right-[52%] top-[28%] px-2">
          <div className="flex h-full flex-wrap content-end gap-0.5">
            {homeSeats.map((on, i) => (
              <span
                key={i}
                className={cn('size-1.5 rounded-sm', on ? 'bg-white shadow-[0_0_6px_white]' : 'bg-black/25')}
              />
            ))}
          </div>
        </div>
        <div className="absolute bottom-[8%] left-[52%] right-[4%] top-[28%] px-2">
          <div className="flex h-full flex-wrap content-end justify-end gap-0.5">
            {awaySeats.map((on, i) => (
              <span
                key={i}
                className={cn('size-1.5 rounded-sm', on ? 'bg-white shadow-[0_0_6px_white]' : 'bg-black/25')}
              />
            ))}
          </div>
        </div>

        {(tifoOn || live) && homeTier > 0 ? (
          <div
            className="pointer-events-none absolute bottom-[42%] left-[6%] right-[52%] rounded-sm px-1 py-1 text-center text-[10px] font-black uppercase tracking-wide text-white shadow-lg"
            style={{
              background: `repeating-linear-gradient(90deg, ${hp} 0 10px, ${hs} 10px 20px)`,
              opacity: 0.35 + homeTier * 0.12,
            }}
          >
            {homeName}
          </div>
        ) : null}
        {(tifoOn || live) && awayTier > 0 ? (
          <div
            className="pointer-events-none absolute bottom-[42%] left-[52%] right-[6%] rounded-sm px-1 py-1 text-center text-[10px] font-black uppercase tracking-wide text-white shadow-lg"
            style={{
              background: `repeating-linear-gradient(-90deg, ${ap} 0 10px, ${as} 10px 20px)`,
              opacity: 0.35 + awayTier * 0.12,
            }}
          >
            {awayName}
          </div>
        ) : null}

        {burst ? (
          <div
            className={cn(
              'pointer-events-none absolute inset-y-0 w-1/2',
              burst.camp === 'away' ? 'right-0' : burst.camp === 'home' ? 'left-0' : 'inset-x-[18%] w-auto',
            )}
          >
            {burst.kind === 'smoke' ? (
              <div className="absolute inset-0 bg-gradient-to-t from-white/35 to-transparent [animation:tf-club-smoke_1.6s_ease-out]" />
            ) : null}
            {burst.kind === 'flash' ? <div className="tf-phone-flash absolute inset-0" /> : null}
            {burst.kind === 'clap' ? (
              <div className="absolute inset-0 animate-pulse bg-white/20" />
            ) : null}
            {burst.kind === 'chant' ? (
              <div className="absolute inset-x-4 bottom-6 h-8 rounded-full bg-white/25 blur-sm animate-ping" />
            ) : null}
            {burst.kind === 'but' ? (
              <div className="tf-live-goal-burst absolute inset-0 bg-amber-400/30" />
            ) : null}
          </div>
        ) : null}

        <div className="absolute inset-x-0 bottom-1 flex justify-between px-2 text-[10px] font-black text-white/90">
          <span>{homeLabel ? `Tribune ${homeName} · ${homeLabel}` : homeName}</span>
          <span>{awayLabel ? `Tribune ${awayName} · ${awayLabel}` : awayName}</span>
        </div>
      </div>

      {tifoMsg && tifoOn ? (
        <p className="rounded-lg bg-white/10 px-2.5 py-1.5 text-center text-[11px] font-bold text-white">{tifoMsg}</p>
      ) : null}

      {live && camp && camp !== 'neutral' ? (
        <div>
          <p className="mb-1 text-center text-[10px] font-black uppercase tracking-wide text-tf-app-muted">
            Qui met le plus d’ambiance ?
          </p>
          <div className="flex h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full" style={{ width: `${amp.home}%`, background: hp }} />
            <div className="h-full" style={{ width: `${amp.away}%`, background: ap }} />
          </div>
          <p className="mt-1 text-center text-[10px] font-bold text-tf-app-fg">
            {homeName} {amp.home} % – {amp.away} % {awayName}
          </p>
        </div>
      ) : null}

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

      {live && camp ? (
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
              className="flex min-h-[3.1rem] flex-col items-center justify-center rounded-xl border border-white/15 bg-white/5 text-[10px] font-black text-white disabled:opacity-45"
            >
              <span className="text-lg leading-none">{emoji}</span>
              {label}
            </button>
          ))}
        </div>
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
