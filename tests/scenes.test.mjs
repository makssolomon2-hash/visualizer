import test from 'node:test'
import assert from 'node:assert/strict'
import { Geometry, FRAME_LIMIT } from '../src/geometry.ts'
import { palettes, Palette } from '../src/palettes.ts'

test('all scenes animate, respond to the mic, and stay within the WebGL batch', () => {
  const mesh = new Geometry()
  const scenes = ['hexagons', 'triangles', 'rings', 'bloom', 'waves', 'iris', 'knot', 'prism', 'dunes', 'kaleidoscope']
  for (const scene of scenes) {
    function pose(beat, bass = 0, mid = 0, kick = 0) {
      mesh.compose(scene, 1920, 1080, beat, beat, 0, bass, mid, kick)
      assert.ok(mesh.count > 0 && mesh.count <= FRAME_LIMIT)
      const n = mesh.count * 4
      const values = [...mesh.shape.slice(0, n), ...mesh.placement.slice(0, n)]
      assert.ok(values.every(Number.isFinite))
      return values
    }
    const start = pose(1.25)
    assert.notDeepEqual(start, pose(2), scene + ' motion')
    assert.notDeepEqual(start, pose(1.25, 1), scene + ' bass')
    assert.notDeepEqual(start, pose(1.25, 0, 1), scene + ' mids')
    assert.notDeepEqual(start, pose(1.25, 0, 0, 1), scene + ' kick')
  }
})

test('new scenes use bounded geometry through a long set and switching views preserves each pose', () => {
  const mesh = new Geometry()
  const poses = [['knot', 3, 9], ['prism', 4, 20], ['dunes', 5, 24], ['kaleidoscope', 6, 24]]
  for (const [width, height] of [[320, 720], [3840, 2160], [224, 126]]) {
    for (const [scene, profile, count] of poses) {
      const sample = () => {
        mesh.compose(scene, width, height, 1_000_000.1, null, 1844, 1, 1, 1)
        assert.equal(mesh.profile, profile)
        assert.equal(mesh.count, count)
        assert.ok(mesh.count <= FRAME_LIMIT)
        const n = count * 4
        const values = [...mesh.shape.slice(0, n), ...mesh.placement.slice(0, n)]
        assert.ok(values.every(Number.isFinite))
        return values
      }
      const held = sample()
      mesh.compose('hexagons', 1920, 1080, 15, 15, 0, 0, 0, 0)
      assert.equal(mesh.profile, 0)
      assert.deepEqual(sample(), held)
    }
  }
})

test('long-running scenes keep sub-frame rotation and all wave harmonics across a phase wrap', () => {
  const mesh = new Geometry()
  for (const scene of ['triangles', 'rings', 'iris', 'waves']) {
    const phaseAt = t => {
      mesh.compose(scene, 1920, 1080, t, t, 0, 0, 0, 0)
      return mesh.shape[2]
    }
    const t = 48 * 25000
    const before = phaseAt(t - 0.001), after = phaseAt(t + 0.001)
    assert.notEqual(before, after, scene)
    for (const rate of scene === 'waves' ? [1, 0.75, 0.5] : [1]) {
      assert.ok(Math.abs(Math.sin(rate * (after - before))) < 0.002, scene)
      assert.ok(Math.cos(rate * (after - before)) > 0.99999, scene)
    }
  }
})

test('the shader switches back to regular polygons and keeps the iris open', () => {
  const mesh = new Geometry()
  for (let i = 0; i < 160; i++) {
    mesh.compose('iris', 390, 844, i / 10, i / 10, 0, 1, 1, 1)
    assert.equal(mesh.profile, 2)
    assert.equal(mesh.count, 16)
    for (let j = 0; j < mesh.count * 4; j += 4) {
      assert.ok(mesh.shape[j] > mesh.shape[j + 1] && mesh.shape[j + 1] > 0)
      assert.ok(mesh.placement[j + 3] < 2 * Math.PI / mesh.count)
    }
  }
  mesh.compose('waves', 1920, 1080, 1, 1, 0, 1, 1, 1)
  assert.equal(mesh.profile, 1)
  assert.equal(mesh.count, 9)
  mesh.compose('bloom', 1920, 1080, 1, 1, 0, 1, 1, 1)
  assert.equal(mesh.profile, 0)
  assert.equal(mesh.count, 8)
})

test('six palettes preserve the original default and give distinct bounded RGB pairs', () => {
  const palette = new Palette()
  const colors = new Set()
  const rgb = () => Array.from(palette.ink, c => Math.round(c * 255))
  palette.update(0, 0, 0)
  assert.deepEqual(rgb(), [254, 164, 108, 247, 240, 232])
  for (const [i, target] of palettes.entries()) {
    palette.select(i, i * 500)
    palette.update(i * 500 + 280, 0, 0)
    assert.deepEqual(rgb(), target.colors)
    colors.add(rgb().join(','))
    palette.update(i * 500 + 300, 1, 1)
    assert.ok(palette.ink.every(c => c >= 0 && c <= 1))
    assert.ok(rgb().some((c, i) => c > target.colors[i]))
  }
  assert.equal(colors.size, 6)
})

test('rapid palette changes fade from current colors and wrap in both directions', () => {
  const palette = new Palette()
  palette.select(-1, 0)
  assert.equal(palette.index, palettes.length - 1)
  palette.update(140, 0.5, 0)
  const midway = palette.ink.slice()
  palette.select(palettes.length, 140)
  assert.equal(palette.index, 0)
  palette.update(140, 0.5, 0)
  assert.deepEqual(palette.ink, midway)
  palette.update(420, 0, 0)
  assert.deepEqual(Array.from(palette.ink, c => Math.round(c * 255)), palettes[0].colors)
})
