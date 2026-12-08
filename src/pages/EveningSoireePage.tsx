import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Match } from '../types/match'
import type { Message, User } from '../types/chat'
import { useAppearance } from '../contexts/AppearanceContext'
import { useAuth } from '../contexts/AuthContext'
import { useFanPreferences } from '../contexts/FanPreferencesContext'
import { useMatches } from '../contexts/MatchesContext'
import { CompetitionMark } from '../components/brand/CompetitionMark'
import { MatchTeamCrest } from '../components/brand/MatchTeamCrest'
import { CalendarMatchRow } from '../components/match/CalendarMatchRow'
import { GuestChatPseudoModal } from '../components/channel/GuestChatPseudoModal'
import { MessageComposer } from '../components/channel/MessageComposer'
import { MessageList } from '../components/channel/MessageList'
import { MobileChatComposerDock } from '../components/channel/MobileChatComposerDock'
import { useAutoScroll } from '../hooks/useAutoScroll'
import { useChatSendGuard } from '../hooks/useChatSendGuard'
import { useLiveMatchChatSync } from '../hooks/useLiveMatchChatSync'
import { useLiveMatchSalonStats } from '../hooks/useLiveMatchSalonStats'
import { useProfile } from '../hooks/useProfile'
import { useSubscription } from '../hooks/useSubscription'
import { useTalkFootChatActorId } from '../hooks/useTalkFootChatActorId'
import { useTalkFootCloudSession } from '../hooks/useTalkFootCloudSession'
import { useTribunePolls } from '../hooks/useTribunePolls'
import { postOfficialTribune } from '../lib/supabase/tribunePolls'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import { cn } from '../utils/cn'
import { readGuestChatPseudo, writeGuestChatPseudo } from '../utils/guestChatPseudo'
import { hubTeamLabel } from '../utils/teamCardLabel'
import { formatSocialCount } from '../utils/socialCountDisplay'
import { formatKickoff, formatLiveMatchClock, MATCH_DISPLAY_TIME_ZONE } from '../utils/time'
import {
  emptyTalkFootMultiplex,
  resolveTalkFootMultiplex,
  type TalkFootMultiplex,
} from '../utils/talkFootMatchOfTheDay'
import { MODERATION_REFUSED_MESSAGE_FR, validateOutgoingChatPayload } from '../utils/bannedWords'

const MAX_MESSAGES = 2000

