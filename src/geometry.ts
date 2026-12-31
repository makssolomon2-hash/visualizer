import { clamp } from './timing.ts'

export const TAU = 2 * Math.PI
export const FRAME_LIMIT = 24
const radii = [1, 0.691, 0.461, 0.294, 0.178]
const strokes = [0.164, 0.174, 0.198, 0.239, 0.331]
const rises = [0, 0.013, 0.021, 0.026, 0.029]
const sine = (beats: number, period: number) => Math.sin(TAU * beats / period)

export type Scene = 'triangles' | 'rings' | 'hexagons'

export class Geometry {
  // Two vec4 uniforms per instance, shared by every shape.
  readonly shape = new Float32Array(FRAME_LIMIT * 4)
  readonly placement = new Float32Array(FRAME_LIMIT * 4)
  count = 0
  sides = 3

  private frame(x: number, y: number, r: number, thickness: number, angle: number, white: number, sweep = TAU) {
    const j = this.count++ * 4
    this.shape[j] = r
    this.shape[j + 1] = r - thickness
    this.shape[j + 2] = angle
    this.shape[j + 3] = sweep
    this.placement[j] = x
    this.placement[j + 1] = y
    this.placement[j + 2] = white
  }

  compose(scene: Scene, width: number, height: number, motion: number, beat: number,
          spin: number, bass: number, mids: number, kick: number) {
    this.count = 0
    const x = width / 2
    const y = height / 2
    // Rounded attack, longer release, always driven by the selected BPM.
    const phase = beat - Math.floor(beat)
    const throb = Math.pow(0.5 + 0.5 * Math.cos(TAU * (phase - 0.065)), 5)
    const expansion = 1 + 0.023 * (throb - 0.75) + 0.074 * bass + 0.051 * kick

    if (scene === 'triangles') {
      this.sides = 3
      // The vertices of a rotating triangle extend farther on one axis
      // every 30 degrees. Compensate smoothly and track its optical center.
      const turn = TAU * motion / 96 + spin - 0.043 * sine(motion, 16)
      const tilt = Math.cos(3 * turn)
      const fitY = height * (0.511 + 0.07 * tilt * tilt)
      const fitX = width * (0.51 + 0.047 * (1 - tilt * tilt))
      const size = Math.min(fitX, fitY) * expansion / (1 + 0.05 * bass + 0.019 * kick)
      const centerX = x + size * Math.sin(3 * turn) * 0.194
      const centerY = y + size * tilt * 0.218
      const twist = -0.087 * Math.cos(TAU * motion / 16) - 0.012 * sine(motion, 8)
      for (let i = 0; i < 5; i++) {
        const depth = i / 4
        const wave = sine(motion, 16) * Math.cos(TAU * (motion - i) / 8)
        const r = size * radii[i] * (1 + depth * (0.065 * wave + 0.1 * bass - 0.19 * mids))
        const angle = turn - TAU / 4 + i * (twist + 0.142 * mids * sine(motion, 12))
        const weight = strokes[i] * (1 + 0.14 * mids + 0.06 * wave)
        this.frame(centerX - size * rises[i] * Math.sin(3 * turn),
          centerY - size * rises[i] * tilt, r, r * weight, angle, i % 2)
      }
    } else if (scene === 'rings') {
      this.sides = 384
      const unit = Math.min(width, height) * expansion / (1 + 0.045 * bass)
      const thick = unit * (0.0735 + 0.008 * mids)
      const turn = motion * TAU / 32 + spin
      // Sweep starts just past the opening, going clockwise in screen space.
      this.frame(x, y, unit * 0.454, thick, Math.PI + turn, 0,
        TAU * (11 / 12 - 0.035 * sine(motion, 8) - 0.044 * mids))
      this.frame(x, y, unit * (0.334 + 0.009 * sine(motion, 8)), thick, -turn * 1.5, 1,
        TAU * (0.75 + 0.06 * sine(motion, 12) - 0.062 * mids))
      const gap = TAU * (0.142 + 0.045 * sine(motion, 6) + 0.046 * mids)
      this.frame(x, y, unit * (0.216 + 0.008 * sine(motion, 4) + 0.009 * bass),
        thick, gap + turn * 2, 0, TAU - gap)
      const core = unit * (0.043 + 0.01 * throb + 0.022 * bass)
      this.frame(x, y, core, core, 0, 0)
    } else {
      this.sides = 6
      // Exponential depth gives constant apparent speed. Index frames by
      // absolute depth so the color and angle survive every wraparound.
      const travel = motion / 4
      const base = Math.floor(travel)
      const unit = Math.min(height, width * 0.85)
      const twist = 0.124 * sine(motion, 16) + 0.2 * mids
      // Extend behind the control dock and off the edges of wide projections.
      const far = Math.hypot(x, y) * 3
      for (let i = base - 8; i < base + FRAME_LIMIT - 8; i++) {
        const depth = i - travel
        const r = unit * 0.884 * Math.pow(0.613, depth) * expansion *
          (1 - 0.015 * sine(depth, 4))
        if (r > far) continue
        if (depth >= 6) break
        const emerge = clamp(6 - depth)
        const angle = motion * TAU / 96 + spin + depth * twist
        this.frame(x, y, r, r * (0.18 + mids * 0.046) * emerge, angle, Math.abs(i % 2))
      }
    }
  }
}
