import { clamp } from './timing.ts'

export const FFT_SIZE = 2048

// Only work on the bins that will be displayed. A small contribution from
// broadband power keeps hats responsive without drowning out narrow tones.
function band(data: Float32Array, start: number, end: number, gain: number) {
  if (end <= start) return 0
  let peak = -120
  let sum = 0
  for (let i = start; i < end; i++) {
    const db = Math.max(data[i], -120)
    if (db > peak) peak = db
    sum += db
  }
  const level = peak * 0.86 + sum / (end - start) * 0.14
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
  private edges: number[]

  constructor(sampleRate: number) {
    this.edges = [35, 155, 180, 2600, 3600, 13500].map(
      hz => clamp(Math.ceil(hz * FFT_SIZE / sampleRate), 1, FFT_SIZE / 2)
    )
  }

  update(data: Float32Array | null, now: number, dt: number, sensitivity: number) {
    const e = this.edges
    const db = (sensitivity - 0.5) * 54
    const bass = data ? band(data, e[0], e[1], db) : 0
    const mids = data ? clamp(band(data, e[2], e[3], db)) : 0
    const highs = data ? clamp(band(data, e[4], e[5], db + 6)) : 0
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
