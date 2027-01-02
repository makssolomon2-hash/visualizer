// The down positions in the de-duplicated Scuba cycle. Each interval is
// one beat even though the original bounces have slightly different lengths.
const bounces = [0, 11, 23, 34, 45]

export class Pose {
  from = 0
  to = 1
  mix = 0
  lift = 0

  between(frame: number, steps: number) {
    const index = Math.floor(frame)
    this.from = index % steps
    this.to = (index + 1) % steps
    this.mix = frame - index
    this.lift = 0
  }
}

// Absolute beat position keeps a late cue, a projector and a dropped frame
// on the same choreography. A pause holds these two pose records in place.
export class CatMotion {
  readonly scuba = new Pose()
  readonly dance = new Pose()
  private turnSteps: number

  constructor(turnSteps: number) {
    this.turnSteps = turnSteps
  }

  advance(beat: number, moving: boolean) {
    if (!moving) return
    // Floating point time can put an exact downbeat just before the cut.
    const nearest = Math.round(beat)
    if (Math.abs(beat - nearest) < 1e-9) beat = nearest
    const bar = beat - 4 * Math.floor(beat / 4)
    const i = Math.floor(bar)
    const phase = bar - i
    this.scuba.between(bounces[i] + (bounces[i + 1] - bounces[i]) * phase, bounces[4])

    if (i < 3) {
      this.dance.between(this.turnSteps * phase, this.turnSteps)
    } else {
      // The original jumps straight to a standing cat. Keep that cut,
      // with one small hop landing on the following downbeat.
      this.dance.from = this.dance.to = this.turnSteps
      this.dance.mix = 0
      this.dance.lift = 36 * Math.sin(Math.PI * phase) ** 2
    }
  }
}
