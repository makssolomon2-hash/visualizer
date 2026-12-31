import { FFT_SIZE, Spectrum } from './spectrum.ts'

export type Input = { kind: 'mic' } | { kind: 'system' } |
  { kind: 'mixer', deviceId: string, label: string }

export const inputNames = { mic: 'Microphone', system: 'System audio', mixer: 'Mixer' }

const rawAudio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

function release(stream?: MediaStream) {
  stream?.getTracks().forEach(track => track.stop())
}

export async function mixerInputs(signal: AbortSignal) {
  const media = navigator.mediaDevices
  if (!media?.enumerateDevices || !media.getUserMedia) throw new Error('Audio inputs unavailable')
  let devices = await media.enumerateDevices()
  // Browsers can hide input names and IDs until microphone permission is granted.
  // Never connect this temporary permission stream to the analyser.
  if (!devices.some(d => d.kind === 'audioinput' && d.label && d.deviceId)) {
    signal.throwIfAborted()
    const permission = await media.getUserMedia({ audio: true })
    const stop = () => release(permission)
    try {
      signal.throwIfAborted()
      signal.addEventListener('abort', stop)
      devices = await media.enumerateDevices()
    } finally {
      signal.removeEventListener('abort', stop)
      stop()
    }
  }
  return devices.filter(d => d.kind === 'audioinput' && d.deviceId && d.label &&
    d.deviceId !== 'default' && d.deviceId !== 'communications')
}

function capture(input: Input) {
  if (input.kind === 'system') {
    // The browser requires a display track, even for audio-only analysis.
    // Ask for low-rate video and leave the DJ's local audio playing.
    const options = {
      video: { frameRate: { ideal: 1 } },
      audio: { ...rawAudio, suppressLocalAudioPlayback: false },
      systemAudio: 'include'
    }
    return navigator.mediaDevices.getDisplayMedia(options)
  }
  const audio = input.kind === 'mixer' ? { ...rawAudio, deviceId: { exact: input.deviceId } } : rawAudio
  return navigator.mediaDevices.getUserMedia({ audio })
}

function inputError(input: Input, error: unknown) {
  const code = error instanceof DOMException ? error.name : ''
  if (!navigator.mediaDevices) return 'Audio input unavailable. Open Triad on localhost or HTTPS.'
  if (input.kind === 'system') {
    return code === 'NotAllowedError' ? 'Sharing canceled or blocked. Choose a tab or screen and share audio.'
      : 'System audio unavailable. Try Chrome or Edge on Windows using localhost or HTTPS.'
  }
  if (code === 'NotAllowedError') return inputNames[input.kind] + ' blocked. Allow microphone access in your browser and retry.'
  if (input.kind === 'mixer') return 'Mixer unavailable. Check the connection and choose its audio input again.'
  return code === 'NotFoundError' ? 'No microphone found. Connect a microphone and retry.'
    : 'Could not open the microphone. Check your input device and retry.'
}

export class AudioInput {
  selected: Input = { kind: 'mic' }
  pending = false
  private request = 0
  private spectrum = new Spectrum(48000)
  private context?: AudioContext
  private stream?: MediaStream
  private source?: MediaStreamAudioSourceNode
  private analyser?: AnalyserNode
  private bins = new Float32Array(FFT_SIZE / 2)
  private onChange: (event: 'pending' | 'connected' | 'stopped' | 'failed', message?: string) => void

  constructor(onChange: AudioInput['onChange']) {
    this.onChange = onChange
  }

  get live() { return !!this.stream }

  get analysisDelay() {
    return this.context ? 500 * FFT_SIZE / this.context.sampleRate : 0
  }

  toggle() {
    if (this.live || this.pending) return this.stop()
    return this.start(this.selected)
  }

  async start(input: Input) {
    const request = ++this.request
    if (!this.live) this.selected = input
    this.pending = true
    this.onChange('pending')
    let stream: MediaStream | undefined
    try {
      // Invoke the browser picker directly inside the initiating click or key event.
      const context = this.context ??= new AudioContext({ latencyHint: 'interactive' })
      stream = await capture(input)
      if (request !== this.request) return
      for (const track of stream.getVideoTracks()) track.enabled = false
      const audio = stream.getAudioTracks()[0]
      if (!audio && input.kind === 'system') {
        this.fail('No audio shared. Pick a tab or entire screen and enable Share audio.')
        return
      }
      await context.resume()
      if (request !== this.request) return
      if (!audio || stream.getTracks().some(track => track.readyState === 'ended')) throw new Error('Capture ended')
      const analyser = context.createAnalyser()
      analyser.fftSize = FFT_SIZE
      analyser.smoothingTimeConstant = 0
      const source = context.createMediaStreamSource(new MediaStream([audio]))
      source.connect(analyser) // Analysis only. Never feed audio to the speakers.

      // Keep the previous input live until its replacement is ready.
      this.disconnect()
      this.stream = stream
      this.source = source
      this.analyser = analyser
      this.spectrum = new Spectrum(context.sampleRate)
      this.selected = input
      this.pending = false
      for (const track of stream.getTracks()) {
        track.addEventListener('ended', () => {
          if (this.stream !== stream) return
          this.stop(input.kind === 'system' ? 'System audio sharing stopped.' : inputNames[input.kind] + ' disconnected.')
        }, { once: true })
      }
      this.onChange('connected')
    } catch (error) {
      if (request === this.request) this.fail(inputError(input, error))
    } finally {
      // A late permission grant after a cancellation must not leave capture running.
      if (stream !== this.stream) release(stream)
    }
  }

  private fail(message: string) {
    if (!this.live) return this.stop(message)
    this.pending = false
    this.onChange('failed', message + ' ' + inputNames[this.selected.kind] + ' is still active.')
  }

  private disconnect() {
    this.source?.disconnect()
    this.analyser?.disconnect()
    release(this.stream)
    this.stream = this.source = this.analyser = undefined
  }

  stop(message?: string) {
    this.request++
    this.pending = false
    this.disconnect()
    void this.context?.close().catch(() => {})
    this.context = undefined
    this.onChange('stopped', message)
  }

  sample(now: number, dt: number, sensitivity: number) {
    this.analyser?.getFloatFrequencyData(this.bins)
    this.spectrum.update(this.analyser ? this.bins : null, now, dt, sensitivity)
    return this.spectrum
  }
}
