export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const tempo = (n: number) => clamp(Math.round(n), 60, 220)

// A beat anchor prevents tempo edits from rescaling already elapsed time.
// Sync moves the beat grid but never rewinds the rotation or the tunnel.
export class BeatClock {
  bpm = 128
  private anchor = 0
  private position = 0
  private offset = 0

  constructor(now: number) { this.anchor = now }

  motion(now: number) {
    return this.position + (now - this.anchor) * this.bpm / 60_000
  }

  beats(now: number) {
    return this.motion(now) + this.offset
  }

  change(value: number, now: number) {
    if (!Number.isFinite(value)) return
    this.position = this.motion(now)
    this.anchor = now
    this.bpm = tempo(value)
  }

  sync(now: number) {
    this.offset = -this.motion(now)
  }

  // Match a measured kick to the nearest beat without restarting a bar or
  // jumping the geometry. Only the initial lock needs a full phase reset.
  follow(bpm: number, kickTime: number, now: number, first: boolean) {
    this.change(bpm, now)
    if (first) return this.sync(kickTime)
    const beat = this.beats(kickTime)
    this.offset += clamp((Math.round(beat) - beat) * 0.4, -0.08, 0.08)
  }
}

export class TapTempo {
  private last = -Infinity
  private intervals: number[] = []

  tap(now: number) {
    const gap = now - this.last
    if (gap < 185) return
    this.last = now
    if (gap > 1250) {
      this.intervals.length = 0
      return
    }
    this.intervals.push(gap)
    if (this.intervals.length > 7) this.intervals.shift()
    // Trim the shortest and longest interval after five taps.
    const sorted = [...this.intervals].sort((a, b) => a - b)
    const take = sorted.length >= 4 ? sorted.slice(1, -1) : sorted
    return tempo(60_000 * take.length / take.reduce((a, b) => a + b, 0))
  }
}

export class FlashGate {
  enabled = false
  private last = -Infinity
  sample(now: number, hit: boolean) {
    if (this.enabled && hit && now - this.last >= 650) this.last = now
    return this.enabled ? Math.pow(clamp(1 - (now - this.last) / 160), 2) : 0
  }
}

// All full-background hits use one cooldown, including repeated taps,
// mode changes and manual beat resets. Never replay skipped beats.
export class Strobe {
  mode: 'off' | 'sync' | 'hold' = 'off'
  private last = -Infinity
  private until = -Infinity
  private immediate = false

  set(mode: Strobe['mode']) {
    this.mode = mode
    this.immediate = mode === 'hold'
    this.until = -Infinity
  }

  sample(now: number, beatIndex: number, newBeat: boolean, bpm: number) {
    if (this.mode === 'off') return false
    const accent = newBeat && (bpm <= 125 || beatIndex % 2 === 0)
    if ((this.immediate || accent) && now - this.last >= 460) {
      this.last = now
      this.until = now + 95
    }
    this.immediate = false
    return now < this.until
  }
}
