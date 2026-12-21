import { Link, Navigate, useParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { useSportMonksPlayerProfile } from '../hooks/useSportMonksPlayerProfile'
import { parsePlayerIdParam, playerPathForId } from '../utils/playerRoute'
import {
  channelPathForSmFixtureId,
  clubPathForId,
  resolveClubIdFromTeamName,
} from '../utils/clubRoute'
import { useAppearance } from '../contexts/AppearanceContext'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { useMatches } from '../contexts/MatchesContext'
import { useDebates } from '../contexts/DebatesContext'
import { usePageSeo } from '../hooks/usePageSeo'
import { readPlayerSearchIndex } from '../data/playerSearchIndex'
import { formatHubDayLabel, formatKickoff, MATCH_DISPLAY_TIME_ZONE } from '../utils/time'
import { ClubCrest } from '../components/brand/ClubCrest'
import { resolveClubCatalogLogoUrl } from '../utils/catalogLogos'
import { cn } from '../utils/cn'
import { TF_FOCUS_VISIBLE } from '../theme/designSystem'
import { formatLineupRating, lineupRatingBackground } from '../utils/lineupPlayerRatingColor'
import { careerSpellLabel } from '../api/sportMonks/extractPlayerProfileFromSm'
import { CompetitionMark } from '../components/brand/CompetitionMark'
import { inferTalkFootCompIdFromSmLeague } from '../api/footballApi'
import { formatSmClubName } from '../utils/formatSmClubName'

function formatPlayerNextKickoffLine(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const day = new Intl.DateTimeFormat('fr-FR', {
    timeZone: MATCH_DISPLAY_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(d)
  const capped = day.charAt(0).toUpperCase() + day.slice(1)
  return `${capped} · ${formatKickoff(iso)}`
}

function frPosition(raw?: string): string | undefined {
  if (!raw) return undefined
  const k = raw.toLowerCase().trim()
  if (/attack|forward|striker|attaquant/.test(k)) return 'Attaquant'
  if (/mid|milieu/.test(k)) return 'Milieu'
  if (/defen|arrière|latéral|défenseur/.test(k)) return 'Défenseur'
  if (/goal|gardien|keeper|^gk\b/.test(k)) return 'Gardien'
  return raw
}

function frCompetition(raw?: string): string | undefined {
  if (!raw) return undefined
  const k = raw.toLowerCase()
  if (/uefa\s*super\s*cup|super\s*cup|supercoupe/.test(k)) return "Supercoupe de l'UEFA"
  if (/champions\s*league|\bucl\b|ligue des champions/.test(k)) return 'Ligue des champions'
  if (/europa\s*conference|conference\s*league|\buecl\b/.test(k)) return 'Ligue Europa Conférence'
  if (/europa\s*league|\buel\b/.test(k)) return 'Ligue Europa'
  if (/trophee?\s*des\s*champions|trophée des champions/.test(k)) return 'Trophée des Champions'
  if (/coupe\s*de\s*france/.test(k)) return 'Coupe de France'
  if (/premier\s*league/.test(k)) return 'Premier League'
  if (/ligue\s*1/.test(k)) return 'Ligue 1'
  if (/la\s*liga|laliga/.test(k)) return 'La Liga'
  if (/serie\s*a/.test(k)) return 'Serie A'
  if (/bundesliga/.test(k)) return 'Bundesliga'
  return raw
}

function resultBadge(
  result: 'W' | 'D' | 'L' | null | undefined,
  light: boolean,
): {
  label: 'V' | 'N' | 'D'
  className: string
} | null {
  if (result === 'W') return { label: 'V', className: light ? 'text-emerald-700' : 'text-emerald-300' }
  if (result === 'D') return { label: 'N', className: light ? 'text-slate-500' : 'text-slate-300' }
  if (result === 'L') return { label: 'D', className: light ? 'text-rose-700' : 'text-rose-300' }
  return null
}

export function PlayerPage() {
  const { playerId: raw } = useParams()
  const playerId = parsePlayerIdParam(raw)
  const { profile, loading, error } = useSportMonksPlayerProfile(playerId)
  const { toggleFavoritePlayer, isPlayerFavorite, maxFavoritePlayers, favoritePlayers } = useFanPreferences()
  const { matches } = useMatches()
  const { debates } = useDebates()
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const [seasonTab, setSeasonTab] = useState('all')
  const [sheetTab, setSheetTab] = useState<'matchs' | 'carriere' | 'transferts'>('matchs')

  const indexHit = useMemo(
    () => (playerId ? readPlayerSearchIndex().find((p) => p.playerId === playerId) : null),
    [playerId],
  )

  const teamId =
    resolveClubIdFromTeamName(profile?.currentTeam ?? indexHit?.teamName, indexHit?.teamId) ??
    indexHit?.teamId ??
    null
  const following = playerId ? isPlayerFavorite(playerId) : false

  const nextMatch = useMemo(() => {
    if (!teamId) return null
    return (
      matches
        .filter((m) => m.status === 'upcoming' && (m.home.id === teamId || m.away.id === teamId))
        .sort((a, b) => +new Date(a.kickoffAt) - +new Date(b.kickoffAt))[0] ?? null
    )
  }, [matches, teamId])

  const citedDebates = useMemo(() => {
    const name = profile?.name ?? indexHit?.name
    if (!name) return []
    const needle = name.trim().toLowerCase()
    const last = needle.split(/\s+/).at(-1) ?? needle
    return debates
      .filter((d) => {
        const blob = `${d.title} ${d.excerpt}`.toLowerCase()
        return blob.includes(needle) || (last.length >= 4 && blob.includes(last))
      })
      .slice(0, 4)
  }, [debates, profile?.name, indexHit?.name])

  const recent = profile?.matches ?? []
  const career = profile?.career ?? []
  const transfers = profile?.transfers ?? []
  const seasonBlocks = profile?.seasonBlocks?.length
    ? profile.seasonBlocks
    : profile?.seasonStats?.length
      ? [
          {
            key: 'all',
            tabLabel: 'Toutes compétitions',
            seasonLabel: profile.seasonLabel,
            stats: profile.seasonStats,
          },
        ]
      : []
  const activeBlock =
    seasonBlocks.find((b) => b.key === seasonTab) ?? seasonBlocks.find((b) => b.key === 'all') ?? seasonBlocks[0]
  const stats = (activeBlock?.stats ?? [])
    .filter((s) => {
      if (/^passes$/i.test(s.label) && !/d[ée]cis|réuss/i.test(s.label)) return false
      const n = Number(String(s.value).replace(',', '.').replace(/[^\d.-]/g, ''))
      return Number.isFinite(n) ? n > 0 : Boolean(String(s.value).trim()) && s.value !== '—' && s.value !== '-'
    })
    .slice(0, 5)
  const photo = profile?.photoUrl ?? indexHit?.photoUrl
  const displayName = profile?.name ?? indexHit?.name ?? 'Joueur'
  const position = frPosition(profile?.position ?? indexHit?.position)
  const number = indexHit?.number
  const teamName = formatSmClubName(profile?.currentTeam ?? indexHit?.teamName) ?? profile?.currentTeam ?? indexHit?.teamName
  const teamLogo = profile?.currentTeamLogo ?? indexHit?.teamLogoUrl
  const country = profile?.country?.trim()

  usePageSeo(playerId ? playerPathForId(playerId) : '/joueur', {
    title: `${displayName} — Talk Foot`,
    description: teamName
      ? `${displayName} (${teamName}) : stats, prochains matchs et tribunes sur Talk Foot.`
      : `${displayName} : fiche joueur sur Talk Foot.`,
    robots: 'index, follow',
  })

  if (playerId == null) return <Navigate to="/" replace />

  const canFollow = Boolean(teamId) && (following || favoritePlayers.length < maxFavoritePlayers)
  const card = L
    ? 'rounded-xl border border-tf-dark/10 bg-white'
    : 'rounded-xl border border-white/10 bg-[#0a1c30]'
  const title = L ? 'text-[#0a223a]' : 'text-white'
  const muted = L ? 'text-[#3d5670]' : 'text-sky-100/80'
  const sectionLabel = L ? 'text-[#3d5670]' : 'text-sky-300/80'

  return (
    <div className="mx-auto w-full max-w-lg px-[var(--tf-page-gutter)] pb-8 pt-3">
      {loading && !profile && !indexHit ? (
        <p className={cn('py-10 text-center text-sm font-semibold', muted)}>Chargement de la fiche…</p>
      ) : null}
      {error && !profile && !indexHit ? (
        <p className={cn('py-10 text-center text-sm font-semibold', L ? 'text-amber-800' : 'text-amber-200')}>
          Oups, réessaie dans un instant
        </p>
      ) : null}
      {error && (profile || indexHit) ? (
        <p
          className={cn(
            'mb-2 rounded-xl border px-3 py-2 text-center text-[11px] font-semibold',
            L ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-amber-300/30 bg-amber-500/10 text-amber-100',
          )}
        >
          Certaines infos live sont indisponibles — voici ce qu’on a.
        </p>
      ) : null}

      {profile || indexHit ? (
        <>
          <header className={cn('rounded-2xl border p-4', L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-[#0a1c30]')}>
            {teamName ? (
              <div className="mb-3 flex items-center gap-2">
                {teamLogo ? <img src={teamLogo} alt="" className="h-6 w-6 object-contain" /> : null}
                {teamId ? (
                  <Link
                    to={clubPathForId(teamId)}
                    className={cn('text-sm font-black underline-offset-2 hover:underline', title)}
                  >
                    {teamName}
                  </Link>
                ) : (
                  <span className={cn('text-sm font-black', title)}>{teamName}</span>
                )}
              </div>
            ) : null}

            <div className="flex items-start gap-3">
              {photo ? (
                <img
                  src={photo}
                  alt=""
                  className={cn(
                    'h-20 w-20 rounded-full object-cover object-[center_top] ring-2',
                    L ? 'ring-tf-dark/10' : 'ring-white/20',
                  )}
                />
              ) : (
                <span
                  className={cn(
                    'inline-flex h-20 w-20 items-center justify-center rounded-full text-2xl font-black',
                    L ? 'bg-slate-100 text-[#0a223a]' : 'bg-white/10 text-white',
                  )}
                >
                  {displayName.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h1 className={cn('text-xl font-black', title)}>{displayName}</h1>
                <p className={cn('mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold', muted)}>
                  {position ? <span>{position}</span> : null}
                  {profile?.age ? <span>{profile.age} ans</span> : null}
                  {number ? <span>n°{number}</span> : null}
                </p>
                {country ? (
                  <p className={cn('mt-1 flex items-center gap-1.5 text-xs font-semibold', muted)}>
                    {profile?.countryFlagUrl ? (
                      <img src={profile.countryFlagUrl} alt="" className="h-3 w-4 rounded-[2px] object-cover" />
                    ) : null}
                    <span>{country}</span>
                  </p>
                ) : null}
                {profile?.marketValueLabel ? (
                  <p className={cn('mt-1.5 text-xs font-black', L ? 'text-emerald-700' : 'text-emerald-200/90')}>
                    Valeur marchande · {profile.marketValueLabel}
                  </p>
                ) : null}
              </div>
            </div>

            {canFollow ? (
              <button
                type="button"
                className={cn(
                  TF_FOCUS_VISIBLE,
                  'mt-3 w-full rounded-xl border px-3 py-2.5 text-sm font-black',
                  following
                    ? L
                      ? 'border-amber-400 bg-amber-50 text-amber-900'
                      : 'border-amber-300/50 bg-amber-400/15 text-amber-100'
                    : L
                      ? 'border-tf-dark/12 bg-slate-50 text-[#0a223a]'
                      : 'border-white/15 bg-white/5 text-white',
                )}
                onClick={() => {
                  if (!teamId || !playerId) return
                  toggleFavoritePlayer({ playerId, name: displayName, teamId })
                }}
              >
                {following ? '★ Suivi — notif quand il marque' : '☆ Suivre — notif quand il marque'}
              </button>
            ) : null}
          </header>

          {seasonBlocks.length > 0 ? (
            <section className="mt-4">
              <h2 className={cn('px-1 text-[10px] font-black uppercase tracking-[0.16em]', sectionLabel)}>
                {activeBlock?.seasonLabel
                  ? `Saison · ${frCompetition(activeBlock.seasonLabel) ?? activeBlock.seasonLabel}`
                  : 'Saison'}
              </h2>
              {seasonBlocks.length > 1 ? (
                <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
                  {seasonBlocks.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setSeasonTab(b.key)}
                      className={cn(
                        TF_FOCUS_VISIBLE,
                        'shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-black',
                        (activeBlock?.key ?? 'all') === b.key
                          ? L
                            ? 'border-sky-600 bg-sky-50 text-sky-900'
                            : 'border-sky-300/50 bg-sky-400/20 text-sky-50'
                          : L
                            ? 'border-tf-dark/10 bg-white text-[#3d5670]'
                            : 'border-white/12 bg-white/5 text-sky-100/80',
                      )}
                    >
                      {b.tabLabel}
                    </button>
                  ))}
                </div>
              ) : null}
              {stats.length > 0 ? (
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {stats.map((s) => (
                    <div key={s.key} className={cn(card, 'px-1 py-2 text-center')}>
                      <p className={cn('text-base font-black', title)}>{s.value}</p>
                      <p className={cn('mt-0.5 text-[9px] font-bold uppercase tracking-wide', muted)}>{s.label}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          <div
            className={cn(
              'mt-4 flex gap-1 rounded-xl border p-0.5',
              L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-[#082038]',
            )}
            role="tablist"
            aria-label="Fiche joueur"
          >
            {(
              [
                ['matchs', 'Matchs'],
                ['carriere', 'Carrière'],
                ['transferts', 'Transferts'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={sheetTab === id}
                onClick={() => setSheetTab(id)}
                className={cn(
                  'min-h-10 flex-1 rounded-lg text-[11px] font-black uppercase tracking-wide',
                  sheetTab === id ? 'bg-tf-cta text-white' : muted,
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {sheetTab === 'matchs' ? (
            <>
              {nextMatch ? (
                <section className={cn('mt-4 overflow-hidden rounded-2xl border', L ? 'border-tf-dark/10 bg-white' : 'border-white/12 bg-[#0a1c30]')}>
                  <Link
                    to={`/channel/${nextMatch.id}`}
                    className={cn('block transition', TF_FOCUS_VISIBLE, L ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]')}
                    aria-label={`Ouvrir le match ${nextMatch.home.shortName} – ${nextMatch.away.shortName}`}
                  >
                    <div className={cn('flex items-center gap-2 border-b px-3 py-2', L ? 'border-tf-dark/10' : 'border-white/10')}>
                      <CompetitionMark competitionId={nextMatch.competition.id} size={20} />
                      <p className={cn('min-w-0 truncate text-[11px] font-bold', muted)}>{nextMatch.competition.shortName}</p>
                      <p className={cn('ml-auto shrink-0 text-[10px] font-semibold tabular-nums', muted)}>
                        {formatPlayerNextKickoffLine(nextMatch.kickoffAt)}
                      </p>
                    </div>
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-4">
                      <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                        <ClubCrest
                          id={nextMatch.home.id}
                          shortName={nextMatch.home.shortName}
                          colors={nextMatch.home.colors}
                          logoUrl={nextMatch.home.logoUrl ?? resolveClubCatalogLogoUrl(nextMatch.home.id) ?? undefined}
                          size={40}
                          clickable={false}
                        />
                        <p className={cn('line-clamp-2 text-xs font-black leading-tight', title)}>{nextMatch.home.name}</p>
                      </div>
                      <span className={cn('text-sm font-black', L ? 'text-sky-700' : 'text-sky-300/90')}>—</span>
                      <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                        <ClubCrest
                          id={nextMatch.away.id}
                          shortName={nextMatch.away.shortName}
                          colors={nextMatch.away.colors}
                          logoUrl={nextMatch.away.logoUrl ?? resolveClubCatalogLogoUrl(nextMatch.away.id) ?? undefined}
                          size={40}
                          clickable={false}
                        />
                        <p className={cn('line-clamp-2 text-xs font-black leading-tight', title)}>{nextMatch.away.name}</p>
                      </div>
                    </div>
                  </Link>
                  <div className={cn('border-t px-3 py-3', L ? 'border-tf-dark/10' : 'border-white/10')}>
                    <Link
                      to={`/channel/${nextMatch.id}`}
                      className={cn(
                        'flex w-full items-center justify-center rounded-xl bg-tf-cta px-3 py-2.5 text-sm font-black text-white',
                        TF_FOCUS_VISIBLE,
                      )}
                    >
                      Rejoindre la tribune
                    </Link>
                  </div>
                </section>
              ) : null}

              {recent.length > 0 ? (
                <section className="mt-4">
                  <h2 className={cn('px-1 text-[10px] font-black uppercase tracking-[0.16em]', sectionLabel)}>Derniers matchs</h2>
                  <ul className="mt-2 space-y-1.5">
                    {recent.map((m) => {
                      const dateLabel =
                        m.kickoffAt && !Number.isNaN(Date.parse(m.kickoffAt)) ? formatHubDayLabel(m.kickoffAt) : '—'
                      const comp = frCompetition(m.competition) ?? m.competition
                      const compId = inferTalkFootCompIdFromSmLeague({ name: m.competition })
                      const ours = m.isHome ? m.scoreHome : m.scoreAway
                      const theirs = m.isHome ? m.scoreAway : m.scoreHome
                      const badge = resultBadge(m.result, L)
                      const venueBit = m.isHome ? 'domicile' : `à ${m.opponent}`
                      const line = [
                        m.goals > 0 ? `${m.goals} but${m.goals > 1 ? 's' : ''}` : null,
                        m.assists > 0 ? `${m.assists} passe${m.assists > 1 ? 's' : ''} D` : null,
                      ].filter(Boolean)
                      return (
                        <li key={m.fixtureId}>
                          <Link
                            to={channelPathForSmFixtureId(m.fixtureId)}
                            className={cn(card, 'block px-3 py-2.5 transition', TF_FOCUS_VISIBLE, L ? 'hover:border-sky-400' : 'hover:border-sky-300/40')}
                            aria-label={`Ouvrir le match contre ${m.opponent}`}
                          >
                            <div className="flex items-start gap-2">
                              <div className="min-w-0 flex-1">
                                <p className={cn('text-[10px] font-bold', muted)}>
                                  {dateLabel}
                                  {comp ? ` · ${comp}` : ''}
                                </p>
                                <p className={cn('mt-0.5 flex min-w-0 items-center gap-1.5 text-sm font-black', title)}>
                                  <CompetitionMark competitionId={compId} size={14} className="shrink-0" />
                                  {m.opponentLogoUrl ? (
                                    <img src={m.opponentLogoUrl} alt="" className="h-4 w-4 object-contain" />
                                  ) : null}
                                  <span className="min-w-0 truncate">{m.opponent}</span>
                                  <span className={cn('shrink-0', L ? 'text-sky-700' : 'text-sky-300/80')}>›</span>
                                </p>
                                <p className={cn('mt-0.5 text-[11px] font-semibold', muted)}>
                                  {badge ? <span className={cn('mr-1 font-black', badge.className)}>{badge.label}</span> : null}
                                  <span className="tabular-nums">
                                    {ours}-{theirs}
                                  </span>
                                  <span> {venueBit}</span>
                                  {m.absence === 'injured'
                                    ? ' · Blessé'
                                    : m.absence === 'suspended'
                                      ? ' · Suspendu'
                                      : m.minutes != null
                                        ? ` · ${m.minutes}′`
                                        : ''}
                                  {line.length ? ` · ${line.join(' · ')}` : ''}
                                </p>
                              </div>
                              {m.rating != null && m.rating > 0 && !m.absence ? (
                                <span
                                  className="rounded-md px-1.5 py-0.5 text-xs font-black text-white"
                                  style={{ background: lineupRatingBackground(m.rating) }}
                                >
                                  {formatLineupRating(m.rating)}
                                </span>
                              ) : null}
                            </div>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ) : (
                <p className={cn('mt-4 px-1 text-sm font-semibold', muted)}>Pas encore de match récent pour ce joueur.</p>
              )}

              {citedDebates.length > 0 ? (
                <section className="mt-4">
                  <h2 className={cn('px-1 text-[10px] font-black uppercase tracking-[0.16em]', sectionLabel)}>Débats</h2>
                  <ul className="mt-2 space-y-1.5">
                    {citedDebates.map((d) => (
                      <li key={d.id}>
                        <Link
                          to={`/debate/${d.id}`}
                          className={cn(card, 'block px-3 py-2 text-sm font-bold', title, L ? 'hover:border-sky-400' : 'hover:border-sky-300/40')}
                        >
                          {d.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </>
          ) : null}

          {sheetTab === 'carriere' ? (
            <section className="mt-4">
              {career.length > 0 ? (
                <ul className="space-y-1.5">
                  {career.map((spell) => {
                    const clubId = resolveClubIdFromTeamName(spell.team)
                    const rowClass = cn(card, 'flex w-full items-center gap-2.5 px-3 py-2 text-left transition')
                    const rowInner = (
                      <>
                        {spell.logoUrl ? (
                          <img src={spell.logoUrl} alt="" className="h-7 w-7 shrink-0 object-contain" />
                        ) : (
                          <span
                            className={cn(
                              'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-black',
                              L ? 'bg-slate-100 text-[#0a223a]' : 'bg-white/10 text-white',
                            )}
                          >
                            {spell.team.slice(0, 1)}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className={cn('truncate text-sm font-black', title)}>
                            {spell.team}
                            {spell.current ? (
                              <span className={cn('ml-1 text-[10px] font-bold uppercase', L ? 'text-emerald-700' : 'text-emerald-300')}>
                                actuel
                              </span>
                            ) : null}
                            {spell.loan ? (
                              <span className={cn('ml-1 text-[10px] font-bold uppercase', L ? 'text-amber-700' : 'text-amber-200')}>
                                prêt
                              </span>
                            ) : null}
                            {spell.scope === 'national' ? (
                              <span className={cn('ml-1 text-[10px] font-bold uppercase', muted)}>sélec.</span>
                            ) : null}
                            {clubId ? <span className={cn('ml-1', L ? 'text-sky-700' : 'text-sky-300/80')}>›</span> : null}
                          </p>
                          <p className={cn('text-[11px] font-semibold', muted)}>
                            {careerSpellLabel(spell)}
                            {spell.matches != null ? ` · ${spell.matches} matchs` : ''}
                            {spell.starts != null ? ` · ${spell.starts} tit.` : ''}
                            {spell.goals != null ? ` · ${spell.goals} buts` : ''}
                            {spell.assists != null ? ` · ${spell.assists} passes D` : ''}
                            {spell.minutes != null && spell.minutes > 0 ? ` · ${Math.round(spell.minutes)}′` : ''}
                          </p>
                          {spell.statsSource === 'unavailable' ? (
                            <p className={cn('text-[10px] font-semibold', L ? 'text-amber-800' : 'text-amber-200/80')}>
                              Stats indisponibles
                            </p>
                          ) : null}
                        </div>
                      </>
                    )
                    return (
                      <li key={`${spell.team}-${spell.start ?? ''}-${spell.end ?? ''}`}>
                        {clubId ? (
                          <Link
                            to={clubPathForId(clubId)}
                            className={cn(rowClass, TF_FOCUS_VISIBLE, L ? 'hover:border-sky-400' : 'hover:border-sky-300/40')}
                            aria-label={`Voir la fiche ${spell.team}`}
                          >
                            {rowInner}
                          </Link>
                        ) : (
                          <div className={rowClass}>{rowInner}</div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className={cn('px-1 text-sm font-semibold', muted)}>Carrière indisponible pour le moment.</p>
              )}
            </section>
          ) : null}

          {sheetTab === 'transferts' ? (
            <section className="mt-4">
              {transfers.length > 0 ? (
                <ul className="space-y-1.5">
                  {transfers.map((t, i) => (
                    <li key={`${t.date ?? ''}-${t.fromTeam ?? ''}-${t.toTeam ?? ''}-${i}`} className={cn(card, 'px-3 py-2')}>
                      <p className={cn('text-[10px] font-bold', muted)}>{t.date ?? 'Date inconnue'}</p>
                      <div className={cn('mt-1 flex min-w-0 items-center gap-2 text-sm font-black', title)}>
                        {t.fromLogoUrl ? <img src={t.fromLogoUrl} alt="" className="h-4 w-4 object-contain" /> : null}
                        <span className="min-w-0 truncate">{t.fromTeam ?? '—'}</span>
                        <span className={cn('shrink-0', L ? 'text-sky-700' : 'text-sky-300')}>→</span>
                        {t.toLogoUrl ? <img src={t.toLogoUrl} alt="" className="h-4 w-4 object-contain" /> : null}
                        <span className="min-w-0 truncate">{t.toTeam ?? '—'}</span>
                      </div>
                      {t.amountLabel ? (
                        <p className={cn('mt-0.5 text-[11px] font-semibold', L ? 'text-emerald-700' : 'text-emerald-200/85')}>
                          {t.amountLabel}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={cn('px-1 text-sm font-semibold', muted)}>Aucun transfert listé pour le moment.</p>
              )}
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
