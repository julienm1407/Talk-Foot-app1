import { Link } from 'react-router-dom'
import { useSeasonMode } from '../contexts/SeasonModeContext'
import { RankingsWc2026View } from '../components/rankings/RankingsWc2026View'
import {
  TALKFOOT_RANKINGS_COMP_IDS,
  TALKFOOT_COMP_COUNTRY,
  TALKFOOT_COMP_FLAG,
  competitionHubPath,
} from '../data/talkFootCompetitions'
import { CompetitionMark } from '../components/brand/CompetitionMark'
import { competitionFullName } from '../utils/competitionRoundLabel'
import { cn } from '../utils/cn'
import { useAppearance } from '../contexts/AppearanceContext'

export function RankingsPage() {
  const { isCdm2026 } = useSeasonMode()
  const { appearance } = useAppearance()
  const L = appearance === 'light'

  if (isCdm2026) {
    return <RankingsWc2026View />
  }

  return (
    <div className="mx-auto w-full max-w-tf-wide space-y-3 pb-10">
      <h1 className="font-display text-tf-2xl font-black tracking-tight text-tf-app-fg">Classements</h1>
      <p className="text-sm font-semibold text-tf-app-muted">Tes championnats, sans tableau infini.</p>
      <ul className="space-y-2">
        {TALKFOOT_RANKINGS_COMP_IDS.map((id) => {
          return (
            <li key={id}>
              <Link
                to={competitionHubPath(id, 'classement')}
                className={cn(
                  'flex min-h-12 items-center gap-3 rounded-2xl border px-3 py-2.5',
                  L
                    ? 'border-tf-dark/10 bg-white'
                    : 'border-white/12 bg-white/[0.04]',
                )}
              >
                <CompetitionMark competitionId={id} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-black leading-snug">{competitionFullName(id)}</span>
                  <span className="text-[11px] font-semibold text-tf-app-muted">
                    {TALKFOOT_COMP_FLAG[id] ? `${TALKFOOT_COMP_FLAG[id]} ` : ''}
                    {TALKFOOT_COMP_COUNTRY[id] ?? ''}
                  </span>
                </span>
                <span aria-hidden className="text-tf-app-muted">
                  ›
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
