import { clamp } from './timing.ts'

// Manual changes and private previews give the live scene a fresh interval.
export class SceneCycle {
  enabled = false
  seconds = 30
  bars = 0
  // Milliseconds for timed intervals, fractional beats for musical intervals.
  private elapsed = 0
  private previous = 0
  private firstBeat?: number

  restart(now: number) {
    this.elapsed = 0
    this.previous = now
    this.firstBeat = undefined
  }

  get progress() { return clamp(this.elapsed / (this.bars ? this.bars * 4 : this.seconds * 1000)) }

  advance(now: number, paused: boolean, preview: boolean, downbeat: boolean, beat = 0) {
    const delta = Math.max(0, now - this.previous)
    this.previous = now
    if (!this.enabled) return false
    if (preview || paused) {
      if (preview) this.elapsed = 0
      this.firstBeat = undefined
      return false
    }

    if (this.bars) {
      // Sync and a fresh Auto BPM lock both establish beat zero.
      if (downbeat && beat < 1) {
        this.firstBeat = 0
        this.elapsed = 0
      }
      // Start on the next bar, allowing an eighth of a beat for input and
      // frame latency. After a hold, preserve progress and realign to the grid.
      this.firstBeat ??= Math.ceil((beat - this.elapsed - 0.125) / 4) * 4
      this.elapsed = Math.max(this.elapsed, beat - this.firstBeat)
      if (Math.floor(beat) % 4 !== 0) return false
    } else this.elapsed += delta

    if (!downbeat || this.progress < 1) return false
    this.restart(now)
    if (this.bars) this.firstBeat = Math.floor(beat)
    return true
  }
}
