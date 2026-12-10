import type { LineupPlayerMatchOverlay } from '../../api/sportMonks/extractPlayerMatchOverlaysFromSmFixture'
import { lineupFlashscoreShortName } from '../../api/sportMonks/extractSubstitutesFromSmFixture'
import { useState } from 'react'
import { cn } from '../../utils/cn'
import type { LineupPitchLayout } from '../../utils/lineupPitchPositions'
import { formatLineupRating, lineupRatingBackground } from '../../utils/lineupPlayerRatingColor'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'

function playerInitials(name: string): string {
  const parts = name.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

function CardBadge({ kind }: { kind: 'yellow' | 'red' }) {
  return (
    <span
      className={cn(
        'block h-3 w-2 rounded-[2px] border border-black/30 shadow-md ring-1 ring-white/70',
        kind === 'yellow' ? 'bg-yellow-400' : 'bg-red-600',
      )}
      aria-hidden
    />
  )
}

function GoalBadge({ count, ownGoal }: { count: number; ownGoal?: boolean }) {
  if (count <= 0) return null
  return (
    <span
      className="relative inline-flex h-3.5 w-3.5 items-center justify-center"
      title={ownGoal ? `CSC ×${count}` : `But${count > 1 ? 's' : ''} ×${count}`}
    >
      <span className={cn('text-[10px] leading-none', ownGoal ? 'text-red-600' : 'text-neutral-800')} aria-hidden>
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

function LineupPlayerToken({
  name,
  fullName,
  number,
  photoUrl,
  playerId,
  leftPct,
  overlay,
  light,
  compact,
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
  compact?: boolean
  onSelect?: (player: { playerId: number; name: string; photoUrl?: string; number?: string }) => void
}) {
  const [photoFailed, setPhotoFailed] = useState(false)
  const bubbleSize = compact
    ? 'h-[clamp(2.25rem,13%,3.25rem)] w-[clamp(2.25rem,13%,3.25rem)]'
    : 'h-[clamp(2.5rem,13%,3.75rem)] w-[clamp(2.5rem,13%,3.75rem)]'
  const textSize = compact ? 'text-[10px] sm:text-[11px]' : 'text-[11px] sm:text-xs'
  const subbedOff = overlay?.subbedOffMinute != null
  const goals = overlay?.goals ?? 0
  const ownGoals = overlay?.ownGoals ?? 0
  const yellowCards = overlay?.yellowCards ?? 0
  const redCards = overlay?.redCards ?? 0
  const rating = overlay?.rating
  const showPhoto = photoUrl && !photoFailed
  const displayName =
    name.trim() && name.trim() !== fullName.trim()
      ? name.trim()
      : lineupFlashscoreShortName(fullName)

  const clickable = Boolean(playerId && onSelect)
  const tokenClass =
    'absolute top-1/2 z-10 w-[13%] min-w-[3.25rem] max-w-[4.5rem] -translate-x-1/2 -translate-y-1/2 tf-lineup-player-token'
  const tokenStyle = { left: `${leftPct}%` }
  const inner = (
      <div className={cn('relative mx-auto w-fit', subbedOff && 'opacity-55')}>
        <div className="relative mx-auto w-fit">
          {rating != null ? (
            <span
              className="absolute -right-0.5 -top-0.5 z-30 flex h-4 min-w-4 items-center justify-center rounded px-0.5 text-[7px] font-black leading-none text-white shadow-md ring-1 ring-black/10"
              style={{ backgroundColor: lineupRatingBackground(rating) }}
            >
              {formatLineupRating(rating)}
            </span>
          ) : null}

          {(goals > 0 || ownGoals > 0) && (
            <div className="absolute -left-1 -top-1 z-20 flex flex-col gap-0.5">
              {goals > 0 ? <GoalBadge count={goals} /> : null}
              {ownGoals > 0 ? <GoalBadge count={ownGoals} ownGoal /> : null}
            </div>
          )}

          {(yellowCards > 0 || redCards > 0) && (
            <div className="absolute -right-1 -bottom-0.5 z-20 flex gap-0.5">
              {yellowCards > 0 ? <CardBadge kind="yellow" /> : null}
              {redCards > 0 ? <CardBadge kind="red" /> : null}
            </div>
          )}

          <div
            className={cn(
              'overflow-hidden rounded-full border-2 bg-white shadow-md',
              bubbleSize,
              light ? 'border-white' : 'border-white/90',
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
              <div
                className={cn(
                  'flex h-full w-full items-center justify-center font-black',
                  textSize,
                  light ? 'bg-sky-100 text-sky-900/70' : 'bg-[#0a1f35] text-sky-100/85',
                )}
              >
                {playerInitials(fullName)}
              </div>
            )}
            {number ? (
              <span
                className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                aria-hidden
              >
                <span
                  className={cn(
                    'flex h-[42%] min-h-[1.1rem] min-w-[1.1rem] max-h-[1.35rem] max-w-[1.35rem] items-center justify-center rounded-full border text-[8px] font-black leading-none text-white shadow-md',
                    light
                      ? 'border-white/90 bg-black/50'
                      : 'border-white/80 bg-black/55',
                  )}
                >
                  {number}
                </span>
              </span>
            ) : null}
          </div>

          {subbedOff ? (
            <span
              className="absolute -bottom-0.5 -left-1 z-10 flex h-3.5 w-3.5 flex-col overflow-hidden rounded-[2px] border border-white/25 bg-neutral-900/90 shadow"
              title={`Sorti ${overlay!.subbedOffMinute!}′`}
            >
              <span className="flex flex-1 items-center justify-center bg-emerald-600 text-[5px] leading-none text-white">
                ↑
              </span>
              <span className="flex flex-1 items-center justify-center bg-red-600 text-[5px] leading-none text-white">
                ↓
              </span>
            </span>
          ) : null}
        </div>

        <p
          className={cn(
            'mt-0.5 max-w-full truncate text-center font-black leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]',
            textSize,
            'min-[768px]:text-[12px]',
            light ? 'text-[#023458]' : 'text-white',
          )}
        >
          {displayName}
        </p>
      </div>
  )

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
  compact?: boolean
  className?: string
  onSelectPlayer?: (player: { playerId: number; name: string; photoUrl?: string; number?: string }) => void
}) {
  const { rows } = layout
  const pitchLine = light ? 'border-white/38' : 'border-white/20'
  const pitchMark = light ? 'bg-white/28' : 'bg-white/15'
  const standFade = light ? 'from-black/18' : 'from-black/30'

  return (
    <div className={cn('w-full min-w-0 space-y-2', className)}>
      <div
        className={cn(
          'tf-lineup-pitch relative w-full min-w-0 overflow-hidden rounded-lg border border-emerald-300/35',
          compact
            ? 'aspect-[4/5] min-h-[240px] w-full max-w-full'
            : isUpcoming
              ? 'h-[min(52vw,340px)] w-full md:h-[min(42vh,380px)]'
              : 'h-[min(58vw,380px)] w-full md:h-[min(48vh,420px)]',
        )}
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
        }}
      >
        <div
          className={cn('pointer-events-none absolute inset-x-0 top-0 h-[16%] bg-gradient-to-b to-transparent', standFade)}
          aria-hidden
        />
        <div
          className={cn('pointer-events-none absolute inset-x-0 bottom-0 h-[16%] bg-gradient-to-t to-transparent', standFade)}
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

        {rows.map((row) => (
          <div
            key={`lineup-row-${row.row}`}
            className="tf-lineup-pitch-row absolute inset-x-[1.5%] h-[13%] min-h-[3.25rem] sm:inset-x-[2.5%]"
            style={{
              top: `${row.topPct}%`,
              transform: 'translateY(-50%)',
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
                compact={compact}
                onSelect={onSelectPlayer}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
