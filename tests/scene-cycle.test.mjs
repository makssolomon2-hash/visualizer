import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SceneCycle } from '../src/scene-cycle.ts'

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
