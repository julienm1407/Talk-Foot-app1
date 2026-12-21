import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { SeasonTopscorerRow } from '../../api/sportMonks/extractSeasonTopscorersFromSm'
import { ClubCrest } from '../brand/ClubCrest'
import { teams } from '../../data/teams'
import { rankingsTeamShort } from '../../utils/rankingsTeamLabel'
import { playerPathForId } from '../../utils/playerRoute'
import { cn } from '../../utils/cn'
import { useAppearance } from '../../contexts/AppearanceContext'

function crestColors(teamId: string): { primary: string; secondary: string } {
  for (const list of Object.values(teams)) {
    const hit = list.find((t) => t.id === teamId)
    if (hit) return hit.colors
  }
  return { primary: '#0f172a', secondary: '#94a3b8' }
}

function PlayerFace({
  url,
  size,
  teamId,
}: {
  url?: string
  size: number
  teamId?: string
  name?: string
}) {
  const [broken, setBroken] = useState(false)
  const colors = crestColors(teamId ?? '')
  if (!url || broken) {
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full"
        style={{
          width: size,
          height: size,
          background: `linear-gradient(145deg, ${colors.primary}, ${colors.secondary})`,
        }}
        aria-hidden
      >
        <svg viewBox="0 0 24 24" className="h-[58%] w-[58%] text-white/90" fill="currentColor">
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5.5 19.2c.6-3.4 3.2-5.2 6.5-5.2s5.9 1.8 6.5 5.2" />
        </svg>
      </span>
    )
  }
  return (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full object-cover object-top"
      style={{ width: size, height: size }}
      onError={() => setBroken(true)}
    />
  )
}

function ScorerLine({
  row,
  leagueId,
  size,
  medal,
  mode,
}: {
  row: SeasonTopscorerRow
  leagueId: string
  size: number
  medal?: string
  mode: 'goals' | 'assists'
}) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const clubLabel = rankingsTeamShort(leagueId, {
    rank: 0,
    teamId: row.teamId ?? row.team,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
    attackIndex: 0,
    defenseIndex: 0,
    momentumIndex: 0,
    displayName: row.team,
  })
  const goals = row.goals > 0 ? row.goals : null
  const assists = row.assists != null && row.assists > 0 ? row.assists : null
  const main = mode === 'assists' ? assists : goals
  return (
    <Link
      to={playerPathForId(row.playerId)}
      className="flex items-center gap-2.5 px-2.5 py-2"
    >
      <span className={cn('w-6 shrink-0 text-center text-[12px] font-black tabular-nums', L ? 'text-[#3d5670]' : 'text-sky-200/80')}>
        {medal ?? row.rank}
      </span>
      <PlayerFace url={row.photoUrl} size={size} teamId={row.teamId} name={row.name} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-[13px] font-black', L ? 'text-[#0a223a]' : 'text-white')}>{row.name}</p>
        <p className={cn('mt-0.5 flex min-w-0 items-center gap-1 text-[11px] font-semibold', L ? 'text-[#3d5670]' : 'text-sky-200/80')}>
          <ClubCrest
            id={row.teamId ?? row.team}
            shortName={clubLabel}
            colors={crestColors(row.teamId ?? '')}
            size={14}
            clickable={false}
          />
          <span className="truncate">{clubLabel}</span>
        </p>
      </div>
      {main != null ? (
        <div className="shrink-0 text-right">
          <p className={cn('text-[18px] font-black tabular-nums leading-none', L ? 'text-[#0a223a]' : 'text-white')}>{main}</p>
          {mode === 'assists' && goals != null ? (
            <p className={cn('mt-0.5 text-[10px] font-bold tabular-nums', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>{goals} buts</p>
          ) : mode === 'goals' && assists != null ? (
            <p className={cn('mt-0.5 text-[10px] font-bold tabular-nums', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>{assists} passes</p>
          ) : null}
        </div>
      ) : null}
    </Link>
  )
}

export function CompetitionTopscorersBoard({
  leagueId,
  rows,
}: {
  leagueId: string
  rows: SeasonTopscorerRow[]
}) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const [mode, setMode] = useState<'goals' | 'assists'>('goals')
  const [showAll, setShowAll] = useState(false)
  const sorted = useMemo(() => {
    const copy = [...rows]
    copy.sort((a, b) =>
      mode === 'goals'
        ? b.goals - a.goals || (b.assists ?? 0) - (a.assists ?? 0)
        : (b.assists ?? 0) - (a.assists ?? 0) || b.goals - a.goals,
    )
    return copy.map((r, i) => ({ ...r, rank: i + 1 }))
  }, [rows, mode])
  const podium = sorted.slice(0, 3)
  const restSource = sorted.slice(3)
  const rest = showAll ? restSource : restSource.slice(0, 17)
  const medals = ['🥇', '🥈', '🥉']

  if (!rows.length) {
    return (
      <p className="px-3 py-6 text-center text-sm font-semibold text-tf-app-muted">
        Buteurs indisponibles pour le moment.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className={cn('flex gap-1 rounded-xl border p-0.5', L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-white/[0.04]')}>
        <button
          type="button"
          onClick={() => setMode('goals')}
          className={cn(
            'flex-1 rounded-lg py-1.5 text-[11px] font-black',
            mode === 'goals' ? 'bg-tf-cta text-white' : L ? 'text-[#3d5670]' : 'text-sky-100/75',
          )}
        >
          Buts
        </button>
        <button
          type="button"
          onClick={() => setMode('assists')}
          className={cn(
            'flex-1 rounded-lg py-1.5 text-[11px] font-black',
            mode === 'assists' ? 'bg-tf-cta text-white' : L ? 'text-[#3d5670]' : 'text-sky-100/75',
          )}
        >
          Passes
        </button>
      </div>

      <div className="space-y-2">
        {podium.map((r, i) => (
          <div key={r.playerId} className={cn('rounded-2xl border', L ? 'border-tf-dark/10 bg-white' : 'border-white/14 bg-white/[0.05]')}>
            <ScorerLine row={r} leagueId={leagueId} size={56} medal={medals[i]} mode={mode} />
          </div>
        ))}
      </div>

      {rest.length ? (
        <div className={cn('overflow-hidden rounded-2xl border', L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-white/[0.03]')}>
          {rest.map((r) => (
            <ScorerLine key={r.playerId} row={r} leagueId={leagueId} size={40} mode={mode} />
          ))}
        </div>
      ) : null}

      {!showAll && restSource.length > 17 ? (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className={cn(
            'flex min-h-10 w-full items-center justify-center rounded-xl border text-[12px] font-black',
            L ? 'border-tf-dark/15 text-[#0a223a]' : 'border-white/15 text-sky-100',
          )}
        >
          Voir plus
        </button>
      ) : null}
    </div>
  )
}
