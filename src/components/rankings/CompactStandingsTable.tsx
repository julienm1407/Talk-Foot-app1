import type { LeagueStandingRow } from '../../data/leagueStandings'
import { ClubCrest } from '../brand/ClubCrest'
import { teams } from '../../data/teams'
import { rankingsTeamShort } from '../../utils/rankingsTeamLabel'
import { cn } from '../../utils/cn'
import { useAppearance } from '../../contexts/AppearanceContext'

function crestColors(teamId: string): { primary: string; secondary: string } {
  for (const list of Object.values(teams)) {
    const hit = list.find((t) => t.id === teamId)
    if (hit) return hit.colors
  }
  return { primary: '#0f172a', secondary: '#e2e8f0' }
}

function isUefaLeaguePhase(leagueId: string): boolean {
  return leagueId === 'ucl' || leagueId === 'uel' || leagueId === 'uecl'
}

/** Zones : championnats (LDC/Europa/…) ou phase de ligue UEFA 36 équipes. */
function zoneTone(leagueId: string, rank: number, total: number): string {
  if (isUefaLeaguePhase(leagueId)) {
    if (rank <= 8) return 'bg-sky-400'
    if (rank <= 24) return 'bg-violet-400'
    return 'bg-rose-500'
  }
  if (leagueId === 'ligue-1' || leagueId === 'epl' || leagueId === 'laliga' || leagueId === 'serie-a' || leagueId === 'bund') {
    if (rank <= 3) return 'bg-sky-400'
    if (rank === 4) return 'bg-sky-300'
    if (rank === 5) return 'bg-violet-400'
    if (rank === 6) return 'bg-amber-400'
    if (rank === total - 2) return 'bg-orange-400'
    if (rank >= total - 1) return 'bg-rose-500'
  }
  return 'bg-transparent'
}

export function CompactStandingsTable({
  leagueId,
  rows,
  highlightTeamIds = [],
  showZones = true,
}: {
  leagueId: string
  rows: LeagueStandingRow[]
  highlightTeamIds?: string[]
  showZones?: boolean
}) {
  const total = rows.length
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  return (
    <div className={cn('overflow-hidden rounded-2xl border', L ? 'border-tf-dark/10 bg-white text-[#0a223a]' : 'border-white/12 bg-white/[0.03]')}>
      <table className="w-full table-fixed border-collapse text-left text-[12px]">
        <thead>
          <tr className={cn('text-[10px] font-black uppercase tracking-wide', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>
            <th className="w-8 px-1.5 py-2">#</th>
            <th className="px-1 py-2">Équipe</th>
            <th className="w-8 px-1 py-2 text-right">MJ</th>
            <th className="w-10 px-1 py-2 text-right">Diff</th>
            <th className="w-8 px-1.5 py-2 text-right">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const hot = highlightTeamIds.includes(row.teamId)
            const diff = row.gf - row.ga
            return (
              <tr
                key={row.teamId}
                className={cn(hot ? (L ? 'bg-sky-50' : 'bg-sky-500/15') : L ? 'odd:bg-slate-50' : 'odd:bg-white/[0.03]')}
              >
                <td className="relative px-1.5 py-1.5 font-black tabular-nums">
                  {showZones ? (
                    <span
                      className={cn(
                        'absolute inset-y-1 left-0 w-1 rounded-r',
                        zoneTone(leagueId, row.rank, total),
                      )}
                      aria-hidden
                    />
                  ) : null}
                  {row.rank}
                </td>
                <td className="min-w-0 px-1 py-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <ClubCrest
                      id={row.teamId}
                      shortName={rankingsTeamShort(leagueId, row)}
                      colors={crestColors(row.teamId)}
                      size={18}
                      clickable={false}
                    />
                    <span className="truncate font-black">{rankingsTeamShort(leagueId, row)}</span>
                  </span>
                </td>
                <td className="px-1 py-1.5 text-right tabular-nums font-semibold">{row.played}</td>
                <td className="px-1 py-1.5 text-right tabular-nums font-semibold">
                  {diff > 0 ? `+${diff}` : diff}
                </td>
                <td className="px-1.5 py-1.5 text-right font-black tabular-nums">{row.points}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {showZones ? (
      <p className={cn('flex flex-wrap gap-x-3 gap-y-1 px-3 py-2 text-[10px] font-semibold', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>
        {isUefaLeaguePhase(leagueId) ? (
          <>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-sky-400" /> 8es (1–8)</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-violet-400" /> Barrages (9–24)</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-rose-500" /> Éliminés (25–36)</span>
          </>
        ) : (
          <>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-sky-400" /> LDC</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-violet-400" /> Europa</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-amber-400" /> Conference</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-orange-400" /> Barrage</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-rose-500" /> Relégation</span>
          </>
        )}
      </p>
      ) : null}
    </div>
  )
}
