import { clamp, tempo } from './timing.ts'

type Estimate = { bpm: number, beatTime: number }

// Each pair of endpoints proposes a grid. Score the intervening attacks,
// allowing a missed beat or a stray bass note without favoring half/double time.
function fit(hits: number[], now: number, current: number) {
  let best = 3.5 // Start with four clean attacks or a longer, less precise run.
  let period = 0
  let beatTime = now
  for (let end = hits.length - 4; end >= 0; end--) {
    const length = hits.length - end
    const allowance = Math.floor((length - 1) / 3)
    for (let span = Math.max(3, length - 1 - allowance); span < length + allowance; span++) {
      const step = (now - hits[end]) / span
      if (step < 60_000 / 220 - 12 || step > 1012) continue
      const tolerance = clamp(0.09 * step, 32, 54)
      // Include the latest hit at (beat index 0, time 0). Fit relative
      // timestamps to retain precision over many hours of playback.
      let n = 1, x = 0, y = 0, xx = 0, xy = 0, error = 0
      for (let j = hits.length - 2; j >= end; j--) {
        const age = now - hits[j]
        const index = Math.round(age / step)
        const delta = Math.abs(age - index * step)
        if (delta > tolerance) continue
        n++
        x += index
        y += age
        xx += index * index
        xy += index * age
        error += delta / tolerance
      }
      const missing = span + 1 - n
      const extra = length - n
      if (n < 4 || missing > allowance || extra > allowance) continue
      // Require a longer run before interpreting short fills as double time.
      const bpm = 60_000 / step
      const continuity = Math.abs(bpm - current) < current * 0.04 ? 1.15 : 0
      const subdivision = Math.abs(bpm - 2 * current) < current * 0.08 ? 2.5 : 0
      const score = n - missing - 0.7 * extra - 0.65 * error + continuity - subdivision
      if (score <= best) continue
      best = score
      // Linear regression smooths frame timing jitter in both rate and phase.
      period = (n * xy - x * y) / (n * xx - x * x)
      beatTime = now - (y - period * x) / n
    }
  }
  return period ? { bpm: clamp(60_000 / period, 60, 220), beatTime } : null
}

export class BeatTracker {
  private hits: number[] = []
  private rate = 0
  private displayed = 0
  private lastMatch = -Infinity
  private pending = 0

  reset() {
    this.hits.length = 0
    this.rate = this.displayed = this.pending = 0
    this.lastMatch = -Infinity
  }

  update(now: number, onset: boolean): Estimate | null {
    if (!onset || !Number.isFinite(now)) return null
    const previous = this.hits.at(-1)
    if (previous !== undefined) {
      if (now - previous < 180) return null
      if (now - previous >= 2500) this.reset()
    }
    this.hits.push(now)
    if (this.hits.length > 10) this.hits.shift()
    const estimate = fit(this.hits, now, now - this.lastMatch < 3000 ? this.rate : 0)
    if (!estimate) return null

    const { bpm, beatTime } = estimate
    const jump = Math.abs(bpm - this.rate) > this.rate * 0.05
    // A genuine tempo jump should recur on the next beat. Hold through
    // isolated conflicting estimates, then switch without a long glide.
    if (jump && now - this.lastMatch < 3000 && Math.abs(bpm - this.pending) > bpm * 0.03) {
      this.pending = bpm
      return null
    }
    this.pending = 0
    this.lastMatch = now
    this.rate = jump ? bpm : this.rate + 0.5 * (bpm - this.rate)
    if (Math.abs(this.rate - this.displayed) > 0.72) this.displayed = tempo(this.rate)
    return { bpm: this.displayed, beatTime }
  }
}
