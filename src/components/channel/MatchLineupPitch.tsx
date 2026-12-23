import type { LineupPlayerMatchOverlay } from '../../api/sportMonks/extractPlayerMatchOverlaysFromSmFixture'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { cn } from '../../utils/cn'
import type { LineupPitchLayout } from '../../utils/lineupPitchPositions'
import { formatLineupRating, lineupRatingBackground } from '../../utils/lineupPlayerRatingColor'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'

/** Nom de famille seul. */
function pitchSurname(fullName: string, shortName?: string): string {
  const source = (shortName?.trim() || fullName).replace(/\s+/g, ' ').trim()
  if (!source) return 'Joueur'
  const parts = source.split(' ').filter(Boolean)
  return parts[parts.length - 1] || source
}

function CardBadge({ kind, size }: { kind: 'yellow' | 'red'; size: number }) {
  return (
    <span
      className={cn(
        'block shrink-0 rounded-[2px] border border-black/35 shadow-sm ring-1 ring-white/80',
        kind === 'yellow' ? 'bg-yellow-400' : 'bg-red-600',
      )}
      style={{ width: size * 0.45, height: size * 0.7 }}
      aria-hidden
    />
  )
}

function GoalBadge({ count, ownGoal, size }: { count: number; ownGoal?: boolean; size: number }) {
  if (count <= 0) return null
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-full bg-white/95 shadow-sm ring-1 ring-black/10"
      style={{ width: size, height: size, fontSize: Math.max(7, size * 0.55) }}
      title={ownGoal ? `CSC ×${count}` : `But${count > 1 ? 's' : ''} ×${count}`}
    >
      <span className={cn('leading-none', ownGoal ? 'text-red-600' : 'text-neutral-900')} aria-hidden>
        ⚽
      </span>
      {count > 1 ? (
        <span className="absolute -bottom-0.5 -right-1 flex h-2.5 min-w-2.5 items-center justify-center rounded-full bg-neutral-900 px-px text-[6px] font-black text-white">
          {count}
        </span>
      ) : null}
    </span>
  )
}

function SubBadge({ minute, size }: { minute: number; size: number }) {
  return (
    <span
      className="flex shrink-0 flex-col overflow-hidden rounded-[2px] border border-white/30 bg-neutral-900/90 shadow-sm"
      style={{ width: size, height: size }}
      title={`Sorti ${minute}′`}
    >
      <span className="flex flex-1 items-center justify-center bg-emerald-600 text-[5px] leading-none text-white">↑</span>
      <span className="flex flex-1 items-center justify-center bg-red-600 text-[5px] leading-none text-white">↓</span>
    </span>
  )
}

type PitchScale = {
  /** Largeur terrain (px). */
  pitchW: number
  /** Diamètre carte / photo (px). */
  card: number
  /** Terrain étroit : pas de photo. */
  dense: boolean
}

/** Exposé pour tests : taille carte = f(largeur terrain, ligne la plus dense). */
export function computePitchScale(pitchW: number, densestRow: number): PitchScale {
  const w = Math.max(0, pitchW)
  const dense = w > 0 && w < 300
  // 13 % de la largeur du terrain, borné (le floor 28 saute en dense si la ligne est trop serrée).
  let card = Math.min(72, Math.max(dense ? 22 : 28, w * 0.13))
  // Garantir un écart mini entre joueurs d'une même ligne (ne jamais superposer).
  const densest = Math.max(1, densestRow)
  const gapMin = dense ? 4 : 8
  const usable = w * 0.9
  if (densest > 1 && usable > 0) {
    // Note / numéro / icônes dépassent le rond : on réserve cette largeur hors collision.
    const overhang = dense ? 10 : 12
    const maxFromRow = (usable - (densest - 1) * gapMin) / densest - overhang
    card = Math.min(card, Math.max(dense ? 14 : 26, maxFromRow))
  }
  if (dense) card = Math.min(card, 32)
  return { pitchW: w, card: Math.round(card * 10) / 10, dense }
}

