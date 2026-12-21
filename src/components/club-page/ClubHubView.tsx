import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Match, Team } from '../../types/match'
import type { ClubPageMock } from '../../data/clubPageMock'
import type { ClubScheduleListItem, SmSquadPlayerRow } from '../../api/sportMonks'
import type { LeagueStandingRow } from '../../data/leagueStandings'
import type { SupporterGroup } from '../../types/group'
import { useAppearance } from '../../contexts/AppearanceContext'
import { useFanPreferences } from '../../contexts/FanPreferencesContext'
import { useMatches } from '../../contexts/MatchesContext'
import { ClubCrest } from '../brand/ClubCrest'
import { CompetitionMark } from '../brand/CompetitionMark'
import { CompactStandingsTable } from '../rankings/CompactStandingsTable'
import { GroupCard } from '../group/GroupCard'
import { cn } from '../../utils/cn'
import { hubTeamLabel } from '../../utils/teamCardLabel'
import { formatMatchDateLine } from '../../utils/talkFootMatchWhen'
import { competitionFullName } from '../../utils/competitionRoundLabel'
import { competitionHubPath } from '../../data/talkFootCompetitions'
import { competitionThemes } from '../../data/competitionThemes'
import { formatKickoff } from '../../utils/time'
import { CalendarMatchRow } from '../match/CalendarMatchRow'
import { playerPathForId } from '../../utils/playerRoute'

type HubTab = 'matchs' | 'classement' | 'effectif'

const TABS: { id: HubTab; label: string }[] = [
  { id: 'matchs', label: 'Matchs' },
  { id: 'classement', label: 'Classement' },
  { id: 'effectif', label: 'Effectif' },
]

const ROLE_LABEL: Record<string, string> = {
  Gardien: 'Gardiens',
  Défense: 'Défenseurs',
  Milieu: 'Milieux',
  Attaque: 'Attaquants',
  Effectif: 'Effectif',
}

function roleBucket(pos: string | undefined): keyof typeof ROLE_LABEL {
  const s = (pos ?? '').toLowerCase()
  if (/goal|gardien|keeper|^gk\b/.test(s)) return 'Gardien'
  if (/defen|arrière|back|centre.?back|^cb\b|^lb\b|^rb\b/.test(s)) return 'Défense'
  if (/mid|milieu|wing.?back|^cm\b|^dm\b|^am\b/.test(s)) return 'Milieu'
  if (/attack|forward|striker|ailier|winger|^st\b|^cf\b|^lw\b|^rw\b/.test(s)) return 'Attaque'
  return 'Effectif'
}

function competitionIdFromLeagueLabel(league: string): string | null {
  const t = league.trim().toLowerCase()
  if (!t || t === '—') return null
  for (const [id, th] of Object.entries(competitionThemes)) {
    if (th.shortName.toLowerCase() === t || th.name.toLowerCase() === t) return id
  }
  // Codes COMP_NAMES (ex. UCL → « C1 ») — sans ça la page club retombait en Ligue 1.
  if (t === 'c1' || t.includes('champion')) return 'ucl'
  if (t === 'ecl' || t.includes('conference') || t.includes('conf.')) return 'uecl'
  if (t === 'el' || t.includes('europa')) return 'uel'
  if (t === 'epl' || t.includes('premier')) return 'epl'
  if (t === 'sa' || t.includes('serie')) return 'serie-a'
  if (t === 'bun' || t.includes('bundes')) return 'bund'
  if (t === 'll' || t.includes('liga')) return 'laliga'
  if (t === 'cdf' || t.includes('coupe')) return 'cdf'
  if (t.includes('ligue 1') || t === 'l1') return 'ligue-1'
  return null
}

