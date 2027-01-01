import { clamp } from './timing.ts'

// Count the time this scene is on air. Once due, cut on the next beat.
// Manual changes and private previews get a fresh interval.
export class SceneCycle {
  enabled = false
  seconds = 30
  private elapsed = 0
  private previous = 0

  restart(now: number) {
    this.elapsed = 0
    this.previous = now
  }

  get progress() { return clamp(this.elapsed / (this.seconds * 1000)) }

  advance(now: number, paused: boolean, preview: boolean, downbeat: boolean) {
    const delta = Math.max(0, now - this.previous)
    this.previous = now
    if (!this.enabled) return false
    if (preview) this.elapsed = 0
    else if (!paused) {
      this.elapsed += delta
      if (this.progress >= 1 && downbeat) {
        this.restart(now)
        return true
      }
    }
    return false
  }
}
