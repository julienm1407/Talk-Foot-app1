import { SHARE_STORY_HEIGHT, SHARE_STORY_WIDTH } from './renderPronoShareCard'
import type { MatchRecapModel, MatchRecapScorer } from './matchRecap'
import { TALKFOOT_LOGO_URL } from '../layout/LogoMark'
import { resolveTeamLogoUrl } from './catalogLogos'
import { hubTeamLabel } from './teamCardLabel'
import { formatCompetitionRoundLabel } from './competitionRoundLabel'
import { formatGoalEventMinute } from './matchEventMinute'

const W = SHARE_STORY_WIDTH
const H = SHARE_STORY_HEIGHT
const DISPLAY = '"Bebas Neue", Impact, sans-serif'
const BODY = 'Manrope, system-ui, sans-serif'

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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
  roundRect(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, family: string, weight = '400') {
  let px = size
  ctx.font = `${weight} ${px}px ${family}`
  while (px > 20 && ctx.measureText(text).width > maxW) {
    px -= 4
    ctx.font = `${weight} ${px}px ${family}`
  }
}

function loadImage(src: string | null | undefined, timeoutMs = 1500): Promise<HTMLImageElement | null> {
  const u = src?.trim()
  if (!u) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    let done = false
    const finish = (v: HTMLImageElement | null) => {
      if (done) return
      done = true
      resolve(v)
    }
    const t = window.setTimeout(() => finish(null), timeoutMs)
    try {
      if (!u.startsWith('/') && new URL(u, window.location.href).origin !== window.location.origin) {
        img.crossOrigin = 'anonymous'
      }
    } catch {
      /* ignore */
    }
    img.onload = () => {
      window.clearTimeout(t)
      finish(img)
    }
    img.onerror = () => {
      window.clearTimeout(t)
      finish(null)
    }
    img.src = u
  })
}

function drawContained(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, size: number) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const s = Math.min(size / iw, size / ih)
  ctx.drawImage(img, cx - (iw * s) / 2, cy - (ih * s) / 2, iw * s, ih * s)
}

