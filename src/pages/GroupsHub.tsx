import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useSupporterGroups } from '../hooks/useSupporterGroups'
import { GroupCard } from '../components/group/GroupCard'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { sortGroupsByFanAffinity, getGroupAccess, filterDiscoverableGroups } from '../utils/groupAccess'
import { CreateGroupModal } from '../components/group/CreateGroupModal'
import { LeaveTribuneButton } from '../components/group/LeaveTribuneButton'
import { SectionIntro } from '../components/ui/SectionIntro'
import { cn } from '../utils/cn'
import { useAppearance } from '../contexts/AppearanceContext'
import {
  groupMatchesInterestTokens,
  normalizeHashtag,
  parseHashtagInput,
} from '../utils/groupHashtags'
import { getAllGroupsForClub } from '../utils/groupsForClubPage'
import { findTeamInAnyLeague } from '../data/allClubsCatalog'

type HubTab = 'mine' | 'discover'

export function GroupsHubPage() {
  const navigate = useNavigate()
  const {
    groups,
    createGroup,
    isJoined,
    leaveGroup,
    groupLimits,
    orphanJoinedGroupIds,
  } = useSupporterGroups()
  const {
    favoriteClubIds,
    favoriteLeagueId,
    hideRivalSalons,
  } = useFanPreferences()
  const [createOpen, setCreateOpen] = useState(false)
  const [interestFilter, setInterestFilter] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()

  const tabParam = searchParams.get('tab')
  const clubParam = searchParams.get('club')
  const createParam = searchParams.get('create')
  const activeTab: HubTab =
    tabParam === 'discover' || tabParam === 'mine'
      ? tabParam
      : clubParam
        ? 'discover'
        : 'mine'

  useEffect(() => {
    if (createParam !== '1') return
    setCreateOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('create')
    setSearchParams(next, { replace: true })
  }, [createParam, searchParams, setSearchParams])

  const setTab = (t: HubTab) => {
    if (t === 'mine') {
      setSearchParams({}, { replace: true })
    } else {
      setSearchParams(
        clubParam
          ? { tab: 'discover', club: clubParam }
          : { tab: 'discover' },
        { replace: true },
      )
    }
  }

  const accessPrefs = useMemo(
    () => ({
      favoriteClubIds,
      favoriteLeagueId,
      hideRivalSalons,
    }),
    [favoriteClubIds, favoriteLeagueId, hideRivalSalons],
  )

  const joinedIds = useMemo(() => {
    const ids = new Set<string>()
    for (const g of groups) {
      if (isJoined(g.id) || g.createdBy === 'me') ids.add(g.id)
    }
    return ids
  }, [groups, isJoined])

  const visibleDiscover = useMemo(
    () =>
      sortGroupsByFanAffinity(
        filterDiscoverableGroups(groups, accessPrefs, joinedIds),
        accessPrefs,
      ),
    [groups, accessPrefs, joinedIds],
  )

  /** Filtre « depuis page club » : mêmes groupes que le compteur de tribunes. */
  const discoverVisibleForContext = useMemo(() => {
    if (!clubParam) return visibleDiscover
    const forClub = getAllGroupsForClub(clubParam, groups)
    const idSet = new Set(forClub.map((g) => g.id))
    return visibleDiscover.filter((g) => idSet.has(g.id))
  }, [clubParam, groups, visibleDiscover])

  const focusClub = clubParam ? findTeamInAnyLeague(clubParam) : null

  const myGroups = useMemo(() => {
    const mine = groups.filter((g) => isJoined(g.id) || g.createdBy === 'me')
    return sortGroupsByFanAffinity(mine, accessPrefs)
  }, [groups, isJoined, accessPrefs])

  const discoverFiltered = useMemo(() => {
    const q = interestFilter.trim()
    const base = discoverVisibleForContext
    if (!q) return base
    const tokens = parseHashtagInput(q)
    const effective =
      tokens.length > 0
        ? tokens
        : (() => {
            const one = normalizeHashtag(q)
            return one ? [one] : []
          })()
    if (effective.length === 0) return base
    return base.filter((g) => groupMatchesInterestTokens(g, effective))
  }, [discoverVisibleForContext, interestFilter])

  const discoverListCount = clubParam ? discoverVisibleForContext.length : visibleDiscover.length

  const { appearance } = useAppearance()
  const L = appearance === 'light'

  const atJoinLimit =
    groupLimits.maxJoined != null && groupLimits.joined >= groupLimits.maxJoined

  const tabBtn = (t: HubTab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(t)}
      className={cn(
        'tf-interactive-press min-h-11 flex-1 rounded-2xl px-4 py-2.5 text-center text-xs font-black sm:min-h-0 sm:flex-none sm:px-6 sm:text-sm',
        activeTab === t
          ? 'bg-indigo-600 text-white shadow-sm ring-1 ring-violet-400/45'
          : L
            ? 'border border-tf-dark/25 bg-white text-tf-dark hover:bg-violet-50 hover:text-tf-dark'
            : 'border border-white/15 bg-white/[0.06] text-sky-100 hover:bg-white/12 hover:text-white',
      )}
    >
      {label}
    </button>
  )

  return (
    <div className="space-y-6">
      <SectionIntro
        section="groups"
        titleAs="h1"
        uppercaseTitle={false}
        eyebrow="Entre potes"
        title="Salons privés"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <Link
              to="/debates"
              className={cn(
                'tf-interactive-press inline-flex min-h-11 items-center justify-center rounded-3xl border-2 px-4 text-xs font-black shadow-sm sm:px-5 sm:text-sm',
                L
                  ? 'border-violet-300/55 bg-violet-50/90 text-tf-dark hover:bg-violet-100'
                  : 'border-violet-300/35 bg-violet-500/15 text-violet-100 hover:bg-violet-500/25',
              )}
            >
              💬 Débats
            </Link>
            <Button
              variant="primary"
              className="tf-interactive-press shrink-0 rounded-3xl px-5"
              onClick={() => setCreateOpen(true)}
            >
              ➕ Créer un salon privé
            </Button>
          </div>
        }
      />

      <div
        className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
        role="tablist"
        aria-label="Mes salons privés ou découverte"
      >
        {tabBtn('mine', `Mes salons privés${myGroups.length ? ` (${myGroups.length})` : ''}`)}
        {tabBtn(
          'discover',
          `Tous les salons privés${discoverListCount ? ` (${discoverListCount})` : ''}`,
        )}
      </div>

      {activeTab === 'mine' ? (
        <section aria-labelledby="hub-mine-heading" className="space-y-4">
          <h2 id="hub-mine-heading" className="sr-only">
            Mes salons privés
          </h2>
          {groupLimits.maxJoined != null ? (
            <div
              className={cn(
                'rounded-2xl border px-4 py-3 sm:px-5',
                atJoinLimit
                  ? 'border-amber-300/55 bg-amber-50/95'
                  : L
                    ? 'border-slate-200/80 bg-slate-50/90'
                    : 'border-white/12 bg-white/[0.05]',
              )}
            >
              <p className={cn('text-sm font-black', atJoinLimit || L ? 'text-tf-dark' : 'text-white')}>
                {groupLimits.joined}/{groupLimits.maxJoined} salons privés utilisés
              </p>
              {atJoinLimit ? (
                <p className="mt-1 text-xs font-semibold leading-relaxed text-amber-900/85">
                  Libère une place avec <strong className="font-black">Quitter le salon privé</strong> (y compris salons
                  masqués ou fantômes ci-dessous).
                </p>
              ) : (
                <p className={cn('mt-1 text-xs font-semibold leading-relaxed', L ? 'text-tf-grey' : 'text-sky-100/75')}>
                  Tu peux encore rejoindre {groupLimits.maxJoined - groupLimits.joined} salon
                  {groupLimits.maxJoined - groupLimits.joined > 1 ? 's privés' : ' privé'}.
                </p>
              )}
            </div>
          ) : null}
          {orphanJoinedGroupIds.length > 0 ? (
            <Card className="space-y-2 border-amber-200/80 bg-amber-50/80 p-4 sm:p-5" elevation="soft">
              <p className="text-sm font-black text-amber-950">
                {orphanJoinedGroupIds.length} adhésion
                {orphanJoinedGroupIds.length > 1 ? 's' : ''} fantôme
                {orphanJoinedGroupIds.length > 1 ? 's' : ''}
              </p>
              <p className="text-xs font-semibold leading-relaxed text-amber-900/85">
                Ces anciens salons privés comptent encore dans ton plafond sans apparaître dans la liste.
              </p>
              {orphanJoinedGroupIds.map((id) => (
                <LeaveTribuneButton
                  key={id}
                  groupName="cet ancien salon privé"
                  onLeave={() => leaveGroup(id)}
                />
              ))}
            </Card>
          ) : null}
          {myGroups.length === 0 ? (
            <Card className="p-8 text-center" elevation="soft">
              <p className="text-4xl" aria-hidden>
                👥
              </p>
              <p className={cn('mt-3 font-display text-lg font-black', L ? 'text-tf-dark' : 'text-white')}>
                Aucun salon privé pour l’instant
              </p>
              <p className={cn('mx-auto mt-2 max-w-md text-sm font-semibold', L ? 'text-tf-grey' : 'text-sky-100/80')}>
                Ouvre un salon depuis <strong className={L ? 'text-tf-dark' : 'text-white'}>Tous les salons privés</strong>, puis utilise{' '}
                <strong className={L ? 'text-tf-dark' : 'text-white'}>Rejoindre ce salon privé</strong> pour l’ajouter à{' '}
                <strong className={L ? 'text-tf-dark' : 'text-white'}>Mes salons privés</strong>. Tu peux aussi en créer un.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button variant="primary" className="rounded-2xl" onClick={() => setTab('discover')}>
                  Parcourir les salons privés
                </Button>
                <Button variant="soft" className="rounded-2xl" onClick={() => setCreateOpen(true)}>
                  Créer un salon privé
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="space-y-3 p-4 sm:p-5" elevation="soft">
              {myGroups.map((g) => (
                <div key={g.id} className="space-y-2">
                  <Link
                    to={`/group/${g.id}`}
                    className="group block tf-card-hover rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20"
                    aria-label={`Ouvrir le salon privé ${g.name}`}
                  >
                    <GroupCard
                      group={g}
                      accessLevel={getGroupAccess(g, accessPrefs)}
                      member={isJoined(g.id) || g.createdBy === 'me'}
                    />
                  </Link>
                  {isJoined(g.id) && g.createdBy !== 'me' ? (
                    <>
                      {getGroupAccess(g, accessPrefs) === 'hidden' ? (
                        <p className="px-1 text-[11px] font-bold text-amber-800">
                          Salon privé masqué (rival) — compte dans ton plafond
                        </p>
                      ) : null}
                      <LeaveTribuneButton groupName={g.name} onLeave={() => leaveGroup(g.id)} />
                    </>
                  ) : null}
                </div>
              ))}
            </Card>
          )}
        </section>
      ) : (
        <section aria-labelledby="hub-discover-heading" className="space-y-4">
          <h2 id="hub-discover-heading" className="sr-only">
            Tous les salons privés
          </h2>
          {clubParam && focusClub ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-400/30 bg-violet-500/10 px-4 py-3 sm:px-5">
              <p className="text-sm font-bold text-tf-dark">
                Salons privés rattachés à <span className="text-violet-800">{focusClub.shortName}</span>
              </p>
              <button
                type="button"
                onClick={() => setSearchParams({ tab: 'discover' }, { replace: true })}
                className="shrink-0 rounded-xl border border-violet-300/50 bg-white/80 px-3 py-1.5 text-xs font-black text-violet-900 transition hover:bg-violet-50"
              >
                Tous les clubs
              </button>
            </div>
          ) : null}
          <Card className="p-4 sm:p-5" elevation="soft">
            <label
              htmlFor="hub-interest-filter"
              className="text-xs font-black uppercase tracking-wide text-tf-grey"
            >
              Centres d’intérêt
            </label>
            <Input
              id="hub-interest-filter"
              value={interestFilter}
              onChange={(e) => setInterestFilter(e.target.value)}
              placeholder="Ex : psg, ligue1, pronos…"
              className="mt-2 rounded-2xl"
            />
            <p className="mt-2 text-xs font-semibold text-tf-grey">
              Tape un ou plusieurs mots-clés. Les salons privés créés par d’autres supporters apparaissent ici.
            </p>
          </Card>
          <Card className="space-y-3 p-4 sm:p-5" elevation="soft">
            {interestFilter.trim() && discoverFiltered.length === 0 ? (
              <p className="py-6 text-center text-sm font-semibold text-tf-grey">
                Aucun salon privé ne correspond à « {interestFilter.trim()} ». Essaie un autre hashtag
                ou efface la recherche.
              </p>
            ) : null}
            {discoverFiltered.map((g) => (
              <Link
                key={g.id}
                to={`/group/${g.id}`}
                className="group block tf-card-hover rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20"
                aria-label={`Ouvrir le salon privé ${g.name}`}
              >
                <GroupCard
                  group={g}
                  accessLevel={getGroupAccess(g, accessPrefs)}
                  member={isJoined(g.id) || g.createdBy === 'me'}
                />
              </Link>
            ))}
          </Card>
        </section>
      )}

      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultClubId={clubParam ?? ''}
        onCreate={async (payload) => {
          const r = await createGroup(payload)
          if (!r.ok) return r
          navigate(`/group/${r.group.id}`)
          return { ok: true as const }
        }}
      />
    </div>
  )
}
