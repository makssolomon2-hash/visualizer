import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SceneCycle } from '../src/scene-cycle.ts'
import { BeatClock } from '../src/timing.ts'

test('scene cycle is opt-in and waits for a beat once its interval expires', () => {
  const cycle = new SceneCycle()
  assert.equal(cycle.advance(60000, false, false, true), false)
  assert.equal(cycle.progress, 0)
  cycle.enabled = true
  cycle.restart(60000)
  assert.equal(cycle.advance(75000, false, false, true), false)
  assert.equal(cycle.progress, 0.5)
  assert.equal(cycle.advance(90000, false, false, false), false)
  assert.equal(cycle.progress, 1)
  assert.equal(cycle.advance(90400, false, false, true), true)
  assert.equal(cycle.progress, 0)
  assert.equal(cycle.advance(90410, false, false, false), false)
})

test('paused and blacked out time is excluded and a private cue restarts the interval', () => {
  const cycle = new SceneCycle()
  cycle.seconds = 5
  cycle.enabled = true
  cycle.restart(1000)
  cycle.advance(3000, false, false, true)
  assert.equal(cycle.advance(15000, true, false, true), false)
  assert.equal(cycle.progress, 0.4)
  assert.equal(cycle.advance(17999, false, false, true), false)
  assert.equal(cycle.advance(18000, false, false, true), true)
  assert.equal(cycle.advance(25000, false, true, true), false)
  assert.equal(cycle.progress, 0)
  assert.equal(cycle.advance(28000, false, false, true), false)
  cycle.restart(28500)
  assert.equal(cycle.advance(30000, false, false, true), false)
  assert.equal(cycle.advance(33500, false, false, true), true)
})

test('bar intervals start on beat one and stay on the grid across late frames', () => {
  for (const bars of [4, 8, 16, 32]) {
    const cycle = new SceneCycle()
    cycle.enabled = true
    cycle.bars = bars
    const step = (beat, down = true) => cycle.advance(beat * 500, false, false, down, beat)
    assert.equal(step(3.2, false), false)
    assert.equal(step(4), false)
    assert.equal(cycle.progress, 0)
    assert.equal(step(4 + 2 * bars), false)
    assert.equal(cycle.progress, 0.5)
    assert.equal(step(4 + 4 * bars - 0.01, false), false)
    assert.equal(step(4 + 4 * bars + 0.18), true)
    assert.equal(cycle.progress, 0)
    assert.equal(step(4 + 4 * bars + 0.2, false), false)
    assert.equal(step(4 + 8 * bars), true)
  }
})

test('tempo changes stretch bar intervals and a clock reset starts a new phrase', () => {
  const clock = new BeatClock(0)
  clock.change(120, 0)
  const cycle = new SceneCycle()
  cycle.enabled = true
  cycle.bars = 4
  const step = (now, down = true) => cycle.advance(now, false, false, down, clock.beats(now))
  assert.equal(step(25, false), false)
  clock.change(60, 4000)
  assert.equal(step(8000), false)
  assert.equal(cycle.progress, 0.75)
  assert.equal(step(12000), true)
  assert.equal(step(24000), false)
  clock.sync(24000)
  assert.equal(step(24000), false)
  assert.equal(cycle.progress, 0)
  assert.equal(step(28000), false)
  assert.equal(step(40000), true)
})

test('pause preserves bar progress and cue and manual changes start new intervals', () => {
  const cycle = new SceneCycle()
  cycle.enabled = true
  cycle.bars = 4
  const step = (beat, pause = false, cue = false) => cycle.advance(beat * 500, pause, cue, true, beat)
  assert.equal(step(0), false)
  assert.equal(step(9), false)
  assert.equal(step(20, true), false)
  assert.equal(cycle.progress, 9 / 16)
  assert.equal(step(24), false)
  assert.equal(cycle.progress, 9 / 16)
  assert.equal(step(31), false)
  assert.equal(step(32), true)
  assert.equal(step(48, false, true), false)
  assert.equal(cycle.progress, 0)
  assert.equal(step(50), false)
  assert.equal(step(64), false)
  cycle.restart(32500)
  assert.equal(step(65), false)
  assert.equal(step(68), false)
  assert.equal(step(84), true)
})
