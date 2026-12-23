import { TALKFOOT_LOGO_URL } from '../layout/LogoMark'
import { MIN_COMMUNITY_VOTES, votePercents, type PronoSharePayload } from './pronoSharePayload'
import { loadQrCodeImage } from './qrCodeImage'

export const SHARE_STORY_WIDTH = 1080
export const SHARE_STORY_HEIGHT = 1920
export const SHARE_OG_WIDTH = 1200
export const SHARE_OG_HEIGHT = 630

const NAVY = '#071a32'
const RED = '#ff3b3b'
const GREEN = '#00b894'
const WHITE = '#ffffff'
const MUTED = '#8fb4d6'
const CTA = '#e11d2e'

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function fillRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
}

function loadImage(src: string, timeoutMs: number, cors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    let done = false
    const finish = (value: HTMLImageElement | null) => {
      if (done) return
      done = true
      resolve(value)
    }
    const t = window.setTimeout(() => finish(null), timeoutMs)
    if (cors) img.crossOrigin = 'anonymous'
    img.onload = () => {
      window.clearTimeout(t)
      finish(img)
    }
    img.onerror = () => {
      window.clearTimeout(t)
      finish(null)
    }
    img.src = src
  })
}

function isSameOrigin(src: string): boolean {
  try {
    if (src.startsWith('/') || src.startsWith('data:') || src.startsWith('blob:')) return true
    return new URL(src, window.location.href).origin === window.location.origin
  } catch {
    return false
  }
}

async function safeLogo(src: string | null | undefined): Promise<HTMLImageElement | null> {
  const u = src?.trim()
  if (!u) return null
  const same = isSameOrigin(u)
  return loadImage(u, same ? 1200 : 800, !same)
}

function drawContained(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, size: number) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const scale = Math.min(size / iw, size / ih)
  ctx.drawImage(img, cx - (iw * scale) / 2, cy - (ih * scale) / 2, iw * scale, ih * scale)
}

async function waitFonts() {
  try {
    await document.fonts.load('400 160px "Bebas Neue"')
    await document.fonts.load('800 32px Manrope')
    await document.fonts.ready
  } catch {
    /* ignore */
  }
}

function drawStripes(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.045)'
  ctx.lineWidth = 18
  for (let x = -h; x < w + h; x += 46) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + h, h)
    ctx.stroke()
  }
  ctx.restore()
}

function drawSplitCrest(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  color: string,
  second: string,
  label: string,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = WHITE
  ctx.fill()
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r - 8, 0, Math.PI * 2)
  ctx.clip()
  if (img) {
    ctx.fillStyle = WHITE
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
    drawContained(ctx, img, cx, cy, (r - 10) * 2)
  } else {
    ctx.fillStyle = color || '#1d4ed8'
    ctx.fillRect(cx - r, cy - r, r, r * 2)
    ctx.fillStyle = second || RED
    ctx.fillRect(cx, cy - r, r, r * 2)
    ctx.fillStyle = WHITE
    ctx.font = '800 42px Manrope, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((label.trim().slice(0, 3) || '?').toUpperCase(), cx, cy + 2)
  }
  ctx.restore()
}

function drawQrWithLogo(
  ctx: CanvasRenderingContext2D,
  qr: HTMLImageElement | null,
  logo: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
) {
  fillRound(ctx, x - 10, y - 10, size + 20, size + 20, 18, WHITE)
  if (qr) {
    ctx.drawImage(qr, x, y, size, size)
  } else {
    ctx.fillStyle = '#111'
    ctx.font = '700 22px Manrope, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('talk-foot.com', x + size / 2, y + size / 2)
  }
  const hole = Math.round(size * 0.28)
  fillRound(ctx, x + (size - hole) / 2, y + (size - hole) / 2, hole, hole, 10, WHITE)
  if (logo) {
    drawContained(ctx, logo, x + size / 2, y + size / 2, hole - 8)
  }
}

function ctaCopy(payload: PronoSharePayload): { title: string; sub: string } {
  if (payload.state === 'won') {
    return {
      title: 'TU FAIS\nMIEUX ?\nPROUVE-LE.',
      sub: 'Gratuit · pronos entre supporters · tribune\nen direct pendant le match',
    }
  }
  if (payload.state === 'lost') {
    return {
      title: 'REVANCHE ?\nFAIS\nMIEUX.',
      sub: 'Gratuit · pronos entre supporters · tribune\nen direct pendant le match',
    }
  }
  return {
    title: 'T’ES\nD’ACCORD ?\nFAIS TON PRONO.',
    sub: 'Gratuit · pronos entre supporters · tribune\nen direct pendant le match',
  }
}