export function ClubHubView({
  team,
  data,
  clubGroups,
  upcomingResults,
  calendarFixtures,
  standingsRows,
  standingsLeagueId,
  standingsLoading,
  squadPlayers,
}: {
  team: Team
  data: ClubPageMock
  clubGroups: SupporterGroup[]
  upcomingResults: ClubScheduleListItem[]
  calendarFixtures: ClubScheduleListItem[]
  standingsRows: LeagueStandingRow[]
  standingsLeagueId: string
  standingsLoading: boolean
  squadPlayers: SmSquadPlayerRow[] | null
}) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const { favoriteClubIds, setFavoriteClubIds } = useFanPreferences()
  const { matches } = useMatches()
  const [tab, setTab] = useState<HubTab>('matchs')
  const following = favoriteClubIds.includes(team.id)

  const nextMatch = useMemo(() => {
    const id = data.upcoming.matchId
    if (!id) return null
    return matches.find((m) => m.id === id) ?? null
  }, [data.upcoming.matchId, matches])

  const showNext = Boolean(
    data.upcoming.matchId &&
      data.upcoming.opponent &&
      data.upcoming.opponent !== '—' &&
      data.upcoming.kickoff !== '—',
  )

  const homeLabel = nextMatch
    ? hubTeamLabel(nextMatch.home)
    : hubTeamLabel({
        id: data.upcoming.homeCrest?.id,
        name: data.upcoming.homeName,
        shortName: data.upcoming.homeCrest?.shortName,
      })
  const awayLabel = nextMatch
    ? hubTeamLabel(nextMatch.away)
    : hubTeamLabel({
        id: data.upcoming.awayCrest?.id,
        name: data.upcoming.awayName,
        shortName: data.upcoming.awayCrest?.shortName,
      })

  const upcomingCompId =
    (typeof (data.upcoming as { competitionId?: string }).competitionId === 'string'
      ? (data.upcoming as { competitionId?: string }).competitionId
      : null) ||
    calendarFixtures.find((f) => f.matchId === data.upcoming.matchId)?.competitionId ||
    null
  const compId =
    nextMatch?.competition.id ?? upcomingCompId ?? competitionIdFromLeagueLabel(data.upcoming.league)
  const compName = compId
    ? competitionFullName(compId)
    : data.upcoming.league && data.upcoming.league !== '—'
      ? data.upcoming.league
      : null
  const kickIso = nextMatch?.kickoffAt ?? calendarFixtures.find((f) => f.matchId === data.upcoming.matchId)?.kickoffIso
  const dateLine = kickIso ? formatMatchDateLine(kickIso) : null
  const timeLine = kickIso ? formatKickoff(kickIso) : null

  const upcomingList = calendarFixtures
    .filter((f) => !f.scoreLine)
    .slice(0, 3)
  const lastResults = upcomingResults.filter((f) => f.scoreLine).slice(0, 5)

  const squadByRole = useMemo(() => {
    const players = squadPlayers?.length ? squadPlayers : []
    const order: Array<keyof typeof ROLE_LABEL> = ['Gardien', 'Défense', 'Milieu', 'Attaque', 'Effectif']
    const buckets = new Map<string, SmSquadPlayerRow[]>()
    for (const p of players) {
      if (!p.label || p.label === '—') continue
      const key = roleBucket(p.position)
      const list = buckets.get(key) ?? []
      list.push(p)
      buckets.set(key, list)
    }
    for (const list of buckets.values()) {
      list.sort((a, b) => {
        const na = parseInt(a.number, 10)
        const nb = parseInt(b.number, 10)
        if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
        return a.label.localeCompare(b.label, 'fr')
      })
    }
    return order
      .map((label) => ({ label, players: buckets.get(label) ?? [] }))
      .filter((g) => g.players.length > 0)
  }, [squadPlayers])

  return (
    <div className="mx-auto w-full max-w-tf-content space-y-4 px-[var(--tf-page-gutter)] pb-10 pt-3">
      <header className="flex items-center gap-3">
        <ClubCrest
          id={team.id}
          shortName={team.shortName}
          colors={team.colors}
          logoUrl={team.logoUrl}
          sportMonksTeamId={team.sportMonksTeamId}
          size={48}
          clickable={false}
        />
        <h1 className={cn('min-w-0 flex-1 font-display text-xl font-black leading-tight', L ? 'text-[#0a223a]' : 'text-white')}>
          {team.name}
        </h1>
        <button
          type="button"
          onClick={() => {
            if (following) {
              setFavoriteClubIds(favoriteClubIds.filter((id) => id !== team.id))
            } else {
              setFavoriteClubIds([team.id, ...favoriteClubIds.filter((id) => id !== team.id)].slice(0, 3))
            }
          }}
          className={cn(
            'shrink-0 rounded-full px-3 py-2 text-[12px] font-black',
            following
              ? L
                ? 'bg-sky-100 text-sky-900 ring-1 ring-sky-300'
                : 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-300/40'
              : L
                ? 'bg-white text-[#0a223a] ring-1 ring-tf-dark/15'
                : 'bg-white/10 text-white ring-1 ring-white/20',
          )}
        >
          {following ? '★ Suivi' : '☆ Suivre'}
        </button>
      </header>

      {showNext ? (
        <article className={cn('rounded-2xl border p-3', L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-white/[0.04]')}>
          <p className={cn('flex min-w-0 items-center gap-2 text-[11px] font-bold', L ? 'text-[#3d5670]' : 'text-sky-100/80')}>
            {compId ? <CompetitionMark competitionId={compId} size={20} /> : null}
            <span className="min-w-0">{compName}</span>
          </p>
          <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
              <ClubCrest
                id={data.upcoming.homeCrest?.id ?? nextMatch?.home.id ?? 'home'}
                shortName={data.upcoming.homeCrest?.shortName ?? homeLabel}
                colors={data.upcoming.homeCrest?.colors ?? team.colors}
                logoUrl={data.upcoming.homeLogoUrl ?? nextMatch?.home.logoUrl}
                sportMonksTeamId={data.upcoming.homeCrest?.sportMonksTeamId ?? nextMatch?.home.sportMonksTeamId}
                size={44}
                clickable={false}
              />
              <p className={cn('w-full text-[13px] font-black leading-snug', L ? 'text-[#0a223a]' : 'text-white')}>{homeLabel}</p>
            </div>
            <div className="flex flex-col items-center px-1 text-center">
              {dateLine ? (
                <p className={cn('text-[11px] font-bold leading-tight', L ? 'text-[#3d5670]' : 'text-sky-100/80')}>{dateLine}</p>
              ) : null}
              {timeLine ? (
                <p className={cn('text-2xl font-black tabular-nums leading-none', L ? 'text-[#0a223a]' : 'text-white')}>{timeLine}</p>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
              <ClubCrest
                id={data.upcoming.awayCrest?.id ?? nextMatch?.away.id ?? 'away'}
                shortName={data.upcoming.awayCrest?.shortName ?? awayLabel}
                colors={data.upcoming.awayCrest?.colors ?? team.colors}
                logoUrl={data.upcoming.awayLogoUrl ?? nextMatch?.away.logoUrl}
                sportMonksTeamId={data.upcoming.awayCrest?.sportMonksTeamId ?? nextMatch?.away.sportMonksTeamId}
                size={44}
                clickable={false}
              />
              <p className={cn('w-full text-[13px] font-black leading-snug', L ? 'text-[#0a223a]' : 'text-white')}>{awayLabel}</p>
            </div>
          </div>
          {data.upcoming.matchId ? (
            <Link
              to={`/channel/${data.upcoming.matchId}`}
              className="mt-3 flex min-h-11 items-center justify-center rounded-2xl bg-tf-cta text-sm font-black text-white"
            >
              Rejoindre la tribune
            </Link>
          ) : null}
        </article>
      ) : null}

      <nav className={cn('grid grid-cols-3 gap-1 rounded-2xl border p-1', L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-white/[0.04]')}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'min-h-10 rounded-xl text-[11px] font-black uppercase tracking-wide',
              tab === t.id ? 'bg-tf-cta text-white' : L ? 'text-[#3d5670]' : 'text-sky-100/80',
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'matchs' ? (
        <div className="space-y-4">
          {upcomingList.length ? (
            <section className="space-y-2">
              <h2 className={cn('text-[11px] font-black uppercase tracking-wider', L ? 'text-[#3d5670]' : 'text-sky-200/80')}>À venir</h2>
              <ul className="space-y-2">
                {upcomingList.map((item) => (
                  <CalendarMatchRow
                    key={item.matchId}
                    match={clubScheduleItemToMatch(item)}
                    favoriteClubIds={[team.id]}
                    highlightClubId={team.id}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {lastResults.length ? (
            <section className="space-y-2">
              <h2 className={cn('text-[11px] font-black uppercase tracking-wider', L ? 'text-[#3d5670]' : 'text-sky-200/80')}>
                Derniers résultats
              </h2>
              <ul className="space-y-2">
                {lastResults.map((item) => (
                  <CalendarMatchRow
                    key={item.matchId}
                    match={clubScheduleItemToMatch(item)}
                    favoriteClubIds={[team.id]}
                    highlightClubId={team.id}
                    resultBadge={item.result}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === 'classement' ? (
        <div className="space-y-3">
          {standingsLoading && standingsRows.length === 0 ? (
            <p className={cn('text-sm font-semibold', L ? 'text-[#3d5670]' : 'text-sky-200/70')}>Chargement du classement…</p>
          ) : standingsRows.length ? (
            <>
              <CompactStandingsTable
                leagueId={standingsLeagueId}
                rows={standingsRows}
                highlightTeamIds={[team.id]}
              />
              <Link
                to={competitionHubPath(standingsLeagueId, 'classement')}
                className={cn('inline-flex text-[12px] font-black', L ? 'text-sky-800' : 'text-sky-300')}
              >
                Voir la compète →
              </Link>
            </>
          ) : null}
        </div>
      ) : null}

      {tab === 'effectif' ? (
        <div className="space-y-4">
          {squadByRole.map((group) => (
            <section key={group.label}>
              <h2 className={cn('mb-2 text-[11px] font-black uppercase tracking-wider', L ? 'text-[#3d5670]' : 'text-sky-200/80')}>
                {ROLE_LABEL[group.label] ?? group.label}
              </h2>
              <ul className="space-y-1.5">
                {group.players.map((p) => (
                  <li key={p.playerSmId}>
                    <Link
                      to={playerPathForId(p.playerSmId)}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl border px-2.5 py-2',
                        L ? 'border-tf-dark/10 bg-white hover:border-sky-400' : 'border-white/10 bg-black/25 hover:border-sky-400/35',
                      )}
                    >
                      {p.photoUrl ? (
                        <img
                          src={p.photoUrl}
                          alt=""
                          className="size-10 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className={cn('grid size-10 shrink-0 place-items-center rounded-full text-[11px] font-black', L ? 'bg-slate-100 text-[#0a223a]' : 'bg-white/10 text-white')}>
                          {p.number || '?'}
                        </span>
                      )}
                      <span className={cn('min-w-0 flex-1 text-sm font-bold', L ? 'text-[#0a223a]' : 'text-white')}>{p.label}</span>
                      {p.number ? (
                        <span className={cn('shrink-0 text-[12px] font-black tabular-nums', L ? 'text-[#3d5670]' : 'text-sky-200/80')}>
                          {p.number}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      <section className="space-y-2">
        <h2 className={cn('text-[13px] font-black', L ? 'text-[#0a223a]' : 'text-white')}>Les tribunes du {team.shortName}</h2>
        {clubGroups.length ? (
          <>
            <ul className="space-y-2">
              {clubGroups.slice(0, 4).map((g) => (
                <li key={g.id}>
                  <Link to={`/group/${g.id}`} className="block">
                    <GroupCard group={g} variant="encart" />
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              to={`/groups?tab=discover&club=${encodeURIComponent(team.id)}`}
              className={cn('inline-flex text-[12px] font-black', L ? 'text-sky-800' : 'text-sky-300')}
            >
              Voir toutes les tribunes
            </Link>
          </>
        ) : (
          <Link
            to={`/groups?tab=discover&club=${encodeURIComponent(team.id)}&create=1`}
            className={cn(
              'inline-flex w-full items-center justify-center rounded-2xl border px-3 py-3 text-center text-[13px] font-black',
              L ? 'border-sky-300 bg-sky-50 text-sky-900' : 'border-sky-400/35 bg-sky-500/15 text-sky-100',
            )}
          >
            Crée la première tribune {team.name}
          </Link>
        )}
      </section>
    </div>
  )
}

function clubScheduleItemToMatch(item: ClubScheduleListItem): Match {
  const parts = (item.scoreLine ?? '').split(/[-–]/).map((n) => Number.parseInt(n.trim(), 10))
  const finished = Boolean(item.scoreLine)
  const cid = item.competitionId || competitionIdFromLeagueLabel(item.league) || 'ext'
  const compName = competitionFullName(cid, item.league)
  const short =
    competitionThemes[cid]?.shortName ??
    (item.league && item.league !== '—' ? item.league : compName)
  return {
    id: item.matchId,
    competition: {
      id: cid,
      name: compName || 'Match',
      shortName: short || 'Match',
    },
    home: {
      id: item.homeCrest.id,
      name: item.homeName,
      shortName: item.homeCrest.shortName,
      colors: item.homeCrest.colors,
      logoUrl: item.homeLogoUrl,
      sportMonksTeamId: item.homeCrest.sportMonksTeamId,
    },
    away: {
      id: item.awayCrest.id,
      name: item.awayName,
      shortName: item.awayCrest.shortName,
      colors: item.awayCrest.colors,
      logoUrl: item.awayLogoUrl,
      sportMonksTeamId: item.awayCrest.sportMonksTeamId,
    },
    kickoffAt: item.kickoffIso,
    status: finished ? 'finished' : 'upcoming',
    score:
      finished && Number.isFinite(parts[0]) && Number.isFinite(parts[1])
        ? { home: parts[0]!, away: parts[1]! }
        : undefined,
    roundName: item.matchday,
  }
}
