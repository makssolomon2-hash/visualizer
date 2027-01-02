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
  private kickAttack = 0
  private drive = 0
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
    const elapsed = Math.max(0, now - this.previousTime)
    this.previousMotion = clockMotion
    this.previousTime = now
    this.turn = 0
    if (this.paused) return

    this.time += elapsed
    // Smooth after the gain control as well as in the spectrum analyser.
    // This also covers changing the input, reaction level or frequency band.
    const dt = Math.min(100, elapsed)
    this.drive += (signal.mids * amount - this.drive) * (1 - Math.exp(-dt / 125))
    if (this.motion) {
      this.position += travel
      this.turn = this.drive * Math.min(travel, 0.25) * 0.17
      this.mids = this.pulse ? this.drive : 0
    }
    // Ease small Auto BPM corrections into the pulse. A deliberate sync to
    // another beat still lands immediately. Travel itself never resets.
    const error = this.beat === null ? 0 : this.beat + travel - beat
    const adjust = Math.abs(error) < 0.12 ? error * Math.exp(-dt / 85) : 0
    this.beat = this.pulse ? beat + adjust : null
    if (!this.pulse) {
      this.bass = this.kick = this.kickAttack = this.highs = this.light = 0
      return
    }
    this.bass += (signal.bass * amount - this.bass) * (1 - Math.exp(-dt / 72))
    this.highs += (signal.highs * amount - this.highs) * (1 - Math.exp(-dt / 34))
    // The detector jumps to 1 immediately. Two cascaded low-pass filters
    // give geometry a rounded attack without delaying tempo or flash events.
    // Integrate both together so a 120 Hz screen gets the same envelope.
    const target = signal.pulse * amount
    const step = dt / 46
    const decay = Math.exp(-step)
    const delta = this.kickAttack - target
    this.kick = target + (this.kick - target + step * delta) * decay
    this.kickAttack = target + delta * decay
    this.light = this.flash.sample(now, downbeat || (signal.kick && amount > 0))
  }

  update(look: Look) {
    look.update(this.time, this.turn, this.highs, this.light)
  }

  compose(mesh: Geometry, look: Look, width: number, height: number) {
    mesh.compose(look.scene, width, height, this.position - look.start, this.beat,
      look.spin, this.bass, this.mids, this.kick)
  }
}
