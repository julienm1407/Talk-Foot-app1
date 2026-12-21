import { useState } from 'react'
import { ClubCrest } from '../brand/ClubCrest'
import { teams } from '../../data/teams'
import type { FormBoardRow, FormDot } from '../../utils/competitionBoardSplits'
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

function FormPills({ dots }: { dots: FormDot[] }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className="flex items-center justify-end gap-0.5">
      {dots.map((d, i) => (
        <button
          key={`${d.result}-${i}-${d.label}`}
          type="button"
          className={cn(
            'relative grid size-5 place-items-center rounded-full text-[9px] font-black',
            d.result === 'V' && 'bg-emerald-500 text-white',
            d.result === 'N' && 'bg-slate-400 text-slate-900',
            d.result === 'D' && 'bg-rose-500 text-white',
          )}
          aria-label={d.label || d.result}
          onClick={() => setOpen((v) => (v === i ? null : i))}
        >
          {d.result}
          {open === i && d.label ? (
            <span className="absolute bottom-[calc(100%+4px)] right-0 z-20 whitespace-nowrap rounded-lg bg-black px-2 py-1 text-[10px] font-bold text-white shadow-lg">
              {d.label}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

export function FormStandingsTable({
  leagueId,
  rows,
  highlightTeamIds = [],
}: {
  leagueId: string
  rows: FormBoardRow[]
  highlightTeamIds?: string[]
}) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  return (
    <div className={cn('overflow-hidden rounded-2xl border', L ? 'border-tf-dark/10 bg-white text-[#0a223a]' : 'border-white/12 bg-white/[0.03]')}>
      <table className="w-full table-fixed border-collapse text-left text-[12px]">
        <thead>
          <tr className={cn('text-[10px] font-black uppercase tracking-wide', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>
            <th className="w-8 px-1.5 py-2">#</th>
            <th className="px-1 py-2">Équipe</th>
            <th className="w-[7.2rem] px-1 py-2 text-right">Forme</th>
            <th className="w-8 px-1.5 py-2 text-right">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const hot = highlightTeamIds.includes(row.teamId)
            const label = rankingsTeamShort(leagueId, row)
            return (
              <tr key={row.teamId} className={cn(hot ? (L ? 'bg-sky-50' : 'bg-sky-500/15') : L ? 'odd:bg-slate-50' : 'odd:bg-white/[0.03]')}>
                <td className="px-1.5 py-1.5 font-black tabular-nums">{row.rank}</td>
                <td className="min-w-0 px-1 py-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <ClubCrest
                      id={row.teamId}
                      shortName={label}
                      colors={crestColors(row.teamId)}
                      size={18}
                      clickable={false}
                    />
                    <span className="truncate font-black">{label}</span>
                  </span>
                </td>
                <td className="px-1 py-1.5">
                  <FormPills dots={row.formDots} />
                </td>
                <td className="px-1.5 py-1.5 text-right font-black tabular-nums">{row.formPoints}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