function LineupPlayerToken({
  name,
  fullName,
  number,
  photoUrl,
  playerId,
  leftPct,
  overlay,
  light,
  scale,
  onSelect,
}: {
  name: string
  fullName: string
  number?: string
  photoUrl?: string
  playerId?: number
  leftPct: number
  overlay?: LineupPlayerMatchOverlay
  light?: boolean
  scale: PitchScale
  onSelect?: (player: { playerId: number; name: string; photoUrl?: string; number?: string }) => void
}) {
  const [photoFailed, setPhotoFailed] = useState(false)
  const subbedOffMinute = overlay?.subbedOffMinute
  const subbedOff = subbedOffMinute != null
  const goals = overlay?.goals ?? 0
  const ownGoals = overlay?.ownGoals ?? 0
  const yellowCards = overlay?.yellowCards ?? 0
  const redCards = overlay?.redCards ?? 0
  const rating = overlay?.rating
  const showPhoto = Boolean(photoUrl && !photoFailed) && scale.card >= 24
  const surname = pitchSurname(fullName, name)
  const clickable = Boolean(playerId && onSelect)
  const hasBottomRightIcons = goals > 0 || ownGoals > 0 || yellowCards > 0 || redCards > 0 || subbedOff

  const card = scale.card
  const badge = Math.max(10, Math.round(card * 0.32))
  const icon = Math.max(9, Math.round(card * 0.28))
  const nameFs = Math.max(7, Math.min(12, Math.round(card * 0.22)))
  const numFs = Math.max(7, Math.round(badge * 0.55))

  const tokenStyle: CSSProperties = {
    left: `${leftPct}%`,
    width: Math.max(card, scale.dense ? 54 : 68),
  }

  const circle = (
    <div className="relative shrink-0" style={{ width: card, height: card }}>
      <div
        className={cn(
          'flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 shadow-md',
          light ? 'border-white bg-sky-100' : 'border-white/90 bg-[#0a1f35]',
        )}
      >
        {showPhoto ? (
          <img
            src={photoUrl}
            alt=""
            className="h-full w-full object-cover object-top"
            loading="lazy"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          <span
            className={cn(
              'font-black tabular-nums leading-none',
              light ? 'text-sky-900' : 'text-white',
            )}
            style={{ fontSize: scale.dense ? Math.max(9, card * 0.38) : nameFs }}
          >
            {number ?? '·'}
          </span>
        )}
      </div>

      {rating != null ? (
        <span
          className="absolute z-30 flex items-center justify-center rounded font-black leading-none text-white shadow-md ring-1 ring-black/15"
          style={{
            top: scale.dense ? -1 : -2,
            right: scale.dense ? 0 : -2,
            minWidth: badge,
            height: badge * 0.9,
            paddingInline: 2,
            fontSize: Math.max(6, badge * 0.48),
            backgroundColor: lineupRatingBackground(rating),
          }}
        >
          {formatLineupRating(rating)}
        </span>
      ) : null}

      {/* Numéro sur la photo. Sans photo, le numéro reste dans le rond. */}
      {showPhoto && number ? (
        <span
          className={cn(
            'absolute z-30 flex items-center justify-center rounded-full border font-black leading-none text-white shadow-md',
            light ? 'border-white/90 bg-black/70' : 'border-white/80 bg-black/75',
          )}
          style={{
            bottom: -2,
            left: -2,
            minWidth: badge,
            height: badge,
            paddingInline: 2,
            fontSize: numFs,
          }}
          aria-hidden
        >
          {number}
        </span>
      ) : null}

      {hasBottomRightIcons ? (
        <div
          className="absolute z-30 flex max-w-[85%] flex-wrap items-center justify-end gap-px"
          style={{ bottom: -2, right: -2 }}
        >
          {goals > 0 ? <GoalBadge count={goals} size={icon} /> : null}
          {ownGoals > 0 ? <GoalBadge count={ownGoals} ownGoal size={icon} /> : null}
          {yellowCards > 0 ? <CardBadge kind="yellow" size={icon} /> : null}
          {redCards > 0 ? <CardBadge kind="red" size={icon} /> : null}
          {subbedOff ? <SubBadge minute={subbedOffMinute!} size={icon} /> : null}
        </div>
      ) : null}
    </div>
  )

  const inner = (
    <div className={cn('flex w-full flex-col items-center overflow-hidden', subbedOff && 'opacity-55')}>
      {circle}
      <p
        className={cn(
          'mt-0.5 line-clamp-2 w-full max-w-full rounded-md px-0.5 py-px text-center font-black leading-[1.05] [overflow-wrap:anywhere] [hyphens:auto]',
          light ? 'bg-white/90 text-[#023458]' : 'bg-[#06182c]/90 text-white',
        )}
        style={{
          /* Noms longs (Muharemović, Gudmundsson…) : police réduite au lieu d’être coupés. */
          fontSize: Math.max(
            7,
            Math.min(nameFs, scale.dense ? 9 : 11) * (surname.length > 9 ? 9 / Math.min(14, surname.length) : 1),
          ),
        }}
        title={fullName}
        lang="fr"
      >
        {number && !showPhoto ? <span className="mr-0.5 tabular-nums opacity-80">{number}</span> : null}
        {surname}
      </p>
    </div>
  )

  const tokenClass =
    'tf-lineup-player-token absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2'

  if (clickable) {
    return (
      <button
        type="button"
        className={cn(tokenClass, TF_FOCUS_VISIBLE, 'appearance-none border-0 bg-transparent p-0')}
        style={tokenStyle}
        title={number ? `#${number} ${fullName}` : fullName}
        aria-label={`Fiche de ${fullName}`}
        onClick={() => onSelect?.({ playerId: playerId!, name: fullName, photoUrl, number })}
      >
        {inner}
      </button>
    )
  }

  return (
    <div className={tokenClass} style={tokenStyle} title={number ? `#${number} ${fullName}` : fullName}>
      {inner}
    </div>
  )
}