function soireeDateLabel(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number)
  const anchor = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
  const raw = new Intl.DateTimeFormat('fr-FR', {
    timeZone: MATCH_DISPLAY_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(anchor)
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

function competitionMatches(mux: TalkFootMultiplex): Match[] {
  return mux.matches.filter((m) => m.competition.id === mux.competitionId)
}

function groupByKickoffTime(matches: Match[]): { time: string; matches: Match[] }[] {
  const map = new Map<string, Match[]>()
  const sorted = [...matches].sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
  for (const m of sorted) {
    const time = formatKickoff(m.kickoffAt)
    const list = map.get(time) ?? []
    list.push(m)
    map.set(time, list)
  }
  return [...map.entries()].map(([time, list]) => ({ time, matches: list }))
}

export function EveningSoireePage({ matchId }: { matchId: string }) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const { matches } = useMatches()
  const { favoriteClubIds } = useFanPreferences()
  const mux = useMemo(
    () => resolveTalkFootMultiplex(matches, matchId) ?? emptyTalkFootMultiplex(matchId),
    [matches, matchId],
  )
  const nightMatches = useMemo(() => (mux ? competitionMatches(mux) : []), [mux])
  const [tab, setTab] = useState<'tribune' | 'matchs'>('tribune')
  const [blinkId, setBlinkId] = useState<string | null>(null)
  const stats = useLiveMatchSalonStats(matchId)
  const nLabel = formatSocialCount(stats?.participantsCount ?? 0) || String(stats?.participantsCount ?? 0)

  useEveningGoalAlerts(matchId, nightMatches, setBlinkId)

  if (!mux) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p className="text-sm font-bold text-sky-100">Soirée introuvable.</p>
      </div>
    )
  }

  return (
    <div className="tf-channel-live relative flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-[#03172a] max-md:h-full">
      <header className="relative z-10 shrink-0 rounded-xl border border-[#2f5f8f] bg-[#0b2440] p-3">
        <div className="flex items-start gap-2.5">
          <CompetitionMark competitionId={mux.competitionId} size={40} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-lg font-black leading-tight text-white">{mux.title}</h1>
            <p className="mt-0.5 text-[12px] font-bold text-sky-200/85">{soireeDateLabel(mux.dayKey)}</p>
            <p className="mt-1 text-[12px] font-semibold leading-snug text-sky-100/80">
              Tous les matchs de la soirée, une seule tribune. {nLabel} supporters présents.
            </p>
          </div>
        </div>
      </header>

      <nav className="relative z-10 mt-2 grid grid-cols-2 gap-0.5 rounded-xl border border-white/12 bg-[#082038]/90 p-0.5">
        {(
          [
            ['tribune', 'Tribune'],
            ['matchs', 'Matchs'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'min-h-10 rounded-lg text-[12px] font-black uppercase tracking-wide',
              tab === id ? 'bg-tf-cta text-white' : 'text-sky-100/75',
            )}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'tribune' ? (
        <div className="relative z-10 mt-2 flex min-h-0 flex-1 flex-col overflow-hidden">
          <EveningScoreTicker matches={nightMatches} blinkId={blinkId} />
          <EveningSoireeChat matchId={matchId} light={L} />
        </div>
      ) : (
        <div className="relative z-10 mt-2 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-4">
          {nightMatches.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm font-bold text-sky-100/80">
              Les matchs de la soirée arrivent.
            </p>
          ) : (
            groupByKickoffTime(nightMatches).map((g) => (
              <section key={g.time} className="space-y-2">
                <h2 className="px-0.5 text-[13px] font-black tabular-nums text-white">{g.time}</h2>
                {g.matches.map((m) => (
                  <CalendarMatchRow
                    key={m.id}
                    match={m}
                    favoriteClubIds={favoriteClubIds}
                    showCompMeta={false}
                  />
                ))}
              </section>
            ))
          )}
        </div>
      )}
    </div>
  )
}

function EveningScoreTicker({ matches, blinkId }: { matches: Match[]; blinkId: string | null }) {
  if (!matches.length) return null
  return (
    <div
      className="mb-2 flex shrink-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden"
      role="list"
      aria-label="Scores de la soirée"
    >
      {matches.map((m) => {
        const live = m.status === 'live'
        const started = live || m.status === 'finished'
        const minute =
          formatLiveMatchClock(m.minute, m.liveClockPaused, m.liveInSecondHalf) || (live ? 'Live' : '')
        return (
          <Link
            key={m.id}
            to={`/channel/${m.id}`}
            role="listitem"
            className={cn(
              'flex w-[7.6rem] shrink-0 flex-col items-center gap-1 rounded-xl border px-2 py-1.5',
              'border-white/14 bg-[#082038]',
              blinkId === m.id && 'tf-soiree-score-blink',
            )}
          >
            <span className="flex w-full items-center justify-between gap-1">
              <MatchTeamCrest team={m.home} competitionId={m.competition.id} size={22} clickable={false} />
              <span className="text-[15px] font-black tabular-nums text-white">
                {started ? `${m.score?.home ?? 0}–${m.score?.away ?? 0}` : formatKickoff(m.kickoffAt)}
              </span>
              <MatchTeamCrest team={m.away} competitionId={m.competition.id} size={22} clickable={false} />
            </span>
            {live && minute ? (
              <span className="text-[11px] font-black tabular-nums text-rose-500">{minute}</span>
            ) : (
              <span className="truncate text-[10px] font-bold text-sky-200/75">
                {hubTeamLabel(m.home)} – {hubTeamLabel(m.away)}
              </span>
            )}
          </Link>
        )
      })}
    </div>
  )
}

