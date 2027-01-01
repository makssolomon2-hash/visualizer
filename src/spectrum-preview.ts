import { type AudioInput } from './audio-input.ts'
import { findPeaks, floorDb, frequencyAt, highHz, logPosition, lowHz, type Peak } from './frequencies.ts'
import { clamp } from './timing.ts'
import { reactionFilter } from './reaction-filter.ts'

const ticks = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]
const frequency = (hz: number) => Math.round(hz) + ' Hz'
const cream = '#f7f0e8'
const muted = '#a6a199'

export function spectrumPreview(audio: AudioInput, measure: () => void, changeRange: () => void) {
  const panel = document.getElementById('spectrumPanel')!
  const button = document.getElementById('spectrum')!
  const plot = document.querySelector<HTMLCanvasElement>('#spectrumPlot')!
  const input = document.getElementById('spectrumInput')!
  const hint = document.getElementById('plotHint')!
  const output = document.getElementById('peak')!
  const ctx = plot.getContext('2d')!
  const filter = reactionFilter(audio, plot, changeRange)
  let width = 0, height = 0
  let left = 0, right = 0, bottom = 0
  let live = new Float32Array(0), hold = new Float32Array(0)
  let bins = new Float32Array(0)
  let columns = new Uint16Array(0)
  let step = 0, firstBin = 0
  let peaks: Peak[] = []
  let preference: boolean | undefined
  let lastFrame = -Infinity, lastLabels = -Infinity
  let cursor = 0, root = 0
  let accent = '#fea46c'
  let fill: CanvasGradient
  const x = (hz: number) => left + logPosition(hz) * (right - left)
  const y = (db: number) => 12 + clamp(db / floorDb) * (bottom - 12)

  function updateGradient() {
    fill = ctx.createLinearGradient(0, 0, 0, bottom)
    fill.addColorStop(0, accent)
    fill.addColorStop(1, 'transparent')
  }

  function setAccent(color: string) {
    if (accent === color) return
    accent = color
    if (width) updateGradient()
  }

  function resize() {
    width = plot.clientWidth
    height = plot.clientHeight
    if (!width || !height) return
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    plot.width = Math.round(width * scale)
    plot.height = Math.round(height * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    left = 30
    right = width - 18
    bottom = height - 19
    live = new Float32Array(width).fill(floorDb)
    hold = new Float32Array(width).fill(floorDb)
    updateGradient()
    step = 0
    lastLabels = -Infinity
    measure()
  }

  function setRoot(hz: number) {
    root = hz
    hint.textContent = hz ? frequency(hz) + ' harmonics · Click the root to clear' : 'Drag to filter · Click a peak for harmonics'
  }

  function refresh(reset = false) {
    panel.hidden = !(preference ?? audio.live)
    button.setAttribute('aria-expanded', String(!panel.hidden))
    input.textContent = audio.name || 'Select an audio source'
    if (reset) {
      peaks = []
      cursor = 0
      setRoot(0)
      hold.fill(floorDb)
      output.textContent = ''
      lastLabels = -Infinity
    }
    if (panel.hidden) audio.spectrumTap(false)
    measure()
  }
  button.onclick = () => {
    preference = panel.hidden
    refresh()
  }
  document.getElementById('closeSpectrum')!.onclick = () => button.click()
  new ResizeObserver(resize).observe(plot)

  function line(x1: number, y1: number, x2: number, y2: number) {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }

  function grid() {
    ctx.clearRect(0, 0, width, height)
    ctx.lineWidth = 1
    ctx.strokeStyle = '#ffffff19'
    ctx.fillStyle = muted
    ctx.font = '10px "Segoe UI", sans-serif'
    ctx.textAlign = 'right'
    for (let db = 0; db >= floorDb; db -= height < 170 ? 24 : 12) {
      const row = Math.round(y(db)) + 0.5
      line(left, row, right, row)
      ctx.fillText(String(db), left - 6, row + 3)
    }
    ctx.textAlign = 'center'
    for (const hz of ticks) {
      if (width < 380 && (hz === 200 || hz === 2000 || hz === 10000)) continue
      const col = Math.round(x(hz)) + 0.5
      line(col, 12, col, bottom)
      ctx.fillText(hz >= 1000 ? hz / 1000 + 'k' : String(hz), col, height - 4)
    }
  }

  function trace(values: Float32Array, filled: boolean) {
    ctx.beginPath()
    ctx.moveTo(left, y(values[left]))
    for (let col = left + 1; col <= right; col++) ctx.lineTo(col, y(values[col]))
    ctx.lineJoin = 'round'
    ctx.strokeStyle = filled ? accent : '#f7f0e87a'
    ctx.lineWidth = filled ? 1.65 : 1
    ctx.stroke()
    if (filled) {
      ctx.lineTo(right, bottom)
      ctx.lineTo(left, bottom)
      ctx.fillStyle = fill
      ctx.globalAlpha = 0.45
      ctx.fill()
      ctx.globalAlpha = 1
    }
  }

  function focusAt(offset: number) {
    const nearest = peaks.find(p => Math.abs(x(p.hz) - offset) < 11)
    return nearest?.hz ?? frequencyAt(clamp((offset - left) / (right - left)))
  }
  plot.onpointermove = event => { cursor = focusAt(event.offsetX) }
  plot.onpointerleave = () => { cursor = 0 }
  plot.onclick = event => {
    if (!audio.live || filter.dragged) return
    const hz = focusAt(event.offsetX)
    setRoot(root && Math.abs(x(root) - x(hz)) < 12 ? 0 : hz)
  }
  plot.ondblclick = () => setRoot(0)

  function markers() {
    if (root) {
      ctx.setLineDash([3, 4])
      for (let n = 1; n <= 10 && n * root <= highHz; n++) {
        const col = x(n * root)
        ctx.strokeStyle = n === 1 ? cream : '#f7f0e85c'
        line(col, 12, col, bottom)
        ctx.fillStyle = cream
        if (width > 640 || n <= 4) ctx.fillText(n + '×', col, bottom - 5)
      }
      ctx.setLineDash([])
    }
    if (cursor) {
      ctx.strokeStyle = '#ffffff80'
      line(x(cursor), 12, x(cursor), bottom)
    }
    ctx.font = '11px "Segoe UI", sans-serif'
    const labels: { x: number, y: number }[] = []
    for (const peak of peaks) {
      const col = x(peak.hz), row = y(peak.db)
      ctx.fillStyle = cream
      ctx.beginPath()
      ctx.arc(col, row, 2.25, 0, Math.PI * 2)
      ctx.fill()
      const cx = clamp(col, left + 15, width - 32)
      let cy = Math.max(12, row - 7)
      while (cy >= 12 && labels.some(old => Math.abs(old.x - cx) < 55 && Math.abs(old.y - cy) < 15)) cy -= 16
      if (cy < 12) continue
      labels.push({ x: cx, y: cy })
      if (row - cy > 12) {
        ctx.strokeStyle = '#ffffff88'
        line(col, cy + 3, col, row - 3)
      }
      ctx.fillStyle = '#10100fe0'
      ctx.fillRect(cx - 27, cy - 11, 54, 14)
      ctx.fillStyle = cream
      ctx.fillText(frequency(peak.hz), cx, cy)
    }
    const hz = cursor || root || peaks[0]?.hz
    const db = hz ? bins[Math.round(hz / step)] : -Infinity
    const text = hz ? frequency(hz) + '  ·  ' + (db > floorDb ? db.toFixed(1) : '−∞') + ' dB' : 'No signal'
    if (output.textContent !== text) output.textContent = text
  }

  function draw(now: number, hidden: boolean) {
    if (panel.hidden || hidden || document.hidden) {
      audio.spectrumTap(false)
      return
    }
    if (!width || now - lastFrame < 31) return
    const elapsed = Math.min(1, (now - lastFrame) / 1000)
    lastFrame = now
    grid()
    const analyser = audio.spectrumTap(true)
    if (!analyser) {
      filter.draw(ctx, accent, left, right, bottom)
      return
    }
    // The logarithmic projection only changes on resize or input format changes.
    const spacing = analyser.context.sampleRate / analyser.fftSize
    if (step !== spacing || bins.length !== analyser.frequencyBinCount) {
      if (bins.length !== analyser.frequencyBinCount) bins = new Float32Array(analyser.frequencyBinCount)
      step = spacing
      firstBin = Math.max(1, Math.floor(lowHz / step))
      columns = new Uint16Array(Math.min(bins.length, Math.ceil(highHz / step) + 1))
      for (let i = firstBin; i < columns.length; i++) {
        columns[i] = clamp(Math.round(x(i * step)), left, right)
      }
    }
    analyser.getFloatFrequencyData(bins)
    if (now - lastLabels > 140) {
      peaks = findPeaks(bins, step, right - left)
      lastLabels = now
    }
    // Keep the strongest bin per pixel at the treble end. Interpolate sparse
    // bass bins on the log axis so narrow peaks don't fall through the grid.
    live.fill(-Infinity)
    for (let i = firstBin; i < columns.length; i++) {
      const col = columns[i]
      live[col] = Math.max(floorDb, live[col], bins[i])
    }
    let prior = left
    for (let col = left; col <= right; col++) {
      if (live[col] === -Infinity) continue
      for (let j = prior + 1; j < col; j++) {
        live[j] = live[prior] + (live[col] - live[prior]) * (j - prior) / (col - prior)
      }
      prior = col
    }
    for (let col = left; col <= right; col++) hold[col] = Math.max(live[col], hold[col] - 16 * elapsed)
    trace(hold, false)
    trace(live, true)
    markers()
    filter.draw(ctx, accent, left, right, bottom)
  }

  return { refresh, draw, setAccent, panel }
}
