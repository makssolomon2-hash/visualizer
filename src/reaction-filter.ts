import type { AudioInput } from './audio-input.ts'
import { frequencyAt, highHz, logPosition, lowHz } from './frequencies.ts'
import { clamp } from './timing.ts'

export function reactionFilter(audio: AudioInput, plot: HTMLCanvasElement, changed: () => void) {
  const low = document.querySelector<HTMLInputElement>('#lowHz')!
  const high = document.querySelector<HTMLInputElement>('#highHz')!
  const presets = [...document.querySelectorAll<HTMLButtonElement>('[data-range]')]
  const button = document.getElementById('spectrum')!
  let left = 0, right = 0
  let pointer: number | null = null
  let edge: 'low' | 'high' | null = null
  let start = 0
  let moved = false
  const x = (hz: number) => left + logPosition(hz) * (right - left)
  const hz = (col: number) => Math.round(frequencyAt(clamp((col - left) / (right - left))))

  function reflect() {
    const from = audio.lowHz, to = audio.highHz
    if (document.activeElement !== low) low.value = String(from)
    if (document.activeElement !== high) high.value = String(to)
    for (const preset of presets) {
      preset.setAttribute('aria-pressed', String(preset.dataset.range === from + ',' + to))
    }
    const active = from !== lowHz || to !== highHz
    button.dataset.filtered = String(active)
    button.title = (active ? 'Reacting to ' + from + '–' + to + ' Hz' : 'Spectrum and input filter') + ' (V)'
  }

  function apply(from: number, to: number) {
    if (from >= to || (from === audio.lowHz && to === audio.highHz)) return
    audio.setRange(from, to)
    reflect()
    changed()
  }
  for (const preset of presets) {
    const [from, to] = preset.dataset.range!.split(',').map(Number)
    preset.onclick = () => apply(from, to)
  }
  for (const field of [low, high]) {
    field.onfocus = () => field.select()
    field.oninput = () => {
      if (field.value && field.validity.valid) apply(low.valueAsNumber, high.valueAsNumber)
    }
    field.onblur = () => {
      field.value = String(field === low ? audio.lowHz : audio.highHz)
    }
    field.onkeydown = event => {
      if (event.key === 'Enter' || event.key === 'Escape') field.blur()
    }
  }
  reflect()

  function near(col: number) {
    const a = Math.abs(x(audio.lowHz) - col)
    const b = Math.abs(x(audio.highHz) - col)
    return Math.min(a, b) > 10 ? null : a <= b ? 'low' : 'high'
  }
  plot.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return
    pointer = event.pointerId
    start = event.offsetX
    edge = near(start)
    moved = false
    plot.setPointerCapture(pointer)
  }
  plot.addEventListener('pointermove', event => {
    const col = event.offsetX
    plot.style.cursor = edge || near(col) ? 'ew-resize' : 'crosshair'
    if (pointer !== event.pointerId || (!moved && Math.abs(col - start) < 3)) return
    moved = true
    if (edge === 'low') apply(Math.min(hz(col), audio.highHz - 1), audio.highHz)
    else if (edge === 'high') apply(audio.lowHz, Math.max(hz(col), audio.lowHz + 1))
    else apply(hz(Math.min(start, col)), hz(Math.max(start, col)))
  })
  plot.onlostpointercapture = () => {
    pointer = null
    edge = null
  }

  function draw(ctx: CanvasRenderingContext2D, color: string, from: number, to: number, bottom: number) {
    left = from
    right = to
    const a = x(audio.lowHz), b = x(audio.highHz)
    ctx.fillStyle = 'rgba(10,10,9,0.68)'
    ctx.fillRect(left, 0, a - left, bottom)
    ctx.fillRect(b, 0, right - b, bottom)
    ctx.fillStyle = color
    for (const col of [a, b]) {
      ctx.fillRect(col - 0.6, 9, 1.2, bottom - 9)
      ctx.beginPath()
      ctx.moveTo(col - 5, 5)
      ctx.lineTo(col + 5, 5)
      ctx.lineTo(col + 5, 12)
      ctx.lineTo(col, 16)
      ctx.lineTo(col - 5, 12)
      ctx.closePath()
      ctx.fill()
    }
  }
  return { draw, get dragged() { return moved } }
}
