import { clamp } from './timing.ts'

export const palettes = [
  { name: 'Apricot', colors: [254, 164, 108, 247, 240, 232] },
  { name: 'Glacier', colors: [76, 195, 255, 202, 249, 246] },
  { name: 'Orchid',  colors: [174, 132, 255, 255, 165, 221] },
  { name: 'Citrus',  colors: [195, 246, 85, 105, 240, 194] },
  { name: 'Ember',   colors: [255, 92, 83, 255, 206, 111] },
  { name: 'Mono',    colors: [157, 157, 157, 249, 249, 249] }
] as const

// Each look has its own fade. Copy every buffer when cueing mid-transition.
export class Palette {
  index = 0
  readonly ink = new Float32Array(6)
  private base = new Float32Array(palettes[0].colors)
  private from = new Float32Array(6)
  private changedAt = -Infinity

  copy() {
    const palette = new Palette()
    palette.index = this.index
    palette.changedAt = this.changedAt
    palette.base.set(this.base)
    palette.from.set(this.from)
    palette.ink.set(this.ink)
    return palette
  }

  select(index: number, now: number, immediate = false) {
    this.index = (index % palettes.length + palettes.length) % palettes.length
    if (immediate) {
      this.base.set(palettes[this.index].colors)
      this.changedAt = -Infinity
      return
    }
    this.from.set(this.base)
    this.changedAt = now
  }

  update(now: number, highs: number, flash: number) {
    const t = clamp((now - this.changedAt) / 280)
    const blend = t * t * (3 - 2 * t)
    const target = palettes[this.index].colors
    const light = (1 + 0.042 * highs + 0.045 * flash) / 255
    const glow = Math.min(1, 0.4 * highs + 0.78 * flash)
    for (let i = 5; i >= 0; i--) {
      if (this.changedAt !== -Infinity) this.base[i] = this.from[i] + (target[i] - this.from[i]) * blend
      const color = this.base[i]
      const peak = i < 3 ? Math.max(color, this.base[i + 3], 210) : 255
      this.ink[i] = Math.min(1, (color + (peak - color) * glow * (i < 3 ? 1 : 0.52)) * light)
    }
    if (t === 1) this.changedAt = -Infinity
  }
}
