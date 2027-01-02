import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BeatClock } from '../src/timing.ts'
import { CatMotion } from '../src/cat-motion.ts'

const info = name => JSON.parse(readFileSync(new URL('../src/media/' + name + '.json', import.meta.url)))
const dance = info('dance')
const scuba = info('scuba')

test('Scuba lands on all four beats and Dance hits its standing accent at any tempo', () => {
  const cats = new CatMotion(dance.steps)
  const clock = new BeatClock(0)
  for (const bpm of [60, 87, 128, 157, 220]) {
    clock.change(bpm, 137)
    clock.sync(137)
    for (let i = 0; i <= 16; i++) {
      cats.advance(clock.beats(137 + i * 60000 / bpm), true)
      assert.equal(cats.scuba.from, [0, 11, 23, 34][i % 4])
      assert.equal(cats.scuba.mix, 0)
      assert.equal(cats.dance.from, i % 4 === 3 ? dance.steps : 0)
      assert.equal(cats.dance.mix, 0)
    }
  }
})

test('interpolation stays inside each sheet and never dissolves into the standing pose', () => {
  const cats = new CatMotion(dance.steps)
  for (let i = -500; i < 2500; i++) {
    cats.advance(i / 500, true)
    for (const [pose, sheet] of [[cats.scuba, scuba], [cats.dance, dance]]) {
      assert.ok(pose.mix >= 0 && pose.mix < 1)
      for (const index of [pose.from, pose.to]) {
        assert.ok(index >= 0 && index < sheet.rows * sheet.columns)
        assert.ok(sheet.centers[index])
      }
    }
    assert.equal(cats.dance.to === dance.steps, cats.dance.from === dance.steps)
  }
  cats.advance(2.99, true)
  assert.equal(cats.dance.to, 0)
  cats.advance(3.5, true)
  assert.ok(cats.dance.lift > 0)
  cats.advance(3.99, true)
  assert.equal(cats.scuba.to, 0)
  cats.advance(4 - 1e-12, true)
  assert.equal(cats.dance.from, 0)
})

test('tempo changes keep phase, pause holds both cats, resume and sync pick up the beat', () => {
  const cats = new CatMotion(dance.steps)
  const clock = new BeatClock(0)
  clock.change(120, 0)
  const at = (ms, moving = true) => {
    cats.advance(clock.beats(ms), moving)
    return [{ ...cats.scuba }, { ...cats.dance }]
  }
  const first = at(0)
  const frame = at(235)
  assert.ok(frame.every(pose => pose.mix > 0))
  clock.change(165, 235)
  assert.deepEqual(at(235), frame)
  assert.deepEqual(at(2010, false), frame)
  assert.notDeepEqual(at(2010), frame)
  clock.sync(2030)
  assert.deepEqual(at(2030), first)
  clock.follow(119, 4200, 4300, true)
  assert.deepEqual(at(4200), first)
  assert.deepEqual(at(4200 + 240000 / 119), first)
})
