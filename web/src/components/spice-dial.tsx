import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from '@ui-sdk/react/slider'
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from 'react'

import '@/components/pin/thermal-dial.css'
import { SPICE_MAX, SPICE_MIN, spiceWord } from '@/lib/format'
import { useTheme } from '@/lib/theme'

/* The Pin UI "Thermal Dial" as Sparrow's spice control, drawn over a visually hidden ui-sdk Slider: the slider owns the value,
   keyboard, ARIA and agent access, and the dial is its face and a circular drag surface. */

const N = 96
const A0 = -115
const A1 = 115
const GAP_HALF = (360 - (A1 - A0)) / 2
const CX = 220
const CY = 322
const R = 166
const NEEDLE_TOP = CY - R - 16
const NEEDLE_LEN = 100

const STOPS = [1, 3, 5, 8, 10]
const C1 = ['#334155', '#3f6272', '#c2410c', '#e01e0b', '#b3071f']
const C2 = ['#64748b', '#5b8a99', '#f59e0b', '#ff6410', '#ff3d1a']
const C3 = ['#cbd5e1', '#b6d3da', '#fde68a', '#ffc24a', '#ffb347']

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const snap = (v: number) => clamp(Math.round(v), SPICE_MIN, SPICE_MAX)

function palette(colors: string[]) {
  const rgb = colors.map((hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)))
  return (v: number) => {
    let i = 0
    while (i < STOPS.length - 2 && v > STOPS[i + 1]) i++
    const t = clamp((v - STOPS[i]) / (STOPS[i + 1] - STOPS[i]), 0, 1)
    const [r, g, b] = rgb[i].map((c, k) => Math.round(c + (rgb[i + 1][k] - c) * t))
    return `rgb(${r} ${g} ${b})`
  }
}
const c1 = palette(C1)
const c2 = palette(C2)
const c3 = palette(C3)

const toAngle = (v: number) => A0 + ((v - SPICE_MIN) / (SPICE_MAX - SPICE_MIN)) * (A1 - A0)
const fraction = (v: number) => clamp((v - SPICE_MIN) / (SPICE_MAX - SPICE_MIN), 0, 1)
const tickAngle = (i: number) => A0 + (i / (N - 1)) * (A1 - A0)
const tickEdge = (i: number) => 1 - (Math.abs(tickAngle(i)) / 120) ** 4

function tickLook(i: number, f: number, undulate = 0) {
  const tf = i / (N - 1)
  const on = tf <= f + 0.001
  const behind = f - tf
  const comet = on && behind < 0.12 ? (1 - behind / 0.12) * 7 : 0
  const len = (on ? 12 : 9) + comet + (on ? undulate : 0)
  const op = ((on ? 0.42 + (1 - clamp(behind * 2.2, 0, 1)) * 0.58 : 0.26) * tickEdge(i)).toFixed(3)
  return { len, op }
}

/* The resting face, drawn into the server HTML so the dial is whole before any script runs. */
function staticFace(level: number) {
  const f = fraction(level)
  const ticks = Array.from({ length: N }, (_, i) => {
    const { len, op } = tickLook(i, f)
    return `<line x1="${CX}" x2="${CX}" y1="${CY - R}" y2="${(CY - R - len).toFixed(2)}" stroke-width="1.2" stroke-opacity="${op}" transform="rotate(${tickAngle(i).toFixed(2)} ${CX} ${CY})"></line>`
  }).join('')
  const season = [...spiceWord(level)].map((ch) => `<span>${ch}</span>`).join('')
  const digits = String(level)
  return { ticks, season, lead: digits.slice(0, -1), main: digits.slice(-1) }
}

function play(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
  if (typeof el.animate === 'function') el.animate(frames, options)
}

const SPRING = 'cubic-bezier(0.2, 1.35, 0.4, 1)'

export const formatSpice = (level: number) => `${level} of ${SPICE_MAX}, ${spiceWord(level).toLowerCase()}`

