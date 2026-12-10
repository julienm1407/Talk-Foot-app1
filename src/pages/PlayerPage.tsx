import { Link, Navigate, useParams } from 'react-router-dom'
import { useMemo } from 'react'
import { useSportMonksPlayerProfile } from '../hooks/useSportMonksPlayerProfile'
import { parsePlayerIdParam, playerPathForId } from '../utils/playerRoute'
import { clubPathForId } from '../utils/clubRoute'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { useMatches } from '../contexts/MatchesContext'
import { useDebates } from '../contexts/DebatesContext'
import { usePageSeo } from '../hooks/usePageSeo'
import { readPlayerSearchIndex } from '../data/playerSearchIndex'
import { ALL_CLUBS_CATALOG } from '../data/allClubsCatalog'
import { formatHubDayLabel } from '../utils/time'
import { cn } from '../utils/cn'
import { TF_FOCUS_VISIBLE } from '../theme/designSystem'
import { formatLineupRating, lineupRatingBackground } from '../utils/lineupPlayerRatingColor'
import { careerSpellLabel } from '../api/sportMonks/extractPlayerProfileFromSm'

function resolveTeamId(teamName?: string, hintId?: string): string | null {
  if (hintId && ALL_CLUBS_CATALOG.some((c) => c.id === hintId)) return hintId
  if (!teamName) return null
  const n = teamName.trim().toLowerCase()
  const hit = ALL_CLUBS_CATALOG.find(
    (c) => c.name.toLowerCase() === n || c.shortName.toLowerCase() === n || c.name.toLowerCase().includes(n),
  )
  return hit?.id ?? null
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
  if (/champions\s*league|\bucl\b|ligue des champions/.test(k)) return 'Ligue des champions'
  if (/europa\s*conference|conference\s*league|\buecl\b/.test(k)) return 'Ligue Europa Conférence'
  if (/europa\s*league|\buel\b/.test(k)) return 'Ligue Europa'
  if (/premier\s*league/.test(k)) return 'Premier League'
  if (/ligue\s*1/.test(k)) return 'Ligue 1'
  if (/la\s*liga|laliga/.test(k)) return 'La Liga'
  if (/serie\s*a/.test(k)) return 'Serie A'
  if (/bundesliga/.test(k)) return 'Bundesliga'
  return raw
}

