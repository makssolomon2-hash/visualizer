import test from 'node:test'
import assert from 'node:assert/strict'
import { BeatClock, TapTempo, FlashGate } from '../src/timing.ts'
import { Spectrum, FFT_SIZE } from '../src/spectrum.ts'
import { Geometry, FRAME_LIMIT } from '../src/geometry.ts'

test('BPM changes preserve phase and stay within the slider bounds', () => {
  const clock = new BeatClock(100)
  clock.change(10, 100)
  assert.equal(clock.bpm, 60)
  assert.equal(clock.beats(1600), 1.5)
  clock.change(240, 1600)
  assert.equal(clock.bpm, 220)
  assert.equal(clock.beats(1600), 1.5)
  assert.equal(clock.beats(61600), 221.5)
  clock.change(NaN, 61600)
  assert.equal(clock.bpm, 220)
  clock.sync(61600)
  assert.equal(clock.beats(61600), 0)
  assert.equal(clock.motion(61600), 221.5)
})

test('auto sync aligns to a measured kick without moving geometry or losing the bar', () => {
  const clock = new BeatClock(0)
  const motion = clock.motion(1000)
  clock.follow(120, 980, 1000, true)
  assert.equal(clock.motion(1000), motion)
  assert.ok(Math.abs(clock.beats(980)) < 1e-10)
  assert.ok(Math.abs(clock.beats(1480) - 1) < 1e-10)
  const before = clock.beats(1500)
  clock.follow(120, 1500, 1520, false)
  assert.ok(clock.beats(1500) > 1 && clock.beats(1500) < before)
  assert.equal(clock.bpm, 120)
  assert.ok(Math.abs(clock.beats(6520) - clock.beats(1520) - 10) < 1e-10)
})

test('tap tempo drops double hits, trims outliers, and starts fresh after a pause', () => {
  const taps = new TapTempo()
  assert.equal(taps.tap(0), undefined)
  assert.equal(taps.tap(30), undefined)
  assert.equal(taps.tap(500), 120)
  taps.tap(1000)
  taps.tap(1450)
  assert.equal(taps.tap(2000), 120)
  assert.equal(taps.tap(4000), undefined)
  assert.equal(taps.tap(4400), 150)
})

test('flashes default to off, decay, and respect their cooldown even after toggling', () => {
  const flash = new FlashGate()
  assert.equal(flash.sample(0, true), 0)
  flash.enabled = true
  assert.equal(flash.sample(10, true), 1)
  assert.equal(flash.sample(90, false), 0.25)
  assert.equal(flash.sample(170, true), 0)
  flash.enabled = false
  flash.sample(200, true)
  flash.enabled = true
  assert.equal(flash.sample(659, true), 0)
  assert.equal(flash.sample(660, true), 1)
})

function bins(hz, db, rate = 48000) {
  const buffer = new Float32Array(FFT_SIZE / 2).fill(-Infinity)
  buffer[Math.round(hz * FFT_SIZE / rate)] = db
  return buffer
}

test('bass, mids, and treble read only their own bands at different sample rates', () => {
  for (const rate of [44100, 48000, 96000]) {
    const groups = { bass: 90, mids: 880, highs: 7100 }
    for (const [target, freq] of Object.entries(groups)) {
      const meter = new Spectrum(rate)
      meter.update(bins(freq, -24, rate), 10, 0.1, 0.6)
      for (const name in groups) {
        if (target === name) assert.ok(meter[name] > 0.4)
        else assert.equal(meter[name], 0)
      }
      assert.equal(meter.kick, target === 'bass')
    }
  }
})

test('sensitivity boosts weak input, and sustained bass gives one decaying pulse', () => {
  const meter = new Spectrum(48000)
  const data = bins(85, -55)
  meter.update(data, 0, 0.016, 0)
  assert.equal(meter.bass, 0)
  meter.update(data, 16, 0.016, 1)
  assert.equal(meter.pulse, 1)
  for (let i = 2; i < 80; i++) {
    meter.update(data, i * 16, 0.016, 1)
    assert.equal(meter.kick, false)
  }
  assert.ok(meter.pulse < 0.001)
  for (let i = 80; i < 105; i++) meter.update(null, i * 16, 0.016, 1)
  meter.update(data, 1680, 0.016, 1)
  assert.equal(meter.kick, true)
})

test('kick detection still sees attacks over bass that saturates the visual envelope', () => {
  const meter = new Spectrum(48000)
  const loud = bins(95, -20)
  for (let i = 0; i < 80; i++) meter.update(loud, i * 16, 0.016, 1)
  assert.ok(meter.bass > 0.99 && meter.bass <= 1)
  assert.equal(meter.kick, false)
  meter.update(bins(95, -6), 1280, 0.016, 1)
  assert.equal(meter.kick, true)
})

test('silent beats animate the five frames and audio expands and twists them', () => {
  const mesh = new Geometry()
  function pose(b, bass = 0, mid = 0, kick = 0) {
    mesh.compose('triangles', 1672, 941, b, b, 0, bass, mid, kick)
    return mesh.shape.slice()
  }
  const first = pose(0)
  assert.equal(mesh.count, 5)
  assert.equal(mesh.sides, 3)
  assert.ok(Math.abs(first[0] - 547) < 3)
  assert.ok(first[0] > pose(0.5)[0])
  assert.notEqual(first[2], pose(2)[2])
  assert.ok(pose(0, 1)[0] > first[0])
  assert.ok(pose(0, 0, 0, 1)[0] > first[0])
  assert.notEqual(pose(2, 0, 1)[6], pose(2)[6])
})

test('triangle corners stay inside the stage across a full cycle at maximum reaction', () => {
  const mesh = new Geometry()
  for (const [w,h] of [[1672,941],[360,720],[650,650]]) {
    for (let i = 0; i < 2000; i++) {
      mesh.compose('triangles', w, h, i / 20, 0.065, 0, 1, 1, 1)
      for (let j = 0; j < 3; j++) {
        const a = mesh.shape[2] + j * 2 * Math.PI / 3
        const x = mesh.placement[0] + mesh.shape[0] * Math.cos(a)
        const y = mesh.placement[1] + mesh.shape[0] * Math.sin(a)
        assert.ok(x > 0 && x < w && y > 0 && y < h)
      }
    }
  }
})

test('orbital rings and tunnel stay within the instance budget in extended sets', () => {
  const mesh = new Geometry()
  for (const mode of ['rings','hexagons']) {
    for (const b of [0, 3.999, 4, 4.001, 99999.5]) {
      mesh.compose(mode, 1920, 1080, b, b, 0, 1, 1, 1)
      assert.ok(mesh.count >= 4 && mesh.count <= FRAME_LIMIT)
      assert.ok(mesh.shape.every(Number.isFinite))
      for (let i = 0; i < mesh.count * 4; i += 4) {
        assert.ok(mesh.shape[i] > mesh.shape[i+1] && mesh.shape[i+1] >= 0)
      }
    }
  }
})