export function SpiceDial({ value, onValueChange }: { value: number; onValueChange: (value: number) => void }) {
  const { theme } = useTheme()
  const rootRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const ticksRef = useRef<SVGGElement>(null)
  const needleRef = useRef<SVGGElement>(null)
  const washRef = useRef<HTMLDivElement>(null)
  const bloomRef = useRef<HTMLDivElement>(null)
  const haloRef = useRef<HTMLDivElement>(null)
  const seasonRef = useRef<HTMLSpanElement>(null)
  const leadRef = useRef<HTMLSpanElement>(null)
  const mainRef = useRef<HTMLSpanElement>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const engine = useRef<{ setTarget: (v: number) => void } | null>(null)
  const valueRef = useRef(value)
  valueRef.current = value
  const glowK = useRef(theme === 'light' ? 0.5 : 1)
  glowK.current = theme === 'light' ? 0.5 : 1
  const dragging = useRef(false)
  const [initial] = useState(value)
  const [face] = useState(() => staticFace(initial))

  useEffect(() => {
    engine.current?.setTarget(value)
  }, [value])

  useEffect(() => {
    const root = rootRef.current
    const card = cardRef.current
    const ticksG = ticksRef.current
    const needle = needleRef.current
    const wash = washRef.current
    const bloom = bloomRef.current
    const halo = haloRef.current
    const seasonEl = seasonRef.current
    const leadDigit = leadRef.current
    const mainDigit = mainRef.current
    if (!root || !card || !ticksG || !needle || !wash || !bloom || !halo || !seasonEl || !leadDigit || !mainDigit)
      return

    const reduce = typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches
    let alive = true

    const ticks = [...ticksG.querySelectorAll('line')].map((el) => ({ el, len: -1, op: '' }))

    function roll(el: HTMLElement, ch: string, dir: number) {
      if (el.textContent === ch) return
      el.textContent = ch
      if (reduce || !dir) return
      play(
        el,
        [
          { transform: `translateY(${dir * 0.28}em)`, opacity: 0.35, filter: 'blur(4px)' },
          { transform: 'none', opacity: 1, filter: 'blur(0)' },
        ],
        { duration: 260, easing: SPRING },
      )
    }

    let seasonName: string | null = spiceWord(initial)
    let seasonTimer: ReturnType<typeof setTimeout> | undefined
    function lettersIn(name: string) {
      seasonEl?.replaceChildren(
        ...[...name].map((ch) => Object.assign(document.createElement('span'), { textContent: ch })),
      )
      if (reduce || !seasonEl) return
      seasonEl.querySelectorAll('span').forEach((span, i) => {
        play(
          span,
          [
            { transform: 'translateY(0.5em) scale(0.9)', opacity: 0, filter: 'blur(6px)' },
            { transform: 'none', opacity: 1, filter: 'blur(0)' },
          ],
          { duration: 360, delay: i * 30, easing: SPRING, fill: 'backwards' },
        )
      })
    }
    /* Timers, not finished promises: sweeping past several words quickly settles into one swap. */
    function setSeason(name: string) {
      if (name === seasonName || !seasonEl) return
      const first = seasonName === null
      seasonName = name
      clearTimeout(seasonTimer)
      if (first || reduce) return lettersIn(name)
      const old = seasonEl.querySelectorAll('span')
      old.forEach((span, i) => {
        play(span, [{ transform: 'translateY(-0.35em)', opacity: 0, filter: 'blur(5px)' }], {
          duration: 160,
          delay: i * 15,
          easing: 'ease-in',
          fill: 'forwards',
        })
      })
      seasonTimer = setTimeout(
        () => {
          if (alive && seasonName === name) lettersIn(name)
        },
        160 + old.length * 15,
      )
    }

    let target = valueRef.current
    let cur = initial
    let vel = 0
    let wave = 0
    let shown: number | null = initial
    let lastColorAt: number | null = initial
    const glowFrom = reduce ? Number.NEGATIVE_INFINITY : performance.now() + 150

    function render(now: number) {
      const f = fraction(cur)
      if (lastColorAt === null || Math.abs(cur - lastColorAt) > 0.04) {
        root?.style.setProperty('--pdial-c1', c1(cur))
        root?.style.setProperty('--pdial-c2', c2(cur))
        root?.style.setProperty('--pdial-c3', c3(cur))
        lastColorAt = cur
      }

      const amp = reduce ? 0 : 0.8 + f * 1.6
      for (let i = 0; i < ticks.length; i++) {
        const tk = ticks[i]
        const { len, op } = tickLook(i, f, Math.sin(wave + i * 0.5) * amp)
        if (Math.abs(len - tk.len) > 0.04) {
          tk.el.setAttribute('y2', (CY - R - len).toFixed(2))
          tk.len = len
        }
        if (op !== tk.op) {
          tk.el.setAttribute('stroke-opacity', op)
          tk.op = op
        }
      }

      needle?.setAttribute('transform', `rotate(${toAngle(cur).toFixed(2)} ${CX} ${CY})`)

      const breathe = reduce ? 1 : 1 + Math.sin(wave * 0.5) * 0.015
      const glowIn = clamp((now - glowFrom) / 1400, 0, 1)
      const g = (1 - (1 - glowIn) ** 3) * glowK.current
      if (wash) wash.style.transform = `scaleY(${((0.62 + 0.43 * f) * breathe).toFixed(4)})`
      if (bloom) bloom.style.opacity = (g * (0.4 + 0.55 * f) * breathe).toFixed(3)
      if (halo) halo.style.opacity = (g * (0.2 + 0.4 * f)).toFixed(3)

      const level = Math.round(cur)
      if (level !== shown && leadDigit && mainDigit) {
        const dir = shown === null ? 0 : Math.sign(level - shown)
        shown = level
        const s = String(level)
        roll(leadDigit, s.slice(0, -1), dir)
        roll(mainDigit, s.slice(-1), dir)
        setSeason(spiceWord(level))
      }
    }

    /* Keep animating while the reading settles or the dial is on screen; stop when it scrolls away. */
    let visible = true
    let raf = 0
    let last = performance.now()
    function tick(now: number) {
      let frames = Math.min(60, (now - last) / 16.67)
      last = now
      wave += frames * 0.055
      if (reduce) {
        cur = target
      } else {
        while (frames > 0) {
          const dt = Math.min(1, frames)
          frames -= dt
          vel += (target - cur) * 0.16 * dt
          vel *= 0.76 ** dt
          cur += vel * dt
        }
        if (Math.abs(target - cur) < 0.005 && Math.abs(vel) < 0.005) {
          cur = target
          vel = 0
        }
      }
      render(now)
      const settled = cur === target
      raf = (visible && !reduce) || !settled ? requestAnimationFrame(tick) : 0
    }
    const wake = () => {
      if (raf || !alive) return
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }

    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting
            if (visible) wake()
          })
        : null
    observer?.observe(card)

    engine.current = {
      setTarget(v) {
        target = clamp(v, SPICE_MIN, SPICE_MAX)
        wake()
      },
    }

    wake()

    return () => {
      alive = false
      engine.current = null
      cancelAnimationFrame(raf)
      clearTimeout(seasonTimer)
      observer?.disconnect()
    }
  }, [initial])

  function valueFromPointer(event: PointerEvent) {
    const box = svgRef.current?.getBoundingClientRect()
    if (!box?.width) return valueRef.current
    const x = ((event.clientX - box.left) / box.width) * 440 - CX
    const y = ((event.clientY - box.top) / box.height) * 458 - CY
    let a = (Math.atan2(x, -y) * 180) / Math.PI
    if (a > A1) a = a < A1 + GAP_HALF ? A1 : A0
    if (a < A0) a = a > A0 - GAP_HALF ? A0 : A1
    return snap(SPICE_MIN + ((a - A0) / (A1 - A0)) * (SPICE_MAX - SPICE_MIN))
  }

  function set(next: number) {
    if (next !== valueRef.current) onValueChange(next)
  }

  return (
    <Field ref={fieldRef} className="kl-dial">
      <div
        ref={rootRef}
        className="pdial"
        style={
          {
            '--pdial-c1': c1(initial),
            '--pdial-c2': c2(initial),
            '--pdial-c3': c3(initial),
          } as CSSProperties
        }
      >
        <div className="pdial__wrap">
          <div ref={haloRef} className="pdial__halo" aria-hidden="true" />
          <div ref={bloomRef} className="pdial__bloom" aria-hidden="true" />
          <div
            ref={cardRef}
            className="pdial__card"
            data-dragging={dragging.current || undefined}
            onPointerDown={(event) => {
              if (event.button !== 0 && event.pointerType === 'mouse') return
              dragging.current = true
              event.currentTarget.setPointerCapture(event.pointerId)
              event.currentTarget.dataset.dragging = 'true'
              fieldRef.current
                ?.querySelector<HTMLInputElement>('[data-slot="slider-thumb-input"]')
                ?.focus({ preventScroll: true })
              event.preventDefault()
              set(valueFromPointer(event))
            }}
            onPointerMove={(event) => {
              if (dragging.current) set(valueFromPointer(event))
            }}
            onPointerUp={(event) => {
              dragging.current = false
              event.currentTarget.dataset.dragging = 'false'
            }}
            onPointerCancel={(event) => {
              dragging.current = false
              event.currentTarget.dataset.dragging = 'false'
            }}
          >
            <div className="pdial__clip" aria-hidden="true">
              <div
                ref={washRef}
                className="pdial__wash"
                style={{ transform: `scaleY(${(0.62 + 0.43 * fraction(initial)).toFixed(4)})` }}
              />
              <div className="pdial__walls" />
            </div>
            <div className="pdial__rim" aria-hidden="true" />
            <svg ref={svgRef} className="pdial__dial" viewBox="0 0 440 458" aria-hidden="true">
              <defs>
                <linearGradient id="kl-dial-needle" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style={{ stopColor: 'var(--pdial-ink)' }} stopOpacity="1" />
                  <stop offset="1" style={{ stopColor: 'var(--pdial-ink)' }} stopOpacity=".12" />
                </linearGradient>
              </defs>
              <g
                ref={ticksRef}
                className="pdial__ticks"
                strokeLinecap="round"
                // biome-ignore lint/security/noDangerouslySetInnerHtml: static tick marks built from numbers, no user input.
                dangerouslySetInnerHTML={{ __html: face.ticks }}
              />
              <g
                ref={needleRef}
                className="pdial__needle"
                transform={`rotate(${toAngle(initial).toFixed(2)} ${CX} ${CY})`}
              >
                <rect x={CX - 0.9} y={NEEDLE_TOP} width="1.8" height={NEEDLE_LEN} rx=".9" fill="url(#kl-dial-needle)" />
              </g>
            </svg>
            <FieldLabel className="kl-dial-label">Spice</FieldLabel>
            <span
              ref={seasonRef}
              className="pdial__season"
              aria-hidden="true"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: the spice word as letters, from a fixed list.
              dangerouslySetInnerHTML={{ __html: face.season }}
            />
            <div className="pdial__value" aria-hidden="true">
              <div className="pdial__num">
                <span className="pdial__slot pdial__lead">
                  <span ref={leadRef}>{face.lead}</span>
                </span>
                <span className="pdial__slot pdial__main">
                  <span ref={mainRef}>{face.main}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Slider
        className="kl-dial-slider"
        min={SPICE_MIN}
        max={SPICE_MAX}
        step={1}
        format={formatSpice}
        value={value}
        onValueChange={(next) => typeof next === 'number' && onValueChange(next)}
      >
        <SliderControl>
          <SliderTrack>
            <SliderIndicator />
            <SliderThumb />
          </SliderTrack>
        </SliderControl>
      </Slider>
    </Field>
  )
}
