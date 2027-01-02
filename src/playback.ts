import { FlashGate } from './timing.ts'
import type { Geometry } from './geometry.ts'
import type { Look } from './cues.ts'
import type { Spectrum } from './spectrum.ts'

// The beat clock keeps following the music. All canvases share this visual
// position and the same sampled audio, including the frame held by Pause.
export class Playback {
  motion = true
  pulse = true
  flash = new FlashGate()
  position = 0
  time = 0
  private frozen = false
  private previousMotion = 0
  private previousTime = 0
  private beat: number | null = 0
  private bass = 0
  private mids = 0
  private kick = 0
  private smoothKick = 0
  private smoothMids = 0
  private highs = 0
  private light = 0
  private turn = 0

  get paused() { return this.frozen || (!this.motion && !this.pulse) }

  togglePause() {
    this.frozen = !this.paused
    if (!this.motion && !this.pulse) this.motion = this.pulse = true
  }

  togglePulse() {
    this.pulse = !this.pulse
    if (!this.pulse) this.flash.enabled = false
  }

  advance(now: number, clockMotion: number, beat: number, downbeat: boolean,
          signal: Spectrum, amount: number) {
    const travel = clockMotion - this.previousMotion
    const elapsed = now - this.previousTime
    this.previousMotion = clockMotion
    this.previousTime = now
    this.turn = 0
    if (this.paused) return

    this.time += elapsed
    if (this.motion) {
      this.position += travel
      this.turn = signal.mids * amount * Math.min(elapsed, 100) * 0.00065
      this.mids = this.pulse ? signal.mids * amount : 0
      this.smoothMids = this.pulse
        ? this.mids + (this.smoothMids - this.mids) * Math.exp(-elapsed / 155) : 0
    }
    // A null beat disables the BPM pulse even when there is no audio input.
    this.beat = this.pulse ? beat : null
    const strength = this.pulse ? amount : 0
    this.bass = signal.bass * strength
    this.kick = signal.pulse * strength
    // A one-frame attack would move the outer edges of a tunnel by tens of pixels.
    const tau = this.kick > this.smoothKick ? 55 : 140
    this.smoothKick = this.pulse
      ? this.kick + (this.smoothKick - this.kick) * Math.exp(-elapsed / tau) : 0
    this.highs = signal.highs * strength
    this.light = this.pulse ? this.flash.sample(now, downbeat || (signal.kick && amount > 0)) : 0
  }

  update(look: Look) {
    look.update(this.time, this.turn, this.highs, this.light)
  }

  compose(mesh: Geometry, look: Look, width: number, height: number) {
    const smooth = look.scene === 'hexagons' || look.scene === 'knot' || look.scene === 'prism' ||
      look.scene === 'dunes' || look.scene === 'kaleidoscope'
    mesh.compose(look.scene, width, height, this.position - look.start, this.beat,
      look.spin, this.bass, smooth ? this.smoothMids : this.mids, smooth ? this.smoothKick : this.kick)
  }
}