export function MatchLineupPitch({
  layout,
  homeToneColor,
  awayToneColor,
  isUpcoming,
  light,
  compact,
  className,
  onSelectPlayer,
}: {
  layout: LineupPitchLayout
  homeToneColor: string
  awayToneColor: string
  isUpcoming?: boolean
  light?: boolean
  /** Hint sidebar : hauteur terrain un peu plus basse ; la taille carte vient toujours du terrain. */
  compact?: boolean
  className?: string
  onSelectPlayer?: (player: { playerId: number; name: string; photoUrl?: string; number?: string }) => void
}) {
  const { rows } = layout
  const pitchRef = useRef<HTMLDivElement>(null)
  const [pitchW, setPitchW] = useState(0)

  const densestRow = useMemo(
    () => rows.reduce((max, r) => Math.max(max, r.players.length), 1),
    [rows],
  )

  useEffect(() => {
    const el = pitchRef.current
    if (!el) return
    const measure = () => setPitchW(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const scale = useMemo(() => computePitchScale(pitchW || (compact ? 220 : 420), densestRow), [
    pitchW,
    densestRow,
    compact,
  ])

  const pitchLine = light ? 'border-white/38' : 'border-white/20'
  const pitchMark = light ? 'bg-white/28' : 'bg-white/15'
  const standFade = light ? 'from-black/18' : 'from-black/30'

  return (
    <div className={cn('w-full min-w-0 space-y-2', className)}>
      <div
        ref={pitchRef}
        className={cn(
          'tf-lineup-pitch relative w-full min-w-0 overflow-hidden rounded-lg border border-emerald-300/35',
          compact
            ? 'aspect-[3/4] min-h-[260px] w-full max-w-full'
            : isUpcoming
              ? 'aspect-[3/4] min-h-[min(70vw,400px)] w-full md:aspect-auto md:h-[min(44vh,400px)] md:min-h-0'
              : 'aspect-[3/4] min-h-[min(76vw,440px)] w-full md:aspect-auto md:h-[min(50vh,440px)] md:min-h-0',
        )}
        data-tf-lineup-dense={scale.dense ? 'true' : undefined}
        style={{
          background: `
            repeating-linear-gradient(
              90deg,
              #0f6b45 0px,
              #0f6b45 28px,
              #128554 28px,
              #128554 56px
            ),
            linear-gradient(180deg, color-mix(in srgb, ${homeToneColor} 22%, #0d5a3a) 0%, #0f6b45 48%, color-mix(in srgb, ${awayToneColor} 20%, #0d5a3a) 100%)
          `,
          backgroundBlendMode: 'soft-light, normal',
          boxShadow: 'inset 0 18px 40px rgba(0,0,0,0.22), inset 0 -14px 28px rgba(0,0,0,0.18)',
          // Expose scale for éventuels styles CSS.
          ['--tf-lineup-card' as string]: `${scale.card}px`,
        }}
      >
        <div
          className={cn('pointer-events-none absolute inset-x-0 top-0 h-[12%] bg-gradient-to-b to-transparent', standFade)}
          aria-hidden
        />
        <div
          className={cn('pointer-events-none absolute inset-x-0 bottom-0 h-[12%] bg-gradient-to-t to-transparent', standFade)}
          aria-hidden
        />
        <div className={cn('absolute left-1/2 top-0 h-full w-px -translate-x-1/2', pitchMark)} />
        <div
          className={cn(
            'absolute left-1/2 top-1/2 h-[24%] w-[40%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2',
            pitchLine,
          )}
        />
        <div className={cn('absolute left-[8%] right-[8%] top-[6%] h-[38%] rounded-md border-2', pitchLine)} />
        <div className={cn('absolute bottom-[6%] left-[8%] right-[8%] h-[38%] rounded-md border-2', pitchLine)} />
        <div className={cn('absolute left-[8%] right-[8%] top-[6%] h-[16%] rounded-sm border-x-2 border-t-2', pitchLine)} />
        <div className={cn('absolute bottom-[6%] left-[8%] right-[8%] h-[16%] rounded-sm border-x-2 border-b-2', pitchLine)} />

        {rows.map((row, rowIdx) => (
          <div
            key={`lineup-row-${row.row}`}
            className="tf-lineup-pitch-row absolute inset-x-[4%] sm:inset-x-[5%]"
            style={{
              top: `${row.topPct}%`,
              transform: 'translateY(-50%)',
              zIndex: rowIdx + 1,
              height: Math.max(scale.card + 28, scale.dense ? 50 : 58),
            }}
          >
            {row.players.map((p) => (
              <LineupPlayerToken
                key={`${row.row}-${p.col}-${p.number ?? ''}-${p.fullName}`}
                name={p.name}
                fullName={p.fullName}
                number={p.number}
                photoUrl={p.photoUrl}
                playerId={p.playerId}
                leftPct={p.leftPct}
                overlay={p.overlay}
                light={light}
                scale={scale}
                onSelect={onSelectPlayer}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
