import test from 'node:test'
import assert from 'node:assert/strict'
import { Geometry, FRAME_LIMIT } from '../src/geometry.ts'

function tunnel(motion, w = 1920, h = 1080) {
  const mesh = new Geometry()
  mesh.compose('hexagons', w, h, motion, motion, 0, 0, 0, 0)
  return mesh
}

test('tunnel rims keep traveling forward through pulses and each four-beat wrap', () => {
  let previous = tunnel(0)
  for (let frame = 1; frame <= 60 * 40; frame++) {
    const next = tunnel(frame / 60)
    const shift = frame % 240 === 0 ? 4 : 0
    for (let j = 0; j + shift < previous.count * 4; j += 4) {
      const k = j + shift
      const ratio = next.shape[j] / previous.shape[k]
      assert.ok(ratio > 1 && ratio < 1.004, 'outer rim stalled, reversed or jumped')
      assert.ok(next.shape[j + 1] > previous.shape[k + 1])
      const rotation = next.shape[j + 2] - previous.shape[k + 2]
      assert.ok(rotation > 0 && rotation < 0.003, 'rotation reversed or jumped')
      assert.equal(next.placement[j + 2], previous.placement[k + 2])
    }
    previous = next
  }
})

test('new layers fade in at full thickness and old layers leave offscreen', () => {
  for (const [w, h] of [[320, 900], [1920, 1080], [5120, 720]]) {
    for (const wrap of [4, 96, 1_000_000]) {
      const before = tunnel(wrap - 0.0001, w, h)
      const after = tunnel(wrap, w, h)
      assert.ok(before.shape[1] * Math.cos(Math.PI / 6) > Math.hypot(w, h) / 2)
      const last = after.count * 4 - 1
      assert.equal(after.placement[last], 1)
      assert.ok(after.shape[last - 2] < after.shape[last - 3] * 0.85)
      assert.equal(tunnel(wrap + 2, w, h).placement[last], 0.5)
      for (let j = 0; j < last - 3; j += 4) {
        assert.ok(Math.abs(after.shape[j] / before.shape[j + 4] - 1) < 0.00002)
        const angleDelta = after.shape[j + 2] - before.shape[j + 6]
        assert.ok(Math.cos(angleDelta) > 0.999999)
        assert.equal(after.placement[j + 2], before.placement[j + 6])
      }
    }
  }
})

test('loud hits widen strokes without displacing inner rims or colliding', () => {
  const quiet = new Geometry(), loud = new Geometry()
  for (let beat = 0; beat < 40; beat += 0.125) {
    quiet.compose('hexagons', 1920, 1080, beat, beat, 0, 0, 0, 0)
    loud.compose('hexagons', 1920, 1080, beat, beat, 0, 1, 1, 1)
    assert.ok(loud.count <= FRAME_LIMIT)
    assert.equal(quiet.count, loud.count)
    for (let j = 0; j < loud.count * 4; j += 4) {
      assert.ok(loud.shape[j] > quiet.shape[j])
      assert.equal(loud.shape[j + 1], quiet.shape[j + 1])
      if (j === 0) continue
      assert.ok(loud.shape[j] < loud.shape[j - 3] * Math.cos(Math.PI / 6))
      assert.notEqual(loud.placement[j + 2], loud.placement[j - 2])
    }
  }
})
