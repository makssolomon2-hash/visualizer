import test from 'node:test'
import assert from 'node:assert/strict'
import { Spectrum, FFT_SIZE } from '../src/spectrum.ts'

// Model a peak between bins, including the shoulders on either side.
function tones(size, rate, ...frequencies) {
  const data = new Float32Array(size / 2).fill(-Infinity)
  for (const hz of frequencies) {
    const center = hz * size / rate
    for (let i = Math.round(center) - 2; i <= Math.round(center) + 2; i++) {
      data[i] = Math.max(data[i], -20 - (i - center) ** 2 * 4)
    }
  }
  return data
}

test('only selected partials affect the visual channels and bass trigger', () => {
  for (const rate of [44100, 48000, 96000]) {
    for (const [low, high, expected] of [
      [20, 20000, [true, true, true]],
      [20, 160, [true, false, false]],
      [160, 3000, [false, true, false]],
      [3000, 20000, [false, false, true]],
      [100, 9000, [false, true, true]],
      [600, 900, [false, false, false]]
    ]) {
      const meter = new Spectrum(rate, low, high)
      meter.update(tones(meter.fftSize, rate, 80, 440, 8000), 0, 0.1, 0.6)
      assert.deepEqual([meter.bass > 0, meter.mids > 0, meter.highs > 0], expected)
      assert.equal(meter.kick, expected[0])
    }
  }
})

test('a loud out-of-range peak cannot leak into a narrow selection through nearby bins', () => {
  for (const [low, high] of [[40, 120], [440, 441]]) {
    for (const hz of [low - 1, low, high, high + 1]) {
      const meter = new Spectrum(48000, low, high)
      meter.update(tones(meter.fftSize, 48000, hz), 0, 0.1, 1)
      assert.equal(meter.bass + meter.mids > 0, hz >= low && hz <= high)
    }
  }
  const meter = new Spectrum(48000, 40, 120)
  const data = tones(meter.fftSize, 48000, 130)
  data[7] = -80 // A faint sidelobe at 82 Hz.
  meter.update(data, 0, 0.1, 1)
  assert.equal(meter.bass, 0)
  assert.equal(meter.kick, false)
})

test('moving a cutoff clears old envelopes without retriggering sustained bass', () => {
  const meter = new Spectrum(48000)
  assert.equal(meter.fftSize, FFT_SIZE)
  meter.update(tones(meter.fftSize, 48000, 80, 8000), 0, 0.1, 0.6)
  assert.equal(meter.kick, true)
  meter.setRange(160, 3000)
  assert.deepEqual([meter.bass, meter.highs, meter.pulse, meter.kick], [0, 0, 0, false])
  const held = tones(meter.fftSize, 48000, 80)
  meter.update(held, 1000, 0.1, 0.6)
  meter.setRange(40, 120)
  meter.update(held, 2000, 0.1, 0.6)
  assert.ok(meter.bass > 0)
  assert.equal(meter.kick, false)
  meter.update(tones(meter.fftSize, 48000), 2500, 0.5, 0.6)
  meter.update(held, 2600, 0.1, 0.6)
  assert.equal(meter.kick, true)
  meter.setRange(40, 120)
  assert.equal(meter.pulse, 1)
  meter.setRange(20, 20000)
  assert.equal(meter.fftSize, FFT_SIZE)
})