function drawCrest(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, label: string, color: string, cx: number, cy: number, r: number) {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 50
  ctx.beginPath()
  ctx.arc(cx, cy, r + 8, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fill()
  ctx.restore()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = '#eef3f7'
  ctx.fill()
  if (img) {
    drawContained(ctx, img, cx, cy, r * 1.45)
  } else {
    ctx.fillStyle = color || '#1d4ed8'
    ctx.font = `400 ${Math.round(r * 0.9)}px ${DISPLAY}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label.slice(0, 2).toUpperCase(), cx, cy + 4)
    ctx.textBaseline = 'alphabetic'
  }
}

function scorerLabel(s: MatchRecapScorer): string {
  const min =
    s.minute != null
      ? formatGoalEventMinute(s.minute, { inSecondHalf: s.inSecondHalf, inExtraTime: s.inExtraTime }) || `${s.minute}'`
      : ''
  const last = s.name.trim().split(/\s+/).slice(-1)[0] ?? s.name
  return `${last}${min ? ` ${min}` : ''}`
}

/** Récap du match (story 1080×1920) : diagonale aux couleurs des clubs, logos, score géant, buteurs, tribune. */
export async function renderMatchRecapStory(model: MatchRecapModel): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const { match, scorers, bestBettorName, topMessages, correctPronos } = model
  const h = match.score?.home ?? 0
  const a = match.score?.away ?? 0
  const homeName = hubTeamLabel(match.home)
  const awayName = hubTeamLabel(match.away)
  const homeColor = match.home.colors?.primary || '#1f6fc0'
  const awayColor = match.away.colors?.primary || '#b3192e'

  try {
    await document.fonts.load(`400 160px ${DISPLAY}`)
    await document.fonts.load(`800 32px ${BODY}`)
  } catch {
    /* ignore */
  }
  const [brand, homeLogo, awayLogo] = await Promise.all([
    loadImage(TALKFOOT_LOGO_URL),
    loadImage(
      resolveTeamLogoUrl(match.home.id, { apiLogoUrl: match.home.logoUrl, sportMonksTeamId: match.home.sportMonksTeamId }),
    ),
    loadImage(
      resolveTeamLogoUrl(match.away.id, { apiLogoUrl: match.away.logoUrl, sportMonksTeamId: match.away.sportMonksTeamId }),
    ),
  ])

  // Fond
  const bg = ctx.createRadialGradient(W / 2, 560, 80, W / 2, 600, 1400)
  bg.addColorStop(0, '#123a70')
  bg.addColorStop(0.55, '#071a36')
  bg.addColorStop(1, '#03070f')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Diagonale aux couleurs des deux clubs (haut de la carte)
  ctx.save()
  ctx.globalAlpha = 0.9
  const gl = ctx.createLinearGradient(0, 0, 620, 1000)
  gl.addColorStop(0, homeColor)
  gl.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gl
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(670, 0)
  ctx.lineTo(410, 1000)
  ctx.lineTo(0, 1000)
  ctx.closePath()
  ctx.fill()
  const gr = ctx.createLinearGradient(W, 0, 460, 1000)
  gr.addColorStop(0, awayColor)
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gr
  ctx.beginPath()
  ctx.moveTo(670, 0)
  ctx.lineTo(W, 0)
  ctx.lineTo(W, 1000)
  ctx.lineTo(410, 1000)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(670, 0)
  ctx.lineTo(410, 1000)
  ctx.stroke()
  const fade = ctx.createLinearGradient(0, 640, 0, 1000)
  fade.addColorStop(0, 'rgba(7,26,54,0)')
  fade.addColorStop(1, 'rgba(7,26,54,1)')
  ctx.fillStyle = fade
  ctx.fillRect(0, 640, W, 361)

  // Haut
  fillRound(ctx, 60, 64, 170, 84, 20, '#ffffff')
  if (brand) drawContained(ctx, brand, 145, 106, 76)
  ctx.font = `900 28px ${BODY}`
  const pill = 'RÉCAP DU MATCH'
  const pw = ctx.measureText(pill).width + 56
  fillRound(ctx, W - 60 - pw, 76, pw, 60, 30, 'rgba(0,0,0,0.45)')
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(pill, W - 60 - pw / 2, 107)
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#d6e6f5'
  fitFont(ctx, formatCompetitionRoundLabel(match.competition.id, match.roundName, match.competition.name).toUpperCase(), W - 140, 30, BODY, '800')
  ctx.fillText(
    formatCompetitionRoundLabel(match.competition.id, match.roundName, match.competition.name).toUpperCase(),
    W / 2,
    222,
  )

  // Logos + noms
  drawCrest(ctx, homeLogo, homeName, homeColor, 270, 425, 135)
  drawCrest(ctx, awayLogo, awayName, awayColor, W - 270, 425, 135)
  ctx.fillStyle = '#ffffff'
  for (const [name, cx] of [
    [homeName, 270],
    [awayName, W - 270],
  ] as const) {
    fitFont(ctx, name.toUpperCase(), 400, 76, DISPLAY)
    ctx.fillText(name.toUpperCase(), cx, 660)
  }

  // Score géant
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = 60
  ctx.font = `400 300px ${DISPLAY}`
  ctx.fillText(`${h}`, W / 2 - 170, 1000)
  ctx.fillText(`${a}`, W / 2 + 170, 1000)
  ctx.shadowBlur = 0
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.font = `400 200px ${DISPLAY}`
  ctx.fillText('–', W / 2, 960)
  fillRound(ctx, W / 2 - 110, 1035, 220, 54, 27, '#ff3b3b')
  ctx.fillStyle = '#ffffff'
  ctx.font = `900 26px ${BODY}`
  ctx.textBaseline = 'middle'
  ctx.fillText('TERMINÉ', W / 2, 1063)
  ctx.textBaseline = 'alphabetic'

  // Buteurs, chacun de son côté
  const homeGoals = scorers.filter((s) => s.side !== 'away').slice(0, 5)
  const awayGoals = scorers.filter((s) => s.side === 'away').slice(0, 5)
  ctx.font = `800 32px ${BODY}`
  homeGoals.forEach((s, i) => {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#e8eef5'
    ctx.fillText(`⚽ ${scorerLabel(s)}`, 80, 1160 + i * 48)
  })
  awayGoals.forEach((s, i) => {
    ctx.textAlign = 'right'
    ctx.fillStyle = '#e8eef5'
    ctx.fillText(`${scorerLabel(s)} ⚽`, W - 80, 1160 + i * 48)
  })
  ctx.textAlign = 'center'
  const afterScorers = 1160 + Math.max(homeGoals.length, awayGoals.length, 1) * 48

  // Tribune Talk Foot
  let y = Math.max(afterScorers + 20, 1330)
  const rows: { k: string; v: string }[] = []
  if (bestBettorName) rows.push({ k: 'MEILLEUR PRONO', v: bestBettorName })
  if (correctPronos > 0) rows.push({ k: 'PRONOS JUSTES', v: `${correctPronos} supporter${correctPronos > 1 ? 's' : ''}` })
  const quote = topMessages[0]?.text?.trim()
  const boxH = Math.min(1700 - 30 - y, 60 + rows.length * 70 + (quote ? 110 : 0))
  if (rows.length || quote) {
    fillRound(ctx, 60, y, W - 120, boxH, 36, 'rgba(6,16,32,0.8)')
    ctx.textAlign = 'left'
    let ry = y + 62
    for (const r of rows) {
      ctx.fillStyle = '#ffd31a'
      ctx.font = `900 22px ${BODY}`
      ctx.fillText(r.k, 100, ry)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'right'
      fitFont(ctx, r.v, 560, 44, DISPLAY)
      ctx.fillText(r.v, W - 100, ry + 6)
      ctx.textAlign = 'left'
      ry += 70
    }
    if (quote) {
      ctx.fillStyle = '#b9d0e6'
      ctx.font = `italic 700 28px ${BODY}`
      let q = `« ${quote} »`
      while (q.length > 8 && ctx.measureText(q).width > W - 200) q = `${q.slice(0, -4)}… »`
      ctx.fillText(q, 100, ry + 10)
    }
    ctx.textAlign = 'center'
  }

  // CTA
  const ctaY = 1740
  const cta = ctx.createLinearGradient(60, 0, W - 60, 0)
  cta.addColorStop(0, '#ff3b3b')
  cta.addColorStop(1, '#e0182f')
  roundRect(ctx, 60, ctaY, W - 120, 120, 30)
  ctx.fillStyle = cta
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.font = `400 58px ${DISPLAY}`
  ctx.fillText('DÉBRIEFE LE MATCH', 100, ctaY + 80)
  ctx.textAlign = 'right'
  ctx.font = `800 26px ${BODY}`
  ctx.fillText('Talk Foot · gratuit', W - 100, ctaY + 52)
  ctx.fillText('talk-foot.com', W - 100, ctaY + 88)

  return await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/png')
  })
}
