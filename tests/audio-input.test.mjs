import test from 'node:test'
import assert from 'node:assert/strict'
import { AudioInput, mixerInputs } from '../src/audio-input.ts'

class Track extends EventTarget {
  enabled = true
  readyState = 'live'
  constructor(kind) { super(); this.kind = kind }
  stop() { this.readyState = 'ended' }
}

class Stream {
  constructor(tracks) { this.tracks = tracks }
  getTracks() { return this.tracks }
  getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio') }
  getVideoTracks() { return this.tracks.filter(t => t.kind === 'video') }
}

function setup(t, media) {
  const events = []
  const connections = []
  globalThis.MediaStream = Stream
  globalThis.AudioContext = class {
    sampleRate = 48000
    async resume() {}
    async close() {}
    createAnalyser() { return { disconnect() {} } }
    createMediaStreamSource(stream) {
      return { connect() { connections.push(stream.getTracks()) }, disconnect() {} }
    }
  }
  Object.defineProperty(navigator, 'mediaDevices', { value: media, configurable: true })
  const input = new AudioInput((event, message) => events.push({ event, message }))
  t.after(() => {
    input.stop()
    delete navigator.mediaDevices
    delete globalThis.AudioContext
    delete globalThis.MediaStream
  })
  return { input, events, connections }
}

const mixer = { kind: 'mixer', deviceId: 'usb', label: 'USB mixer' }

test('switches from microphone to the exact mixer input and releases both on stop', async t => {
  const mic = new Track('audio')
  const usb = new Track('audio')
  const requests = []
  const { input, connections } = setup(t, {
    getUserMedia({ audio }) {
      requests.push(audio)
      return new Stream([audio.deviceId ? usb : mic])
    }
  })
  await input.toggle()
  await input.start(mixer)
  assert.equal(mic.readyState, 'ended')
  assert.equal(usb.readyState, 'live')
  assert.deepEqual(connections, [[mic], [usb]])
  assert.equal(requests[0].deviceId, undefined)
  assert.deepEqual(requests[1].deviceId, { exact: 'usb' })
  input.toggle()
  assert.equal(usb.readyState, 'ended')
  assert.equal(input.selected, mixer)
  assert.equal(input.live, false)
})

test('requests sharing on the click, analyses only audio and stops both tracks when sharing ends', async t => {
  const video = new Track('video')
  const audio = new Track('audio')
  let options
  const { input, connections } = setup(t, {
    getDisplayMedia(request) {
      options = request
      return new Stream([video, audio])
    }
  })
  const started = input.start({ kind: 'system' })
  assert.equal(options.systemAudio, 'include')
  assert.equal(options.audio.suppressLocalAudioPlayback, false)
  await started
  assert.equal(video.enabled, false)
  assert.deepEqual(connections, [[audio]])
  video.dispatchEvent(new Event('ended'))
  assert.equal(input.live, false)
  assert.equal(audio.readyState, 'ended')
  assert.equal(video.readyState, 'ended')
})

test('a screen without audio leaves the previous mix running and releases the screen', async t => {
  const video = new Track('video')
  const usb = new Track('audio')
  const { input, events } = setup(t, {
    getUserMedia: () => new Stream([usb]),
    getDisplayMedia: () => new Stream([video])
  })
  await input.start(mixer)
  await input.start({ kind: 'system' })
  assert.equal(input.selected, mixer)
  assert.equal(input.live, true)
  assert.equal(usb.readyState, 'live')
  assert.equal(video.readyState, 'ended')
  assert.match(events.at(-1).message, /Share audio/)
})

test('a late sharing grant cannot replace a newer mixer selection', async t => {
  const sharing = Promise.withResolvers()
  const old = new Stream([new Track('audio'), new Track('video')])
  const { input, connections } = setup(t, {
    getDisplayMedia: () => sharing.promise,
    getUserMedia: () => new Stream([new Track('audio')])
  })
  const pending = input.start({ kind: 'system' })
  await input.start(mixer)
  sharing.resolve(old)
  await pending
  assert.equal(input.selected, mixer)
  assert.equal(connections.length, 1)
  assert.ok(old.getTracks().every(track => track.readyState === 'ended'))
})

test('revealing input names releases the temporary permission stream without analyzing it', async t => {
  const probe = new Track('audio')
  const device = { kind: 'audioinput', deviceId: 'usb', label: 'USB mixer' }
  let permission = false
  const { connections } = setup(t, {
    getUserMedia() { permission = true; return new Stream([probe]) },
    enumerateDevices: () => permission
      ? [device, { ...device, deviceId: 'default' }, { ...device, kind: 'audiooutput' }]
      : [{ kind: 'audioinput', deviceId: '', label: '' }]
  })
  assert.deepEqual(await mixerInputs(new AbortController().signal), [device])
  assert.equal(probe.readyState, 'ended')
  assert.equal(connections.length, 0)
})
