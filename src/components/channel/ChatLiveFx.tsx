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

  return (
    <div className="mb-1 flex h-7 shrink-0 items-center gap-1">
      {(
        [
          ['home', homeShort, hp, homeN],
          ['away', awayShort, ap, awayN],
          ['neutral', 'N', '#475569', neuN],
        ] as const
      ).map(([id, label, color, n]) => (
        <button
          key={id}
          type="button"
          onClick={() => onPickCamp(id)}
          className={cn(
            'inline-flex h-6 max-w-[34%] shrink-0 items-center truncate rounded-full px-2 text-[9px] font-black leading-none',
            camp === id ? 'text-white' : 'bg-white/10 text-white/70',
          )}
          style={camp === id ? { backgroundColor: color } : undefined}
        >
          {label}
          {n ? ` ${n}` : ''}
        </button>
      ))}
      <div
        className="ml-auto flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10"
        title={
          showPct
            ? camp === 'away'
              ? `${awayShort} ${awayPct}% · ${homePct}% ${homeShort}`
              : `${homeShort} ${homePct}% · ${awayPct}% ${awayShort}`
            : 'Ambiance : pas encore assez de monde'
        }
        aria-label="Ambiance"
      >
        {showPct ? (
          camp === 'away' ? (
            <>
              <div className="h-full" style={{ width: `${awayPct}%`, background: ap }} />
              <div className="h-full" style={{ width: `${homePct}%`, background: hp }} />
            </>
          ) : (
            <>
              <div className="h-full" style={{ width: `${homePct}%`, background: hp }} />
              <div className="h-full" style={{ width: `${awayPct}%`, background: ap }} />
            </>
          )
        ) : null}
      </div>
      {pinnedTifo ? (
        <span className="hidden shrink-0 truncate text-[9px] font-black text-white/80 sm:inline">
          🎉 {pinnedTifo.name}
        </span>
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
  const neutralColors = { primary: '#64748b', secondary: '#94a3b8' } as const

  // Ne pas retomber sur domicile quand le FX est en tribune neutre.
  const fxCamp: TribuneCamp =
    burst?.camp === 'away' || burst?.camp === 'home' || burst?.camp === 'neutral'
      ? burst.camp
      : kickoffTifo?.camp === 'away' || goalSide === 'away'
        ? 'away'
        : 'home'
  const colors =
    fxCamp === 'away' ? away : fxCamp === 'neutral' ? neutralColors : home
  const chantLabels =
    fxCamp === 'neutral'
      ? (['Olé', 'Allez', 'Bravo'] as const)
      : (['Olé', clubShort(fxCamp === 'away' ? match.away : match.home), 'Allez'] as const)
  const tifoColors =
    kickoffTifo?.camp === 'away' ? away : kickoffTifo?.camp === 'home' ? home : colors
  const goalColors = goalSide === 'away' ? away : goalSide === 'home' ? home : colors

  return (
    <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden">
      {kickoffTifo ? (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background: `repeating-linear-gradient(90deg, ${tifoColors.primary} 0 18px, #fff 18px 24px, ${tifoColors.secondary} 24px 42px)`,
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
          style={{ background: `radial-gradient(circle at 50% 40%, ${goalColors.primary}cc, transparent 62%)` }}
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
            ? chantLabels.map((txt, i) => (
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
