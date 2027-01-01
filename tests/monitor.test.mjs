import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Strobe } from '../src/timing.ts'
import { findPeaks, frequencyAt, logPosition } from '../src/frequencies.ts'
import { sourceName } from '../src/audio-input.ts'

test('log scale spans three decades and a frequency can be read back at its x position', () => {
  for (const hz of [20, 55, 110, 440, 2200, 10000, 20000]) {
    assert.ok(Math.abs(frequencyAt(logPosition(hz)) - hz) < 1e-8)
  }
  assert.equal(logPosition(20), 0)
  assert.equal(logPosition(20000), 1)
})

test('interpolates fundamentals and overtones between bins and rejects silence', () => {
  for (const rate of [44100, 48000, 96000]) {
    const bins = new Float32Array(rate > 64000 ? 16384 : 8192).fill(-Infinity)
    const step = rate / (2 * bins.length)
    assert.deepEqual(findPeaks(bins, step, 900), [])
    const tones = [220, 440, 660, 880]
    for (const [i, hz] of tones.entries()) {
      const center = hz / step
      for (let bin = Math.round(center) - 1; bin <= Math.round(center) + 1; bin++) {
        bins[bin] = -20 - i * 5 - 4 * (bin - center) ** 2
      }
    }
    const peaks = findPeaks(bins, step, 900)
    assert.deepEqual(peaks.map(p => Math.round(p.hz)), tones)
    assert.deepEqual(peaks.map(p => Math.round(p.db)), [-20, -25, -30, -35])
  }
})

test('shows available input names and keeps private capture identifiers out of the label', () => {
  const name = (audio, video, displaySurface, origin) => sourceName({ kind: 'system' }, {
    getAudioTracks: () => [{ label: audio }],
    getVideoTracks: () => [{ label: video, getSettings: () => ({ displaySurface }), getCaptureHandle: () => ({ origin }) }]
  })
  assert.equal(name('System Audio', 'Deck 1', 'window'), 'Deck 1')
  assert.equal(name('Tab audio', 'web-contents-media-stream://ABC', 'browser'), 'Tab audio')
  assert.equal(name('Tab audio', 'web-contents-media-stream://ABC', 'browser', 'https://dj.example'), 'dj.example')
  assert.equal(name('System Audio', 'window:14:0', 'window'), 'Window audio')
  assert.equal(name('', 'screen:0:1', 'monitor'), 'Entire screen')
  assert.equal(name('Named audio source', '', 'window'), 'Named audio source')
  assert.equal(sourceName({ kind: 'mic' }, { getAudioTracks: () => [{label:'USB input 1'}] }), 'USB input 1')
})

test('strobe starts off and uses soft pulses between full accents at fast tempos', () => {
  const gate = new Strobe()
  assert.equal(gate.sample(0, 0, true, 120), 0)
  gate.set('sync')
  assert.equal(gate.sample(10, 0, false, 120), 0)
  assert.equal(gate.sample(500, 1, true, 120), 1)
  assert.equal(gate.sample(594, 1, false, 120), 1)
  assert.equal(gate.sample(595, 1, false, 120), 0)
  assert.equal(gate.sample(1000, 2, true, 120), 1)
  assert.equal(gate.sample(1500, 3, true, 160), 0.24)
  assert.equal(gate.sample(1875, 4, true, 160), 1)
})

test('holding starts immediately, release is instant and rearming cannot bypass the cooldown', () => {
  const gate = new Strobe()
  gate.set('hold')
  assert.equal(gate.sample(0, 1, false, 120), 1)
  gate.set('off')
  assert.equal(gate.sample(1, 1, false, 120), 0)
  gate.set('hold')
  assert.equal(gate.sample(10, 1, false, 120), 0)
  gate.set('sync')
  assert.equal(gate.sample(459, 0, true, 120), 0)
  assert.equal(gate.sample(460, 0, true, 120), 1)
})

test('strobe follows all five divisions across the BPM range with a shared full-flash limit', () => {
  for (const bpm of [60, 120, 128, 220]) {
    for (const division of [1, 2, 4, 8, 16]) {
      const gate = new Strobe()
      gate.setDivision(division)
      gate.set('sync')
      let full = -Infinity
      for (let i = 0; i < 128; i++) {
        const beat = i / 16
        const now = beat * 60000 / bpm
        const value = gate.sample(now, beat, i % 16 === 0, bpm)
        if (i % (64 / division) === 0) {
          assert.ok(value > 0)
          if (value === 1) {
            assert.ok(now - full >= 460)
            full = now
          }
        } else if (i % (64 / division) >= 32 / division) assert.equal(value, 0)
      }
    }
  }
})

test('live division changes follow the next grid slot and resync resets the bar', () => {
  const gate = new Strobe()
  gate.set('sync')
  assert.equal(gate.sample(0, 0, true, 120), 1)
  gate.setDivision(8)
  assert.equal(gate.sample(150, 0.3, false, 120), 0)
  assert.equal(gate.sample(250, 0.5, false, 120), 0.24)
  gate.setDivision(1)
  assert.equal(gate.sample(500, 1, true, 120), 0)
  assert.equal(gate.sample(1000, 2, true, 120), 0)
  assert.equal(gate.sample(1100, 0, true, 120), 1)
})
