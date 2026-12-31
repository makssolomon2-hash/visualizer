import { clamp } from './timing.ts'

export const TAU = 2 * Math.PI
export const FRAME_LIMIT = 24
const radii = [1, 0.691, 0.461, 0.294, 0.178]
const strokes = [0.164, 0.174, 0.198, 0.239, 0.331]
const rises = [0, 0.013, 0.021, 0.026, 0.029]
const sine = (beats: number, period: number) => Math.sin(TAU * beats / period)

export type Scene = 'triangles' | 'rings' | 'hexagons' | 'bloom' | 'waves' | 'iris'

export class Geometry {
  // Two vec4 uniforms per instance. The last placement component is
  // reserved for the angular width of a blade or a wave's band index.
  readonly shape = new Float32Array(FRAME_LIMIT * 4)
  readonly placement = new Float32Array(FRAME_LIMIT * 4)
  count = 0
  sides = 3
  profile = 0

  private frame(x: number, y: number, r: number, thickness: number, angle: number, ink: number, sweep = TAU) {
    const j = this.count++ * 4
    this.shape[j] = r
    this.shape[j + 1] = r - thickness
    this.shape[j + 2] = angle
    this.shape[j + 3] = sweep
    this.placement[j] = x
    this.placement[j + 1] = y
    this.placement[j + 2] = ink
    this.placement[j + 3] = 0
  }

  compose(scene: Scene, width: number, height: number, motion: number, beat: number,
          spin: number, bass: number, mids: number, kick: number) {
    this.count = 0
    this.profile = 0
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
    } else if (scene === 'hexagons') {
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
    } else if (scene === 'bloom') {
      // Two offset quartets of circles open and fold into a rosette.
      this.sides = 256
      const size = Math.min(width, height) * expansion / (1 + 0.046 * bass)
      const phase = TAU * motion / 48 + spin
      const opening = 0.236 + 0.029 * sine(motion, 12) + 0.024 * bass
      for (let group = 0; group < 2; group++) {
        const sign = group === 0 ? 1 : -1
        const offset = opening + sign * 0.01 * sine(motion, 8)
        const reach = 0.448 + sign * 0.01 * sine(motion, 6)
        const turn = phase + group * TAU / 8 + sign * (0.1 + 0.1 * mids) * sine(motion, 16)
        for (let i = 0; i < 4; i++) {
          const angle = turn + i * TAU / 4
          this.frame(x + size * offset * Math.cos(angle), y + size * offset * Math.sin(angle),
            size * (reach - offset), size * (0.028 + 0.004 * throb + 0.005 * mids), 0, 1 - group)
        }
      }
    } else if (scene === 'waves') {
      // The shader spaces the strips along one moving centerline. Sharing
      // the local spacing keeps a black gap between neighboring ribbons.
      this.profile = 1
      this.sides = 320
      const cycles = clamp(width / height * 0.78, 0.85, 3.2) + 0.16 * sine(motion, 12) + 0.25 * mids
      const phase = TAU * motion / 8 + spin
      const amplitude = height * (0.144 + 0.02 * sine(motion, 8) + 0.03 * bass + 0.015 * throb)
      const spread = height * 0.208 * expansion
      for (let i = 0; i < 9; i++) {
        const j = this.count++ * 4
        this.shape[j] = amplitude
        this.shape[j + 1] = spread
        this.shape[j + 2] = phase
        this.shape[j + 3] = TAU * cycles
        this.placement[j] = 0.057 + 0.011 * mids
        this.placement[j + 1] = y
        this.placement[j + 2] = i % 2
        this.placement[j + 3] = (i - 4) / 4
      }
    } else {
      // Blades alternate in length around an aperture that responds to bass.
      this.profile = 2
      this.sides = 96
      const size = Math.min(width, height) * expansion / (1 + 0.04 * bass)
      const turn = motion * TAU / 48 + spin
      const bend = 0.86 + 0.64 * sine(motion, 16) + 0.46 * mids
      const aperture = size * (0.107 + 0.036 * sine(motion, 8) - 0.033 * bass)
      const pitch = TAU / 16
      for (let i = 0; i < 16; i++) {
        const tip = size * (i % 2 ? 0.386 + 0.052 * sine(motion, 6) : 0.449)
        this.frame(x, y, tip, tip - aperture, turn + i * pitch, i % 2, bend)
        this.placement[i * 4 + 3] = pitch * (0.59 + 0.072 * throb + 0.10 * mids)
      }
    }
  }
}
