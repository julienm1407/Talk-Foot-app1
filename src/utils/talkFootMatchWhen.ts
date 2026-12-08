import {
  MATCH_DISPLAY_TIME_ZONE,
  addParisCalendarDays,
  formatKickoff,
  matchCalendarDayKeyParis,
  parisCalendarDayAfter,
} from './time'

/** Libellé de jour Talk Foot (jamais « AJD 07.12 »). */
export function talkFootDayChipLabel(dayKey: string, now = new Date()): string {
  const today = matchCalendarDayKeyParis(now)
  const yesterday = addParisCalendarDays(today, -1)
  const tomorrow = parisCalendarDayAfter(today)
  if (dayKey === yesterday) return 'Hier'
  if (dayKey === today) return 'Ce soir'
  if (dayKey === tomorrow) return 'Demain'
  const [y, m, d] = dayKey.split('-').map(Number)
  const anchor = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: MATCH_DISPLAY_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
  }).format(anchor)
}

/** « Mar. 8 déc. · 21:00 » */
export function talkFootKickoffLine(iso: string): string {
  const time = formatKickoff(iso)
  const day = new Intl.DateTimeFormat('fr-FR', {
    timeZone: MATCH_DISPLAY_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso))
  return `${day} · ${time}`
}

/** « Demain 21:00 » / « Ce soir 21:00 » */
export function talkFootCompKickoff(iso: string, now = new Date()): string {
  const day = talkFootDayChipLabel(matchCalendarDayKeyParis(iso), now)
  const time = formatKickoff(iso)
  return `${day} ${time}`
}

/** « Ce soir » / « Sam. 12 déc. » — jamais une heure seule. */
export function formatMatchDateLine(iso: string, now = new Date()): string {
  return talkFootDayChipLabel(matchCalendarDayKeyParis(iso), now)
}

/** Décembre 2026 → « 2026-27 ». */
export function footballSeasonLabel(now = new Date()): string {
  const y = now.getFullYear()
  const month = now.getMonth() + 1
  const start = month >= 7 ? y : y - 1
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`
}

/** « Dans 2 h 15 » — jamais « 25:00:26 ». Null si > 24 h ou déjà commencé. */
export function talkFootCountdown(iso: string, nowMs = Date.now()): string | null {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return null
  const ms = t - nowMs
  if (ms <= 0 || ms > 24 * 60 * 60 * 1000) return null
  const totalMin = Math.max(1, Math.round(ms / 60_000))
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h <= 0) return `Dans ${m} min`
  if (m === 0) return `Dans ${h} h`
  return `Dans ${h} h ${String(m).padStart(2, '0')}`
}
