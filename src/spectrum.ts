import { clamp } from './timing.ts'
import { lowHz as MIN_HZ, highHz as MAX_HZ } from './frequencies.ts'

export const FFT_SIZE = 2048

// Blackman sidelobes can look like small peaks at maximum sensitivity.
// Ignore them when a much stronger peak sits just outside the selection.
function sidelobe(data: Float32Array, bin: number, db: number) {
  if (db > -50) return false
  const end = Math.min(data.length - 1, bin + 5)
  for (let i = Math.max(0, bin - 5); i <= end; i++) {
    if (data[i] > db + 50) return true
  }
  return false
}

// A tone spreads over several FFT bins. Gate on the interpolated peak
// frequency, so the shoulder of an excluded tone can't trigger a reaction.
function band(data: Float32Array, step: number, range: Spectrum, from: number, to: number, gain: number) {
  const low = Math.max(from, range.lowHz)
  const high = Math.min(to, range.highHz)
  if (high <= low) return 0
  const start = Math.max(1, Math.floor(low / step))
  const end = Math.min(data.length - 2, Math.ceil(high / step))
  let peak = -120
  let sum = 0
  for (let i = start; i <= end; i++) {
    const db = Math.max(data[i], -120)
    sum += db
    if (db <= peak || db < -105) continue
    const left = data[i - 1], right = data[i + 1]
    if (db <= left || db < right) continue
    const offset = Number.isFinite(left + right) ? 0.5 * (left - right) / (left - 2 * db + right) : 0
    const hz = Math.round((i + offset) * step)
    // Include both cutoff values and count a shared band edge only once.
    if (hz < low || hz > high || (hz === high && high < range.highHz)) continue
    if (sidelobe(data, i, db)) continue
    peak = db
  }
  if (peak === -120) return 0
  // A small broadband contribution keeps hats responsive.
  const level = peak * 0.86 + Math.min(peak, sum / (end - start + 1)) * 0.14
  return Math.max(0, (level + gain + 72) / 50)
}

function follow(current: number, target: number, dt: number, attack: number, release: number) {
  const tau = target > current ? attack : release
  return target + (current - target) * Math.exp(-dt / tau)
}

export class Spectrum {
  bass = 0
  mids = 0
  highs = 0
  pulse = 0
  kick = false
  private baseline = 0
  private previous = 0
  private lastKick = -Infinity
  private sampleRate: number
  private hasInput = false
  private prime = false
  lowHz = MIN_HZ
  highHz = MAX_HZ
  fftSize = FFT_SIZE

  constructor(sampleRate: number, low = MIN_HZ, high = MAX_HZ) {
    this.sampleRate = sampleRate
    this.setRange(low, high)
  }

  setRange(low: number, high: number) {
    if (!Number.isFinite(low) || !Number.isFinite(high)) return
    low = clamp(Math.round(low), MIN_HZ, MAX_HZ)
    high = clamp(Math.round(high), MIN_HZ, MAX_HZ)
    if (low >= high || (low === this.lowHz && high === this.highHz)) return
    this.lowHz = low
    this.highHz = high
    // Narrow selections need finer resolution at the low end. Keep the
    // original short window when the entire spectrum is selected.
    this.fftSize = low === MIN_HZ && high === MAX_HZ ? FFT_SIZE : this.sampleRate > 64000 ? 8192 : 4096
    this.bass = this.mids = this.highs = this.pulse = 0
    this.baseline = this.previous = 0
    this.kick = false
    this.prime = this.hasInput
  }

  update(data: Float32Array | null, now: number, dt: number, sensitivity: number) {
    const step = data ? this.sampleRate / (2 * data.length) : 0
    const db = (sensitivity - 0.5) * 54
    const bass = data ? band(data, step, this, MIN_HZ, 160, db) : 0
    const mids = data ? clamp(band(data, step, this, 160, 3000, db)) : 0
    const highs = data ? clamp(band(data, step, this, 3000, MAX_HZ, db + 6)) : 0
    this.hasInput = !!data
    // Moving a cutoff over a sustained tone isn't a new kick.
    if (this.prime) {
      this.baseline = this.previous = bass
      this.prime = false
    }
    // Require both an onset and excess over the slow bass envelope. A
    // sustained bass note shouldn't fire repeatedly on the cooldown.
    // Measure contrast before clipping the visual envelope. Even a loud
    // room with a fully expanded visual can still have clear kick attacks.
    this.kick = bass > 0.24 && bass > this.baseline + 0.105 &&
      bass > this.previous + 0.055 && now - this.lastKick >= 185
    if (this.kick) this.lastKick = now
    this.baseline = follow(this.baseline, bass, dt, 0.27, 0.22)
    this.previous = follow(this.previous, bass, dt, 0.055, 0.055)
    this.bass = follow(this.bass, clamp(bass), dt, 0.036, 0.21)
    this.mids = follow(this.mids, mids, dt, 0.066, 0.25)
    this.highs = follow(this.highs, highs, dt, 0.025, 0.15)
    this.pulse = this.kick ? 1 : this.pulse * Math.exp(-dt / 0.105)
  }
}
