import { FFT_SIZE, Spectrum } from './spectrum.ts'

type Status = 'off' | 'pending' | 'live'

export class Microphone {
  state: Status = 'off'
  spectrum = new Spectrum(48000)
  private context?: AudioContext
  private stream?: MediaStream
  private source?: MediaStreamAudioSourceNode
  private analyser?: AnalyserNode
  private bins = new Float32Array(FFT_SIZE / 2)
  private onChange: (status: Status, message?: string) => void

  constructor(onChange: (status: Status, message?: string) => void) {
    this.onChange = onChange
  }

  get analysisDelay() {
    return this.context ? 500 * FFT_SIZE / this.context.sampleRate : 0
  }

  async toggle() {
    if (this.state !== 'off') return this.stop()
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      this.stop('Microphone unavailable. Open this page on localhost or HTTPS.')
      return
    }

    this.state = 'pending'
    this.onChange(this.state)
    let context: AudioContext | undefined
    try {
      context = this.context = new AudioContext({ latencyHint: 'interactive' })
      await context.resume()
      if (this.context !== context) return
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { autoGainControl: false, echoCancellation: false, noiseSuppression: false }
      })
      // Permission may have been granted after a second click canceled it.
      if (this.context !== context) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      this.stream = stream
      stream.getAudioTracks()[0].addEventListener('ended', () => {
        if (this.stream === stream) this.stop('Microphone disconnected.')
      }, { once: true })
      const analyser = this.analyser = context.createAnalyser()
      analyser.fftSize = FFT_SIZE
      analyser.smoothingTimeConstant = 0
      this.source = context.createMediaStreamSource(stream)
      this.source.connect(analyser) // Analysis only. Never feed audio to the speakers.
      this.spectrum = new Spectrum(context.sampleRate)
      this.state = 'live'
      this.onChange(this.state)
    } catch (error) {
      if (context !== this.context) return
      const code = error instanceof DOMException ? error.name : ''
      this.stop(code === 'NotAllowedError' ? 'Microphone blocked. Allow access in your browser and retry.'
        : code === 'NotFoundError' ? 'No microphone found. Connect a microphone and retry.'
        : 'Could not open the microphone. Check your input device and retry.')
    }
  }

  stop(message?: string) {
    this.stream?.getTracks().forEach(track => track.stop())
    this.source?.disconnect()
    this.analyser?.disconnect()
    void this.context?.close().catch(() => {})
    this.context = this.stream = this.source = this.analyser = undefined
    this.state = 'off'
    this.onChange(this.state, message)
  }

  sample(now: number, dt: number, sensitivity: number) {
    this.analyser?.getFloatFrequencyData(this.bins)
    this.spectrum.update(this.analyser ? this.bins : null, now, dt, sensitivity)
    return this.spectrum
  }
}
