import type { Scene } from './geometry.ts'
import { Palette } from './palettes.ts'

export type Boundary = 'beat' | 'bar'
export type Overlay = 'scuba' | 'dance' | null

export class Look {
  scene: Scene
  overlay: Overlay = null
  palette = new Palette()
  start = 0
  spin = 0

  constructor(scene: Scene) {
    this.scene = scene
  }

  copy() {
    const look = new Look(this.scene)
    look.overlay = this.overlay
    look.palette = this.palette.copy()
    look.start = this.start
    look.spin = this.spin
    return look
  }

  update(now: number, turn: number, highs: number, flash: number) {
    this.spin += turn
    this.palette.update(now, highs, flash)
  }
}

// The preview and the live look share one transport, but keep independent
// animation offsets and palette fades. Taking a cue swaps the entire look.
export class CueDeck {
  live: Look
  preview: Look | null = null
  queued: Boundary | null = null
  private target = Infinity

  constructor(scene: Scene) {
    this.live = new Look(scene)
  }

  get selected() {
    return this.preview ?? this.live
  }

  begin() {
    this.preview ??= this.live.copy()
  }

  private disarm() {
    this.queued = null
    this.target = Infinity
  }

  selectScene(scene: Scene, motion: number) {
    const look = this.selected
    if (look.scene === scene) return
    this.disarm()
    look.scene = scene
    look.start = motion
    look.spin = 0
  }

  selectPalette(index: number, now: number, immediate = false) {
    this.disarm()
    this.selected.palette.select(index, now, immediate)
  }

  selectOverlay(value: Overlay) {
    if (this.selected.overlay === value) return
    this.disarm()
    this.selected.overlay = value
  }

  cancel() {
    this.preview = null
    this.disarm()
  }

  take() {
    if (!this.preview) return false
    this.live = this.preview
    this.cancel()
    return true
  }

  queue(boundary: Boundary, beat: number) {
    if (!this.preview) return
    // Store beats, not a wall-clock deadline, so tempo changes are honored.
    const interval = boundary === 'bar' ? 4 : 1
    this.target = (Math.floor(beat / interval) + 1) * interval
    this.queued = boundary
  }

  advance(beat: number, downbeatReset = false) {
    return this.queued !== null && (downbeatReset || beat >= this.target) && this.take()
  }
}