function useEveningGoalAlerts(
  muxId: string,
  nightMatches: Match[],
  setBlinkId: (id: string | null) => void,
) {
  const prev = useRef<Record<string, { home: number; away: number }>>({})
  const primed = useRef(false)

  useEffect(() => {
    primed.current = false
    prev.current = {}
  }, [muxId])

  useEffect(() => {
    if (!nightMatches.length) return
    if (!primed.current) {
      for (const m of nightMatches) {
        prev.current[m.id] = { home: m.score?.home ?? 0, away: m.score?.away ?? 0 }
      }
      primed.current = true
      return
    }
    for (const m of nightMatches) {
      const before = prev.current[m.id] ?? { home: 0, away: 0 }
      const home = m.score?.home ?? 0
      const away = m.score?.away ?? 0
      if (home > before.home || away > before.away) {
        const hName = hubTeamLabel(m.home)
        const aName = hubTeamLabel(m.away)
        const min = typeof m.minute === 'number' ? m.minute : null
        const body = `⚽ BUT ! ${hName} ${home}-${away} ${aName}${min != null ? ` (${min}')` : ''}`
        void postOfficialTribune(muxId, body, min, `mux-goal:${m.id}:${home}-${away}`)
        setBlinkId(m.id)
        window.setTimeout(() => setBlinkId(null), 3000)
      }
      prev.current[m.id] = { home, away }
    }
  }, [muxId, nightMatches, setBlinkId])
}

function EveningSoireeChat({ matchId, light }: { matchId: string; light: boolean }) {
  const { user: authUser } = useAuth()
  const chatActorId = useTalkFootChatActorId()
  const { ensureCloudSession } = useTalkFootCloudSession()
  const { profile: selfProfile } = useProfile()
  const { tier } = useSubscription()
  const { check: checkChatSend, recordSend: recordChatSend } = useChatSendGuard()
  const selfChatUserId = chatActorId ?? authUser?.id ?? 'me'
  const guestChatWriter = !authUser?.id || Boolean(authUser.isAnonymous)
  const [guestPseudo, setGuestPseudo] = useState(() => readGuestChatPseudo())
  const [guestPseudoOpen, setGuestPseudoOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [hint, setHint] = useState<string | null>(null)
  const { officialPosts } = useTribunePolls(matchId, null)

  const { publishMessage, editMessage, deleteMessage } = useLiveMatchChatSync({
    matchId,
    enabled: Boolean(matchId) && isSupabaseConfigured(),
    getChatSession: async () => ensureCloudSession(),
    onReset: () => setMessages([]),
    onRemoteDeleted: (ids) => {
      const gone = new Set(ids)
      setMessages((prev) => prev.filter((m) => !gone.has(m.id)))
    },
    onRemoteMessages: (incoming) => {
      setMessages((prev) => {
        const byId = new Map(prev.map((m) => [m.id, m]))
        for (const m of incoming) byId.set(m.id, m)
        return Array.from(byId.values())
          .sort((a, b) => a.createdAt - b.createdAt)
          .slice(-MAX_MESSAGES)
      })
    },
  })

  const officialAsMessages = useMemo<Message[]>(
    () =>
      officialPosts.map((p) => ({
        id: `off-${p.id}`,
        matchId,
        userId: 'talk-foot-official',
        text: p.body,
        createdAt: Date.parse(p.createdAt) || Date.now(),
        authorDisplayName: 'Talk Foot',
      })),
    [officialPosts, matchId],
  )

  const feed = useMemo(
    () =>
      [...messages, ...officialAsMessages]
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
        .slice(-MAX_MESSAGES),
    [messages, officialAsMessages],
  )

  const feedRef = useAutoScroll<HTMLDivElement>([feed.length, feed.at(-1)?.id])

  const usersById = useMemo<Record<string, User>>(() => {
    const base: Record<string, User> = {
      'talk-foot-official': {
        id: 'talk-foot-official',
        username: 'Talk Foot',
        avatarSeed: 'talk-foot',
        accent: 'amber',
        isTalkFootBot: true,
      },
    }
    if (authUser) {
      const me: User = {
        id: authUser.id,
        username: guestChatWriter ? guestPseudo || 'Invité' : authUser.displayName || 'Toi',
        avatarSeed: authUser.displayName || 'me',
        accent: 'emerald',
        modularAvatar: selfProfile.modularAvatar,
        subscriptionTier: tier,
      }
      base[authUser.id] = me
      base.me = { ...me, id: 'me' }
      if (chatActorId) base[chatActorId] = { ...me, id: chatActorId }
    }
    for (const m of feed) {
      if (!base[m.userId]) {
        base[m.userId] = {
          id: m.userId,
          username: m.authorDisplayName || 'Supporteur',
          avatarSeed: m.userId,
          accent: 'violet',
        }
      }
    }
    return base
  }, [authUser, chatActorId, feed, guestChatWriter, guestPseudo, selfProfile.modularAvatar, tier])

  const onSend = useCallback(
    async (text: string) => {
      if (guestChatWriter && !guestPseudo) {
        setGuestPseudoOpen(true)
        return
      }
      const gate = checkChatSend()
      if (!gate.ok) {
        setHint(gate.reason ?? 'Limite de messages atteinte.')
        return
      }
      if (!validateOutgoingChatPayload({ text }).ok) {
        setHint(MODERATION_REFUSED_MESSAGE_FR)
        return
      }
      recordChatSend()
      setHint(null)
      const r = await publishMessage({
        matchId,
        text,
        userId: selfChatUserId,
        displayName: guestChatWriter ? guestPseudo ?? undefined : authUser?.displayName,
        clerkActorKey: guestChatWriter ? undefined : authUser?.id,
      })
      if (r.ok) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === r.message.id)) return prev
          return [...prev, r.message].sort((a, b) => a.createdAt - b.createdAt).slice(-MAX_MESSAGES)
        })
        return
      }
      setHint(r.error === 'moderation' ? MODERATION_REFUSED_MESSAGE_FR : 'Message non envoyé.')
    },
    [
      authUser?.displayName,
      authUser?.id,
      checkChatSend,
      guestChatWriter,
      guestPseudo,
      matchId,
      publishMessage,
      recordChatSend,
      selfChatUserId,
    ],
  )

  return (
    <>
      <div
        ref={feedRef}
        className={cn(
          'tf-chat-scroll min-h-0 flex-1 overflow-y-auto rounded-xl p-2',
          light ? 'bg-white' : 'bg-[#071525]',
        )}
        role="log"
        aria-label="Chat de la soirée"
      >
        {feed.length === 0 ? (
          <p className="px-2 py-8 text-center text-sm font-semibold text-sky-200/80">
            Le salon de la soirée est ouvert — écris le premier message.
          </p>
        ) : (
          <MessageList
            messages={feed}
            usersById={usersById}
            selfUserId={selfChatUserId}
            selfChatActorId={chatActorId}
            selfClerkUserId={authUser?.id}
            salonTone={light ? 'light' : 'dark'}
            onEditOwn={async (id, text) => {
              const r = await editMessage(id, text)
              if (!r.ok) return r.error === 'moderation' ? 'moderation' : 'error'
              setMessages((prev) => prev.map((m) => (m.id === id ? r.message : m)))
              return 'ok'
            }}
            onDeleteOwn={async (id) => {
              const r = await deleteMessage(id)
              if (!r.ok) return false
              setMessages((prev) => prev.filter((m) => m.id !== id))
              return true
            }}
          />
        )}
      </div>
      <MobileChatComposerDock
        variant="channel"
        className={cn(
          light
            ? 'border-slate-200/90 bg-white/95'
            : 'border-[#3a6690]/80 bg-[#0b2440]/96',
          'backdrop-blur-sm',
        )}
        ariaLabel="Écrire un message"
      >
        {hint ? <p className="mb-1.5 text-[11px] font-semibold text-rose-300">{hint}</p> : null}
        <MessageComposer
          onSend={(text) => void onSend(text)}
          placeholder="Écrire un message…"
          richMedia={false}
        />
      </MobileChatComposerDock>
      <GuestChatPseudoModal
        open={guestPseudoOpen}
        onClose={() => setGuestPseudoOpen(false)}
        onConfirm={(raw) => {
          const saved = writeGuestChatPseudo(raw)
          if (saved) setGuestPseudo(saved)
          setGuestPseudoOpen(false)
        }}
      />
    </>
  )
}