function badgeFor(payload: PronoSharePayload): { label: string; color: string } {
  if (payload.state === 'won') return { label: 'PRONO GAGNÉ', color: GREEN }
  if (payload.state === 'lost') return { label: 'REVANCHE ?', color: '#334155' }
  return { label: 'MON PRONO', color: RED }
}

export type RenderedShareCards = {
  story: Blob
  og: Blob
}

export async function renderPronoShareCards(payload: PronoSharePayload, shareUrl: string): Promise<RenderedShareCards> {
  await waitFonts()
  const [brand, homeLogo, awayLogo, qr] = await Promise.all([
    loadImage(TALKFOOT_LOGO_URL, 1200, false),
    safeLogo(payload.homeLogoUrl),
    safeLogo(payload.awayLogoUrl),
    loadQrCodeImage(shareUrl, 420),
  ])

  const story = await renderStory(payload, shareUrl, brand, homeLogo, awayLogo, qr)
  const og = await renderOg(payload, shareUrl, brand, homeLogo, awayLogo, qr)
  return { story, og }
}

async function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
  if (!blob) throw new Error('png')
  return blob
}

/** Réduit la police jusqu’à ce que le texte tienne dans maxW. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, family: string, weight = '400') {
  let px = size
  ctx.font = `${weight} ${px}px ${family}`
  while (px > 24 && ctx.measureText(text).width > maxW) {
    px -= 4
    ctx.font = `${weight} ${px}px ${family}`
  }
  return px
}

function storyTheme(state: PronoSharePayload['state']) {
  if (state === 'won') return { top: '#0f4a3a', mid: '#06231f', accent: '#19e38e', pill: '#19c37d', pillText: '#03241a' }
  if (state === 'lost') return { top: '#1e293b', mid: '#0b1220', accent: '#94a3b8', pill: '#334155', pillText: WHITE }
  return { top: '#123a70', mid: '#071a36', accent: '#ff5a5a', pill: RED, pillText: WHITE }
}

async function renderStory(
  payload: PronoSharePayload,
  shareUrl: string,
  brand: HTMLImageElement | null,
  homeLogo: HTMLImageElement | null,
  awayLogo: HTMLImageElement | null,
  qr: HTMLImageElement | null,
): Promise<Blob> {
  const W = SHARE_STORY_WIDTH
  const H = SHARE_STORY_HEIGHT
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const theme = storyTheme(payload.state)
  const display = '"Bebas Neue", Impact, sans-serif'
  const body = 'Manrope, system-ui, sans-serif'

  // Fond : dégradé radial + rayons
  const bg = ctx.createRadialGradient(W / 2, 700, 60, W / 2, 760, 1300)
  bg.addColorStop(0, theme.top)
  bg.addColorStop(0.5, theme.mid)
  bg.addColorStop(1, '#03070f')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(W / 2, 760)
  ctx.fillStyle = 'rgba(255,255,255,0.035)'
  for (let i = 0; i < 24; i++) {
    ctx.rotate((Math.PI * 2) / 24)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-60, -1400)
    ctx.lineTo(60, -1400)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  if (payload.state === 'won') {
    const colors = ['#19e38e', '#ffd31a', '#ffffff', '#ff3b3b', '#3aa0ff']
    let seed = 7
    const rnd = () => {
      seed = (seed * 9301 + 49297) % 233280
      return seed / 233280
    }
    for (let i = 0; i < 46; i++) {
      const x = rnd() * W
      const y = rnd() * 1150
      if ((y > 250 && y < 620 && x > 60 && x < 1020) || (y > 630 && y < 1180 && x > 200 && x < 1000)) continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rnd() * Math.PI)
      ctx.globalAlpha = 0.5 + rnd() * 0.5
      ctx.fillStyle = colors[i % colors.length]!
      ctx.fillRect(-7, -12, 12 + rnd() * 12, 18 + rnd() * 18)
      ctx.restore()
    }
  }

  // Haut : logo + pastille d’état (une seule mention)
  fillRound(ctx, 60, 64, 170, 84, 20, WHITE)
  if (brand) drawContained(ctx, brand, 145, 106, 76)
  const pill =
    payload.state === 'won' ? 'PRONO GAGNANT ✓' : payload.state === 'lost' ? 'PRONO RATÉ' : 'MON PRONO'
  ctx.font = `900 28px ${body}`
  const pw = ctx.measureText(pill).width + 56
  fillRound(ctx, W - 60 - pw, 76, pw, 60, 30, theme.pill)
  ctx.fillStyle = theme.pillText
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(pill, W - 60 - pw / 2, 107)

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(200,235,220,0.85)'
  ctx.font = `800 30px ${body}`
  ctx.fillText(`${payload.competition.toUpperCase()}`, W / 2, 222)

  // Bloc match
  fillRound(ctx, 60, 268, W - 120, 330, 40, 'rgba(0,0,0,0.35)')
  drawSplitCrest(ctx, homeLogo, payload.homeColor, payload.homeColor, payload.home, 245, 395, 86)
  drawSplitCrest(ctx, awayLogo, payload.awayColor, RED, payload.away, W - 245, 395, 86)
  ctx.fillStyle = WHITE
  for (const [name, cx] of [
    [payload.home, 245],
    [payload.away, W - 245],
  ] as const) {
    fitFont(ctx, name.toUpperCase(), 300, 46, display)
    ctx.fillText(name.toUpperCase(), cx, 540)
  }
  const scoreTxt = payload.state !== 'open' && payload.wonScore ? payload.wonScore.replace(/^.*?(\d+)-(\d+).*$/, '$1 – $2') : 'VS'
  fitFont(ctx, scoreTxt, 290, scoreTxt === 'VS' ? 90 : 150, display)
  ctx.fillText(scoreTxt, W / 2, 440)
  ctx.font = `900 22px ${body}`
  ctx.fillStyle = 'rgba(200,235,220,0.85)'
  ctx.fillText(scoreTxt === 'VS' ? payload.when : 'SCORE FINAL', W / 2, 490)

  // « Prénom avait dit… »
  const said = payload.state === 'open' ? `${payload.displayName} dit…` : `${payload.displayName} avait dit…`
  ctx.font = `700 36px ${body}`
  const sw = ctx.measureText(said).width
  const avX = W / 2 - sw / 2 - 30
  ctx.beginPath()
  ctx.arc(avX, 690, 36, 0, Math.PI * 2)
  ctx.fillStyle = '#ff7a3c'
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = theme.accent
  ctx.stroke()
  ctx.fillStyle = WHITE
  ctx.font = `400 40px ${display}`
  ctx.textBaseline = 'middle'
  ctx.fillText((payload.displayName.trim()[0] || 'T').toUpperCase(), avX, 693)
  ctx.textAlign = 'left'
  ctx.font = `700 36px ${body}`
  ctx.fillStyle = 'rgba(226,245,236,0.95)'
  ctx.fillText(said, avX + 56, 692)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  // Le prono en très gros
  ctx.fillStyle = WHITE
  fitFont(ctx, (payload.outcome || 'PRONO').toUpperCase(), 900, 170, display)
  ctx.fillText((payload.outcome || 'PRONO').toUpperCase(), W / 2, 900)
  if (payload.team) {
    ctx.fillStyle = theme.accent
    ctx.shadowColor = theme.accent
    ctx.shadowBlur = payload.state === 'won' ? 50 : 0
    fitFont(ctx, payload.team.toUpperCase(), 820, 220, display)
    ctx.fillText(payload.team.toUpperCase(), W / 2, 1110)
    ctx.shadowBlur = 0
  }

  // 3 chiffres (gagné) / avis des supporters (avant match)
  const tiles: { v: string; l: string; c: string }[] = []
  if (payload.state === 'won' && payload.week) {
    if (payload.week.tokens > 0) tiles.push({ v: `+${payload.week.tokens}`, l: 'JETONS\nGAGNÉS', c: '#19e38e' })
    if (payload.week.rank > 0) tiles.push({ v: `#${payload.week.rank}`, l: 'CLASSEMENT\nDE LA SEMAINE', c: '#ffd31a' })
    if (payload.week.pct > 0 && payload.week.pct < 100) {
      tiles.push({ v: `${payload.week.pct}%`, l: 'ONT VU\nJUSTE', c: WHITE })
    } else if (payload.week.pct > 0) {
      tiles.push({ v: '100%', l: 'ONT VU\nJUSTE', c: WHITE })
    }
  } else if (payload.vote && votePercents(payload.vote).total >= MIN_COMMUNITY_VOTES) {
    const p = votePercents(payload.vote)
    tiles.push({ v: `${p.home}%`, l: payload.home.toUpperCase().slice(0, 14), c: WHITE })
    tiles.push({ v: `${p.draw}%`, l: 'NUL', c: WHITE })
    tiles.push({ v: `${p.away}%`, l: payload.away.toUpperCase().slice(0, 14), c: WHITE })
  } else if (payload.form) {
    tiles.push({ v: '🔥', l: payload.form.toUpperCase(), c: WHITE })
  }
  if (tiles.length) {
    const gap = 20
    const tw = (W - 120 - gap * (tiles.length - 1)) / tiles.length
    tiles.forEach((t, i) => {
      const x = 60 + i * (tw + gap)
      fillRound(ctx, x, 1210, tw, 200, 30, 'rgba(0,0,0,0.42)')
      ctx.fillStyle = t.c
      fitFont(ctx, t.v, tw - 30, 92, display)
      ctx.fillText(t.v, x + tw / 2, 1310)
      ctx.fillStyle = 'rgba(190,215,205,0.9)'
      ctx.font = `800 22px ${body}`
      t.l.split('\n').forEach((line, j) => ctx.fillText(line, x + tw / 2, 1352 + j * 28))
    })
  }

  // CTA rouge + QR
  const ctaY = 1450
  const cta = ctx.createLinearGradient(60, ctaY, W - 60, ctaY + 410)
  cta.addColorStop(0, '#ff3b3b')
  cta.addColorStop(1, '#c8102e')
  roundRectPath(ctx, 60, ctaY, W - 120, 410, 40)
  ctx.fillStyle = cta
  ctx.fill()
  const copy = ctaCopy(payload)
  ctx.fillStyle = WHITE
  ctx.textAlign = 'left'
  copy.title.split('\n').forEach((line, i) => {
    fitFont(ctx, line, 520, 84, display)
    ctx.fillText(line, 106, ctaY + 110 + i * 80)
  })
  const shortUrl = shareUrl.replace(/^https?:\/\//, '').split('?')[0] ?? ''
  ctx.font = `900 28px ${body}`
  const uw = ctx.measureText(shortUrl).width + 40
  fillRound(ctx, 106, ctaY + 310, uw, 54, 16, 'rgba(0,0,0,0.25)')
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'middle'
  ctx.fillText(shortUrl, 126, ctaY + 338)
  ctx.textBaseline = 'alphabetic'
  drawQrWithLogo(ctx, qr, brand, W - 60 - 46 - 280, ctaY + 65, 280)

  return canvasToPng(canvas)
}

async function renderOg(
  payload: PronoSharePayload,
  shareUrl: string,
  brand: HTMLImageElement | null,
  homeLogo: HTMLImageElement | null,
  awayLogo: HTMLImageElement | null,
  qr: HTMLImageElement | null,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_OG_WIDTH
  canvas.height = SHARE_OG_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.fillStyle = NAVY
  ctx.fillRect(0, 0, SHARE_OG_WIDTH, SHARE_OG_HEIGHT)
  drawStripes(ctx, SHARE_OG_WIDTH, SHARE_OG_HEIGHT)
  fillRound(ctx, 36, 28, 72, 72, 14, WHITE)
  if (brand) drawContained(ctx, brand, 72, 64, 64)
  ctx.fillStyle = WHITE
  ctx.textAlign = 'left'
  ctx.font = '800 32px Manrope, sans-serif'
  ctx.fillText('TALK FOOT', 124, 74)
  const badge = badgeFor(payload)
  fillRound(ctx, 980, 36, 180, 44, 22, badge.color)
  ctx.fillStyle = WHITE
  ctx.textAlign = 'center'
  ctx.font = '800 18px Manrope, sans-serif'
  ctx.fillText(badge.label, 1070, 64)

  drawSplitCrest(ctx, homeLogo, payload.homeColor, payload.homeColor, payload.homeShort, 160, 220, 78)
  drawSplitCrest(ctx, awayLogo, payload.awayColor, RED, payload.awayShort, 360, 220, 78)
  ctx.fillStyle = MUTED
  ctx.font = '800 22px Manrope, sans-serif'
  ctx.fillText('VS', 260, 228)

  ctx.textAlign = 'left'
  ctx.fillStyle = WHITE
  ctx.font = '400 92px "Bebas Neue", Impact, sans-serif'
  ctx.fillText(payload.outcome || 'PRONO', 480, 220)
  ctx.fillStyle = RED
  fitFont(ctx, (payload.team || payload.home).toUpperCase(), 680, 92, '"Bebas Neue", Impact, sans-serif')
  ctx.fillText((payload.team || payload.home).toUpperCase(), 480, 320)
  ctx.fillStyle = MUTED
  ctx.font = '700 22px Manrope, sans-serif'
  ctx.fillText(`${payload.displayName} · ${payload.competition} · ${payload.when}`, 480, 370)

  fillRound(ctx, 0, 500, SHARE_OG_WIDTH, 130, 0, CTA)
  ctx.fillStyle = WHITE
  ctx.font = '400 42px "Bebas Neue", Impact, sans-serif'
  ctx.fillText(ctaCopy(payload).title.replace(/\n/g, ' '), 40, 560)
  ctx.font = '700 20px Manrope, sans-serif'
  ctx.fillText('talk-foot.com — installe l’appli et fais ton prono', 40, 600)
  drawQrWithLogo(ctx, qr, brand, 1020, 430, 140)
  void shareUrl
  return canvasToPng(canvas)
}

export async function renderShareStoryPng(payload: PronoSharePayload, shareUrl: string): Promise<Blob> {
  const { story } = await renderPronoShareCards(payload, shareUrl)
  return story
}