export function PlayerPage() {
  const { playerId: raw } = useParams()
  const playerId = parsePlayerIdParam(raw)
  const { profile, loading, error } = useSportMonksPlayerProfile(playerId)
  const { toggleFavoritePlayer, isPlayerFavorite, maxFavoritePlayers, favoritePlayers } = useFanPreferences()
  const { matches } = useMatches()
  const { debates } = useDebates()

  const indexHit = useMemo(
    () => (playerId ? readPlayerSearchIndex().find((p) => p.playerId === playerId) : null),
    [playerId],
  )

  const teamId =
    resolveTeamId(profile?.currentTeam ?? indexHit?.teamName, indexHit?.teamId) ??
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

  const recent = (profile?.matches ?? []).slice(0, 20)
  const career = profile?.career ?? []
  const transfers = profile?.transfers ?? []
  const stats = (profile?.seasonStats ?? [])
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
  const teamName = profile?.currentTeam ?? indexHit?.teamName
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

  return (
    <div className="mx-auto w-full max-w-lg px-[var(--tf-page-gutter)] pb-8 pt-3">
      {loading && !profile && !indexHit ? (
        <p className="py-10 text-center text-sm font-semibold text-sky-200/80">Chargement de la fiche…</p>
      ) : null}
      {/* Erreur API seulement si aucune donnée locale / index — sinon on affiche le reste. */}
      {error && !profile && !indexHit ? (
        <p className="py-10 text-center text-sm font-semibold text-amber-200">
          Oups, réessaie dans un instant
        </p>
      ) : null}
      {error && (profile || indexHit) ? (
        <p className="mb-2 rounded-xl border border-amber-300/30 bg-amber-500/10 px-3 py-2 text-center text-[11px] font-semibold text-amber-100">
          Certaines infos live sont indisponibles — voici ce qu’on a.
        </p>
      ) : null}

      {profile || indexHit ? (
        <>
          <header className="rounded-2xl border border-white/12 bg-[#0a1c30] p-4">
            {teamName ? (
              <div className="mb-3 flex items-center gap-2">
                {teamLogo ? <img src={teamLogo} alt="" className="h-6 w-6 object-contain" /> : null}
                {teamId ? (
                  <Link
                    to={clubPathForId(teamId)}
                    className="text-sm font-black text-sky-100 underline-offset-2 hover:underline"
                  >
                    {teamName}
                  </Link>
                ) : (
                  <span className="text-sm font-black text-sky-100">{teamName}</span>
                )}
              </div>
            ) : null}

            <div className="flex items-start gap-3">
              {photo ? (
                <img
                  src={photo}
                  alt=""
                  className="h-20 w-20 rounded-full object-cover object-[center_top] ring-2 ring-white/20"
                />
              ) : (
                <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-white/10 text-2xl font-black text-white">
                  {displayName.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-black text-white">{displayName}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-sky-100/80">
                  {position ? <span>{position}</span> : null}
                  {profile?.age ? <span>{profile.age} ans</span> : null}
                  {number ? <span>n°{number}</span> : null}
                </p>
                {country ? (
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-sky-100/75">
                    {profile?.countryFlagUrl ? (
                      <img src={profile.countryFlagUrl} alt="" className="h-3 w-4 rounded-[2px] object-cover" />
                    ) : null}
                    <span>{country}</span>
                  </p>
                ) : null}
                {profile?.marketValueLabel ? (
                  <p className="mt-1.5 text-xs font-black text-emerald-200/90">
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
                    ? 'border-amber-300/50 bg-amber-400/15 text-amber-100'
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

            {nextMatch ? (
              <Link
                to={`/channel/${nextMatch.id}`}
                className="mt-2 flex w-full items-center justify-center rounded-xl bg-tf-cta px-3 py-2.5 text-sm font-black text-white"
              >
                Prochain match · Rejoindre la tribune
              </Link>
            ) : null}
          </header>

          {stats.length > 0 ? (
            <section className="mt-4">
              <h2 className="px-1 text-[10px] font-black uppercase tracking-[0.16em] text-sky-300/80">
                {profile?.seasonLabel ? `Saison · ${frCompetition(profile.seasonLabel) ?? profile.seasonLabel}` : 'Saison'}
              </h2>
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {stats.map((s) => (
                  <div key={s.key} className="rounded-xl border border-white/10 bg-[#0a1c30] px-1 py-2 text-center">
                    <p className="text-base font-black text-white">{s.value}</p>
                    <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wide text-sky-200/70">{s.label}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {career.length > 0 ? (
            <section className="mt-4">
              <h2 className="px-1 text-[10px] font-black uppercase tracking-[0.16em] text-sky-300/80">Carrière</h2>
              <ul className="mt-2 space-y-1.5">
                {career.map((spell) => (
                  <li
                    key={`${spell.team}-${spell.start ?? ''}-${spell.end ?? ''}`}
                    className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0a1c30] px-3 py-2"
                  >
                    {spell.logoUrl ? (
                      <img src={spell.logoUrl} alt="" className="h-7 w-7 shrink-0 object-contain" />
                    ) : (
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-black text-white">
                        {spell.team.slice(0, 1)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black text-white">{spell.team}</p>
                      <p className="text-[11px] font-semibold text-sky-100/75">
                        {careerSpellLabel(spell)}
                        {spell.matches != null ? ` · ${spell.matches} matchs` : ''}
                        {spell.goals != null ? ` · ${spell.goals} buts` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {transfers.length > 0 ? (
            <section className="mt-4">
              <h2 className="px-1 text-[10px] font-black uppercase tracking-[0.16em] text-sky-300/80">Transferts</h2>
              <ul className="mt-2 space-y-1.5">
                {transfers.map((t, i) => (
                  <li
                    key={`${t.date ?? ''}-${t.fromTeam ?? ''}-${t.toTeam ?? ''}-${i}`}
                    className="rounded-xl border border-white/10 bg-[#0a1c30] px-3 py-2"
                  >
                    <p className="text-[10px] font-bold text-sky-200/70">{t.date ?? 'Date inconnue'}</p>
                    <div className="mt-1 flex min-w-0 items-center gap-2 text-sm font-black text-white">
                      {t.fromLogoUrl ? <img src={t.fromLogoUrl} alt="" className="h-4 w-4 object-contain" /> : null}
                      <span className="min-w-0 truncate">{t.fromTeam ?? '—'}</span>
                      <span className="shrink-0 text-sky-300">→</span>
                      {t.toLogoUrl ? <img src={t.toLogoUrl} alt="" className="h-4 w-4 object-contain" /> : null}
                      <span className="min-w-0 truncate">{t.toTeam ?? '—'}</span>
                    </div>
                    {t.amountLabel ? (
                      <p className="mt-0.5 text-[11px] font-semibold text-emerald-200/85">{t.amountLabel}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {nextMatch ? (
            <section className="mt-4 rounded-2xl border border-white/12 bg-[#0a1c30] p-3">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-sky-300/80">Prochain match</p>
              <p className="mt-1 text-sm font-black text-white">
                {nextMatch.home.shortName} – {nextMatch.away.shortName}
              </p>
              <p className="text-xs font-semibold text-sky-100/75">{formatHubDayLabel(nextMatch.kickoffAt)}</p>
            </section>
          ) : null}

          {recent.length > 0 ? (
            <section className="mt-4">
              <h2 className="px-1 text-[10px] font-black uppercase tracking-[0.16em] text-sky-300/80">
                20 derniers matchs
              </h2>
              <ul className="mt-2 space-y-1.5">
                {recent.map((m) => {
                  const dateLabel =
                    m.kickoffAt && !Number.isNaN(Date.parse(m.kickoffAt))
                      ? formatHubDayLabel(m.kickoffAt)
                      : '—'
                  const venue = m.isHome ? 'Domicile' : 'Extérieur'
                  const comp = frCompetition(m.competition)
                  const line = [
                    m.goals > 0 ? `${m.goals} but${m.goals > 1 ? 's' : ''}` : null,
                    m.assists > 0 ? `${m.assists} passe${m.assists > 1 ? 's' : ''} D` : null,
                  ].filter(Boolean)
                  return (
                    <li
                      key={m.fixtureId}
                      className="rounded-xl border border-white/10 bg-[#0a1c30] px-3 py-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold text-sky-200/70">
                            {dateLabel}
                            {comp ? ` · ${comp}` : ''}
                          </p>
                          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm font-black text-white">
                            {m.competitionLogoUrl ? (
                              <img src={m.competitionLogoUrl} alt="" className="h-3.5 w-3.5 object-contain" />
                            ) : null}
                            {m.opponentLogoUrl ? (
                              <img src={m.opponentLogoUrl} alt="" className="h-4 w-4 object-contain" />
                            ) : null}
                            <span className="min-w-0 truncate">{m.opponent}</span>
                          </p>
                          <p className="mt-0.5 text-[11px] font-semibold text-sky-100/80">
                            {venue} · {m.scoreHome}-{m.scoreAway}
                            {m.absence === 'injured'
                              ? ' · 🩹 Blessé'
                              : m.absence === 'suspended'
                                ? ' · 🟥 Suspendu'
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
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}

          {citedDebates.length > 0 ? (
            <section className="mt-4">
              <h2 className="px-1 text-[10px] font-black uppercase tracking-[0.16em] text-sky-300/80">
                Débats
              </h2>
              <ul className="mt-2 space-y-1.5">
                {citedDebates.map((d) => (
                  <li key={d.id}>
                    <Link
                      to={`/debate/${d.id}`}
                      className="block rounded-xl border border-white/10 bg-[#0a1c30] px-3 py-2 text-sm font-bold text-white hover:border-sky-300/40"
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
    </div>
  )
}
