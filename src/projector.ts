import { Geometry } from './geometry.ts'
import type { Look } from './cues.ts'
import type { Playback } from './playback.ts'
import { createRenderer } from './renderer.ts'
import type { CatClip } from './cats.ts'

// The popup inherits the controller's origin, including in the portable file.
// Only a canvas is created in it. The controller owns the audio input and clock.
export class Projector {
  blackedOut = false
  private screen: Window | null = null
  private renderer?: ReturnType<typeof createRenderer>
  private mesh = new Geometry()
  private width = 1
  private height = 1
  private resolution = 1
  private changed: () => void
  private notify: (message: string) => void

  constructor(changed: () => void, notify: (message: string) => void) {
    this.changed = changed
    this.notify = notify
  }

  get active() {
    return Boolean(this.screen && !this.screen.closed)
  }

  setResolution(scale: number) {
    this.resolution = scale
    this.renderer?.resize(this.width, this.height, scale)
  }

  // A covered or minimized controller can have its animation frames paused.
  // Let the audience's visible window drive both renderers instead.
  get driver() {
    return this.screen && !this.screen.closed && !this.screen.document.hidden ? this.screen : window
  }

  open() {
    if (this.screen && !this.screen.closed) {
      this.screen.focus()
      return
    }

    const screen = window.open('', '_blank', 'popup,width=1120,height=700')
    if (!screen || screen.closed) {
      this.notify('Output was blocked. Allow pop-ups for this page and try again.')
      return
    }
    const doc = screen.document
    doc.title = 'Triad · Output'
    doc.documentElement.style.cssText = 'background:#090908;cursor:none'
    doc.body.style.cssText = 'margin:0;overflow:hidden'
    const canvas = doc.createElement('canvas')
    canvas.style.cssText = 'display:block;width:100vw;height:100vh;cursor:none'
    canvas.setAttribute('aria-label', 'Live visualizer output')
    doc.body.replaceChildren(canvas)
    this.screen = screen

    const resize = () => {
      if (this.screen !== screen) return
      this.width = Math.max(1, screen.innerWidth)
      this.height = Math.max(1, screen.innerHeight)
      this.renderer?.resize(this.width, this.height, this.resolution)
    }
    const restore = () => {
      if (this.screen !== screen) return
      try {
        this.renderer = createRenderer(canvas)
        resize()
      } catch {
        this.close()
        this.notify('Could not start WebGL2 on the output screen.')
      }
    }
    const fullscreen = async () => {
      try {
        if (doc.fullscreenElement) await doc.exitFullscreen()
        else await doc.documentElement.requestFullscreen()
      } catch {
        this.notify('Fullscreen unavailable on Output. Use the browser fullscreen shortcut.')
      }
    }

    screen.addEventListener('resize', resize)
    doc.addEventListener('fullscreenchange', resize)
    doc.addEventListener('visibilitychange', () => {
      if (this.screen === screen) this.changed()
    })
    canvas.addEventListener('dblclick', fullscreen)
    screen.addEventListener('keydown', event => {
      if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey &&
        event.key.toLowerCase() === 'f') void fullscreen()
    })
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault()
      this.renderer = undefined
      this.notify('Output graphics interrupted. Waiting for WebGL2 to recover…')
    })
    canvas.addEventListener('webglcontextrestored', restore)
    screen.addEventListener('pagehide', () => {
      if (this.screen === screen) this.detach()
    }, { once: true })
    restore()
    if (this.active) {
      this.changed()
      this.notify('Move Output to the audience display and double-click the visual for fullscreen.')
    }
  }

  private detach() {
    this.renderer = undefined
    this.screen = null
    this.changed()
  }

  close() {
    const screen = this.screen
    if (screen) {
      this.detach()
      screen.close()
    }
  }

  draw(look: Look, playback: Playback, shade: number, clip?: CatClip) {
    if (!this.renderer || this.driver === window) return
    if (this.blackedOut) return this.renderer.blackout()
    playback.compose(this.mesh, look, this.width, this.height)
    this.renderer.draw(this.mesh, look.palette.ink, shade, clip)
  }
}
