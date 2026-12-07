import { officialTeamColors } from '../../utils/clubIdentity'
import { formatSocialCount } from '../../utils/socialCountDisplay'
import { hubTeamLabel } from '../../utils/teamCardLabel'
import { cn } from '../../utils/cn'
import { tifoTierThreshold, type TribuneCamp } from '../../utils/liveTribuneCamp'
import type { TribuneAmbianceState } from '../../utils/tribuneAmbiance'
import type { Match } from '../../types/match'
import type { TribuneFxBurst } from '../../hooks/useLiveTribunePresence'

function clubShort(team: Match['home']): string {
  const short = (team.shortName || '').trim()
  if (short && short.length <= 8) return short
  return hubTeamLabel(team)
}

export function ChatAmbianceStrip({
  match,
  camp,
  onPickCamp,
  counts,
  ambiance,
  pinnedTifo,
}: {
  match: Match
  camp: TribuneCamp | null
  onPickCamp: (camp: TribuneCamp) => void
  counts: { home: number; away: number; neutral: number }
  ambiance: TribuneAmbianceState
  pinnedTifo: { name: string; palier: number } | null
}) {
  const homeShort = clubShort(match.home)
  const awayShort = clubShort(match.away)
  const hp = officialTeamColors(match.home).primary
  const ap = officialTeamColors(match.away).primary
  const homePct = ambiance.displayHomePct
  const awayPct = ambiance.displayAwayPct
  const showPct = homePct != null && awayPct != null && !ambiance.crowdTooSmall
  const homeN = formatSocialCount(counts.home)
  const awayN = formatSocialCount(counts.away)
  const neuN = formatSocialCount(counts.neutral)
  const matchShow = ambiance.matchHomePct != null && ambiance.matchAwayPct != null

  return (
    <div className="mb-1.5 shrink-0 space-y-1">
      <div className="flex items-center gap-1">
        {(
          [
            ['home', homeShort, hp],
            ['away', awayShort, ap],
            ['neutral', 'Neutre', '#475569'],
          ] as const
        ).map(([id, label, color]) => (
          <button
            key={id}
            type="button"
            onClick={() => onPickCamp(id)}
            className={cn(
              'min-h-7 flex-1 truncate rounded-md px-1.5 text-[10px] font-black transition',
              camp === id ? 'text-white ring-1 ring-white/70' : 'bg-white/5 text-white/65',
            )}
            style={camp === id ? { backgroundColor: color } : undefined}
          >
            {label}
            {id === 'home' && homeN ? ` · ${homeN}` : id === 'away' && awayN ? ` · ${awayN}` : id === 'neutral' && neuN ? ` · ${neuN}` : ''}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[9px] font-black uppercase tracking-wide text-sky-100/70">
          Ambiance en direct
        </span>
        {showPct ? (
          <>
            <div className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
              {camp === 'away' ? (
                <>
                  <div className="h-full" style={{ width: `${awayPct}%`, background: ap }} />
                  <div className="h-full" style={{ width: `${homePct}%`, background: hp }} />
                </>
              ) : (
                <>
                  <div className="h-full" style={{ width: `${homePct}%`, background: hp }} />
                  <div className="h-full" style={{ width: `${awayPct}%`, background: ap }} />
                </>
              )}
            </div>
            <span className="shrink-0 text-[10px] font-bold text-white/80">
              {camp === 'away'
                ? `${awayShort} ${awayPct} % · ${homePct} % ${homeShort}`
                : `${homeShort} ${homePct} % · ${awayPct} % ${awayShort}`}
            </span>
          </>
        ) : (
          <p className="min-w-0 flex-1 truncate text-[10px] font-semibold text-white/55">
            Ambiance : pas encore assez de monde
          </p>
        )}
      </div>
      {matchShow ? (
        <p className="truncate text-[9px] font-semibold text-white/45">
          Ambiance du match{' '}
          {camp === 'away'
            ? `${awayShort} ${ambiance.matchAwayPct} % · ${ambiance.matchHomePct} % ${homeShort}`
            : `${homeShort} ${ambiance.matchHomePct} % · ${ambiance.matchAwayPct} % ${awayShort}`}
        </p>
      ) : null}
      {pinnedTifo ? (
        <p className="truncate rounded-md bg-black/35 px-2 py-0.5 text-center text-[10px] font-black text-white">
          🎉 Tifo {pinnedTifo.name} · palier {pinnedTifo.palier}
        </p>
      ) : null}
    </div>
  )
}

export function ChatFxBurstLayer({
  match,
  burst,
  kickoffTifo,
  goalSide,
}: {
  match: Match
  burst: TribuneFxBurst | null
  kickoffTifo: { name: string; palier: number; camp: 'home' | 'away' } | null
  goalSide: 'home' | 'away' | null
}) {
  const home = officialTeamColors(match.home)
  const away = officialTeamColors(match.away)
  const side = burst?.camp === 'away' || kickoffTifo?.camp === 'away' || goalSide === 'away' ? 'away' : 'home'
  const colors = side === 'away' ? away : home
  const short = clubShort(side === 'away' ? match.away : match.home)

  return (
    <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden rounded-lg">
      {kickoffTifo ? (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background: `repeating-linear-gradient(90deg, ${colors.primary} 0 18px, #fff 18px 24px, ${colors.secondary} 24px 42px)`,
          }}
        >
          <div className="rounded-2xl bg-black/45 px-5 py-4 text-center shadow-2xl">
            <p
              className="text-3xl font-black uppercase tracking-[0.2em] text-white sm:text-4xl"
              style={{ fontSize: `${1.1 + kickoffTifo.palier / 400}rem` }}
            >
              {kickoffTifo.name}
            </p>
            <p className="mt-1 text-[11px] font-black text-white/80">
              Tifo déployé · palier {kickoffTifo.palier} supporters
            </p>
          </div>
        </div>
      ) : null}

      {goalSide ? (
        <div
          className="tf-live-goal-burst absolute inset-0"
          style={{ background: `radial-gradient(circle at 50% 40%, ${colors.primary}cc, transparent 62%)` }}
        />
      ) : null}

      {burst && !kickoffTifo ? (
        <div className="absolute inset-0">
          {burst.kind === 'smoke' ? (
            <>
              <div
                className="absolute inset-x-0 bottom-0 h-3/4 blur-md"
                style={{ background: colors.primary, animation: 'tf-tribune-smoke 1.6s ease-out forwards', opacity: 0.55 }}
              />
              <div
                className="absolute inset-x-8 bottom-8 h-1/2 rounded-full blur-lg"
                style={{ background: colors.secondary, animation: 'tf-tribune-smoke 1.8s ease-out 0.08s forwards' }}
              />
            </>
          ) : null}
          {burst.kind === 'flash'
            ? Array.from({ length: 10 }, (_, i) => (
                <span
                  key={i}
                  className="absolute size-2 rounded-full bg-white"
                  style={{
                    left: `${8 + (i * 13) % 84}%`,
                    top: `${12 + (i * 19) % 70}%`,
                    animation: `tf-phone-flash ${0.85 + (i % 3) * 0.12}s ease-out`,
                  }}
                />
              ))
            : null}
          {burst.kind === 'clap' ? (
            <div className="absolute inset-x-0 bottom-0 h-full origin-bottom bg-white/20 [animation:tf-tribune-wave_0.95s_ease-in-out]" />
          ) : null}
          {burst.kind === 'chant'
            ? ['Olé', short, 'Allez'].map((txt, i) => (
                <span
                  key={txt}
                  className="absolute rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-black text-white"
                  style={{
                    left: `${16 + i * 24}%`,
                    bottom: `${18 + i * 12}%`,
                    animation: `tf-tribune-chant 1.6s ease-out ${i * 0.1}s forwards`,
                  }}
                >
                  {txt}
                </span>
              ))
            : null}
          {burst.kind === 'but' ? (
            <div
              className="tf-live-goal-burst absolute inset-0"
              style={{ background: `radial-gradient(circle, ${colors.primary}99, transparent 60%)` }}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function pinnedTifoForCamp(
  camp: TribuneCamp | null,
  match: Match,
  counts: { home: number; away: number },
): { name: string; palier: number; camp: 'home' | 'away' } | null {
  if (camp !== 'home' && camp !== 'away') return null
  const n = counts[camp]
  const palier = tifoTierThreshold(n)
  if (palier <= 0) return null
  return { name: clubShort(camp === 'home' ? match.home : match.away), palier, camp }
}
