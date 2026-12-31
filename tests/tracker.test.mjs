import test from 'node:test'
import assert from 'node:assert/strict'
import { BeatTracker } from '../src/tracker.ts'

test('four steady kicks lock to the direct pulse anywhere from 60 through 220 BPM', () => {
  for (let bpm = 60; bpm <= 220; bpm++) {
    const tracker = new BeatTracker()
    const step = 60_000 / bpm
    for (let i = 0; i < 10; i++) {
      const time = 20_000_000 + i * step
      assert.equal(tracker.update(time - 15, false), null)
      const estimate = tracker.update(time, true)
      if (i < 3) assert.equal(estimate, null)
      else {
        assert.equal(estimate.bpm, bpm)
        assert.ok(Math.abs(estimate.beatTime - time) < 0.001)
      }
    }
  }
})

test('frame timing jitter, skipped beats, and offbeat notes preserve the grid', () => {
  for (const bpm of [60, 85, 100, 128, 172, 210, 220]) {
    const tracker = new BeatTracker()
    const step = 60_000 / bpm
    for (let i = 0; i < 30; i++) {
      if (i === 6 || i === 17) continue
      const beat = i * step
      const time = Math.round(beat / 16.67) * 16.67
      const estimate = tracker.update(time, true)
      if (i > 4) {
        assert.ok(estimate, 'missing estimate at ' + bpm + ' BPM on beat ' + i)
        assert.ok(Math.abs(estimate.bpm - bpm) <= 2)
        assert.ok(Math.abs(estimate.beatTime - beat) <= 13)
      }
      if (step > 400 && (i === 8 || i === 23)) {
        assert.equal(tracker.update(beat + step / 2, true), null)
      }
    }
  }
})

test('reacquires a changed tempo, including half and double time', () => {
  const tracker = new BeatTracker()
  let time = 0
  for (const bpm of [120, 147, 90, 180, 90, 128, 132]) {
    let result
    for (let i = 0; i < 10; i++) {
      time += 60_000 / bpm
      result = tracker.update(time, true)
    }
    assert.equal(result?.bpm, bpm)
    assert.ok(Math.abs(result.beatTime - time) < 1)
  }
})

test('rejects accidental double hits, forgets old grids after silence or manual reset', () => {
  const tracker = new BeatTracker()
  for (const time of [0, 500, 1000, 1500]) {
    tracker.update(time, true)
    assert.equal(tracker.update(time + 80, true), null)
  }
  assert.equal(tracker.update(2000, true).bpm, 120)
  assert.equal(tracker.update(5300, false), null)
  for (const time of [5500, 5900, 6300]) assert.equal(tracker.update(time, true), null)
  assert.equal(tracker.update(6700, true).bpm, 150)
  tracker.reset()
  assert.equal(tracker.update(7100, true), null)
})

test('irregular attacks do not establish a beat or prevent locking to the next steady pattern', () => {
  const tracker = new BeatTracker()
  let time = 0
  for (const gap of [231, 311, 288, 773, 492, 867, 421, 561, 290, 300, 789, 220, 455, 290, 621]) {
    time += gap
    assert.equal(tracker.update(time, true), null)
  }
  for (let i = 1; i < 5; i++) tracker.update(time + i * 500, true)
  assert.equal(tracker.update(time + 2500, true)?.bpm, 120)
})

test('short fills between kicks do not switch a locked tempo to double time', () => {
  const tracker = new BeatTracker()
  for (let i = 0; i < 10; i++) tracker.update(i * 600, true)
  for (const beat of [9.5, 10, 10.5, 11, 11.5, 12, 13, 14]) {
    const result = tracker.update(beat * 600, true)
    if (result) assert.equal(result.bpm, 100)
  }
  assert.equal(tracker.update(15 * 600, true)?.bpm, 100)
})
