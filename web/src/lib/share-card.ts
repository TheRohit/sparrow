/* A before-and-after picture of one draft: the rough note on top, the finished post below. Drawn in
   the browser, so nothing is uploaded or stored. */

const W = 1200
const PAD = 80
const INK = '#17150f'
const MUTED = '#6f6a60'
const PAPER = '#fbfaf7'
const WELL = '#f2f0ea'
const MARKER = '#ffc629'

type Card = { before: string; after: string }

export async function drawCard({ before, after }: Card) {
  await Promise.all([
    document.fonts.load('600 40px Gabarito'),
    document.fonts.load('400 40px Geist'),
    document.fonts.load('500 40px Geist'),
  ])
  const icon = await loadImage('/icon.svg').catch(() => null)

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Your browser can’t draw images.')

  const inner = W - PAD * 2
  ctx.font = '400 34px Geist'
  const noteLines = clampLines(wrap(ctx, before, inner - 64), 6, ctx, inner - 64)
  ctx.font = '400 42px Geist'
  const postLines = wrap(ctx, after, inner - 80)

  const noteH = 64 + noteLines.length * 50
  const postH = 72 + postLines.length * 62
  const H = PAD + 40 + 24 + noteH + 120 + 40 + 24 + postH + 110 + PAD

  canvas.width = W
  canvas.height = H
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)

  let y = PAD
  label(ctx, 'My rough note', PAD, y)
  y += 40 + 24

  ctx.save()
  ctx.setLineDash([10, 10])
  ctx.strokeStyle = 'rgb(23 21 15 / 0.22)'
  ctx.lineWidth = 3
  ctx.fillStyle = WELL
  roundRect(ctx, PAD, y, inner, noteH, 28)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
  ctx.fillStyle = MUTED
  ctx.font = '400 34px Geist'
  for (const [i, line] of noteLines.entries()) ctx.fillText(line, PAD + 32, y + 62 + i * 50)
  y += noteH

  // A hand-drawn arrow in highlighter yellow.
  const ax = W / 2
  ctx.save()
  ctx.strokeStyle = MARKER
  ctx.lineWidth = 10
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(ax - 6, y + 22)
  ctx.quadraticCurveTo(ax + 18, y + 58, ax, y + 96)
  ctx.moveTo(ax - 22, y + 76)
  ctx.lineTo(ax, y + 98)
  ctx.lineTo(ax + 22, y + 78)
  ctx.stroke()
  ctx.restore()
  y += 120

  label(ctx, 'What I posted', PAD, y)
  y += 40 + 24

  ctx.save()
  ctx.shadowColor = 'rgb(23 21 15 / 0.16)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetY = 16
  ctx.fillStyle = '#fff'
  roundRect(ctx, PAD, y, inner, postH, 32)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgb(23 21 15 / 0.08)'
  ctx.lineWidth = 2
  roundRect(ctx, PAD, y, inner, postH, 32)
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.font = '400 42px Geist'
  for (const [i, line] of postLines.entries()) ctx.fillText(line, PAD + 40, y + 74 + i * 62)
  y += postH + 70

  if (icon) ctx.drawImage(icon, PAD, y - 6, 52, 52)
  ctx.fillStyle = INK
  ctx.font = '600 38px Gabarito'
  ctx.fillText('Sparrow', PAD + (icon ? 68 : 0), y + 34)
  ctx.fillStyle = MUTED
  ctx.font = '400 28px Geist'
  const site = 'sparrow.rohitm.dev'
  ctx.fillText(site, W - PAD - ctx.measureText(site).width, y + 32)

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Couldn’t make the image.'))), 'image/png'),
  )
}

/** Opens the share sheet where there is one, and saves the file everywhere else. */
export async function shareCard(card: Card) {
  const blob = await drawCard(card)
  const file = new File([blob], 'sparrow-before-after.png', { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'saved'
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.fillStyle = MUTED
  ctx.font = '500 26px Geist'
  ctx.fillText(text.toUpperCase(), x, y + 30)
}

/** Lines that fit `width`, keeping the text's own line breaks. */
export function wrap(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, width: number) {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    if (!paragraph.trim()) {
      if (lines.length && lines[lines.length - 1] !== '') lines.push('')
      continue
    }
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (ctx.measureText(next).width <= width || !line) line = next
      else {
        lines.push(line)
        line = word
      }
    }
    if (line) lines.push(line)
  }
  while (lines[lines.length - 1] === '') lines.pop()
  return lines.length ? lines : ['']
}

function clampLines(lines: string[], max: number, ctx: CanvasRenderingContext2D, width: number) {
  if (lines.length <= max) return lines
  const kept = lines.slice(0, max)
  let last = `${kept[max - 1]}…`
  while (ctx.measureText(last).width > width && last.length > 1) last = `${last.slice(0, -2)}…`
  kept[max - 1] = last
  return kept
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}
