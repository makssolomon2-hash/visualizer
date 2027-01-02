import test from 'node:test'
import assert from 'node:assert/strict'
import { Playback } from '../src/playback.ts'
import { CueDeck } from '../src/cues.ts'
import { Geometry } from '../src/geometry.ts'

const silence = { bass: 0, mids: 0, highs: 0, pulse: 0, kick: false }
const hit = { bass: 1, mids: 0.8, highs: 1, pulse: 1, kick: true }

function frame(player, look, now, beat, audio = silence) {
  player.advance(now, now / 500, beat, audio.kick, audio, 1)
  player.update(look)
  return draw(player, look)
}

function draw(player, look) {
  const mesh = new Geometry()
  player.compose(mesh, look, 1280, 720)
  return { shape: mesh.shape, placement: mesh.placement, color: look.palette.ink.slice() }
}

test('pause holds travel, spin, beat, input and a palette transition without accumulating elapsed motion', () => {
  const player = new Playback()
  const deck = new CueDeck('hexagons')
  player.flash.enabled = true
  deck.selectPalette(1, 0)
  const held = frame(player, deck.live, 140, 0.07, hit)
  player.togglePause()
  assert.deepEqual(frame(player, deck.live, 5800, 11.6), held)
  assert.deepEqual(frame(player, deck.live, 7200, 14.4, hit), held)
  player.togglePause()
  const resumed = frame(player, deck.live, 7220, 14.44)
  assert.notDeepEqual(resumed, held)
  assert.ok(Math.abs(player.position - 0.32) < 1e-8)
  assert.equal(player.time, 160)
})

const scenes = ['hexagons', 'triangles', 'rings', 'bloom', 'waves', 'iris',
  'knot', 'prism', 'dunes', 'kaleidoscope']

test('pulse off removes timed and audio-driven accents in all scenes while travel continues', () => {
  for (const scene of scenes) {
    const player = new Playback()
    const { live } = new CueDeck(scene)
    player.flash.enabled = true
    player.togglePulse()
    assert.equal(player.flash.enabled, false)
    const base = frame(player, live, 0, 0.5)
    assert.deepEqual(frame(player, live, 0, 0.065, hit), base, scene)
    assert.notDeepEqual(frame(player, live, 500, 1.5), base, scene)
    player.togglePulse()
    assert.equal(player.flash.enabled, false)
  }
})

test('every scene eases a kick in over several frames, independent of display refresh', () => {
  const kick = { ...silence, kick: true, pulse: 1 }
  for (const scene of scenes) {
    // Hold travel and phase fixed to isolate the kick from the BPM pulse.
    const render = (hz, frames, input) => {
      const player = new Playback()
      const { live } = new CueDeck(scene)
      player.motion = false
      for (let i = 0; i <= frames; i++) {
        player.advance(i * 1000 / hz, 0, 0, false, i ? input : silence, 1)
      }
      return draw(player, live).shape
    }
    const base = render(60, 1, silence)
    const onset = render(60, 1, kick)
    const held = render(60, 6, kick)
    assert.deepEqual(held, render(120, 12, kick), scene + ' at 100ms')
    const change = values => Math.max(...values.map((value, i) => Math.abs(value - base[i])))
    assert.ok(change(onset) > 0 && change(onset) < change(held) * 0.15, scene)
  }
})

test('a small tempo tracker correction eases into a locked pulse without changing travel', () => {
  const player = new Playback()
  const { live } = new CueDeck('rings')
  player.motion = false
  const radius = (t, beat) => {
    player.advance(t, t / 500, beat, false, silence, 1)
    return draw(player, live).shape[0]
  }
  const base = radius(125, 0.25)
  const correction = radius(125, 0.33)
  assert.equal(correction, base)
  for (let i = 1; i < 30; i++) radius(125 + i * 500 / 30, 0.33 + i / 30)
  const locked = radius(625, 1.33)
  const mesh = new Geometry()
  mesh.compose('rings', 1280, 720, 0, 1.33, 0, 0, 0, 0)
  assert.ok(Math.abs(locked - mesh.shape[0]) < 0.01)
  assert.equal(player.position, 0)
})

test('motion off locks rotation and travel, including midrange spin, and still pulses without input', () => {
  const player = new Playback()
  const { live } = new CueDeck('rings')
  frame(player, live, 100, 0.2, hit)
  player.motion = false
  const peak = frame(player, live, 530, 1.06)
  const quiet = frame(player, live, 750, 1.5)
  const bass = frame(player, live, 1250, 2.5, hit)
  assert.equal(peak.shape[2], quiet.shape[2])
  assert.equal(peak.shape[2], bass.shape[2])
  assert.ok(peak.shape[0] > quiet.shape[0])
  assert.ok(bass.shape[0] > quiet.shape[0])
  assert.equal(player.position, 0.2)
  player.togglePause()
  player.togglePause()
  assert.equal(player.motion, false)
  player.togglePulse()
  assert.equal(player.paused, true)
  player.togglePause()
  assert.ok(player.motion && player.pulse && !player.paused)
})

test('a private cue can change scene and palette while the live frame is frozen', () => {
  const player = new Playback()
  const deck = new CueDeck('hexagons')
  const live = frame(player, deck.live, 200, 0.4)
  player.togglePause()
  deck.begin()
  deck.selectScene('triangles', player.position)
  deck.selectPalette(2, player.time, player.paused)
  player.update(deck.preview)
  assert.notDeepEqual(draw(player, deck.preview).color, live.color)
  assert.deepEqual(frame(player, deck.live, 1800, 3.6), live)
})
