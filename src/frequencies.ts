import { clamp } from './timing.ts'

export const lowHz = 20
export const highHz = 20000
export const floorDb = -96
export const logPosition = (hz: number) => Math.log10(hz / lowHz) / 3
export const frequencyAt = (fraction: number) => lowHz * Math.pow(1000, fraction)
export type Peak = { hz: number, db: number }

// Interpolate the top of each local peak in dB. This avoids snapping the
// frequency readout to bins and separates distinct partials of a tone.
export function findPeaks(bins: Float32Array, step: number, width: number) {
  const strongest = new Map<number, Peak>()
  const end = Math.min(bins.length - 1, Math.ceil(highHz / step))
  for (let i = Math.max(1, Math.floor(lowHz / step)); i < end; i++) {
    const a = bins[i - 1], b = bins[i], c = bins[i + 1]
    if (!(b > -81 && b > a && b >= c)) continue
    const offset = Number.isFinite(a + c) ? clamp(0.5 * (a - c) / (a - 2 * b + c), -0.5, 0.5) : 0
    const hz = step * (i + offset)
    if (hz < lowHz || hz > highHz) continue
    const db = offset ? b - 0.25 * (a - c) * offset : b
    const group = Math.floor(logPosition(hz) * width / 24)
    if (db > (strongest.get(group)?.db ?? floorDb)) strongest.set(group, { hz, db })
  }
  const peaks: Peak[] = []
  for (const peak of [...strongest.values()].sort((a, b) => b.db - a.db)) {
    if (peaks.every(p => Math.abs(logPosition(p.hz) - logPosition(peak.hz)) * width > 28)) peaks.push(peak)
    if (peaks.length === 6) break
  }
  return peaks
}
