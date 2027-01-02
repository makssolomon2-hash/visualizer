import type { Overlay } from './cues.ts'
import scuba from './media/scuba.mp4'
import dance from './media/dance.mp4'

type Cat = NonNullable<Overlay>
export type CatClip = { video: HTMLVideoElement, scale: number }

export const catNames = { scuba: 'Scuba', dance: 'Dance' }

// One silent decoder per clip, shared by the controller, cue and projector.
// Taking a running cue never reloads its video or seeks it back to frame one.
export function createCats(notify: (message: string) => void) {
  function prepare(id: Cat, source: string, scale: number) {
    const video = document.createElement('video')
    video.muted = true
    video.loop = true
    video.playsInline = true
    video.preload = 'auto'
    video.disablePictureInPicture = true
    video.src = source
    let selected = false
    let running = false
    const warn = () => {
      if (selected) notify(catNames[id] + ' could not play. Try a browser with H.264 playback.')
    }
    video.onerror = warn
    function sync(active: boolean, moving: boolean) {
      if (active === selected && running === (active && moving)) return
      selected = active
      running = active && moving
      if (active && video.error) return warn()
      if (running) {
        void video.play().catch(error => {
          if (running && error.name !== 'AbortError') warn()
        })
      } else {
        video.pause()
        if (!selected && video.currentTime) video.currentTime = 0
      }
    }
    return { video, scale, sync }
  }

  const clips = {
    scuba: prepare('scuba', scuba, 0.84),
    dance: prepare('dance', dance, 0.69)
  }
  return {
    clip(id: Overlay): CatClip | undefined { return id ? clips[id] : undefined },
    sync(live: Overlay, preview: Overlay, moving: boolean) {
      clips.scuba.sync(live === 'scuba' || preview === 'scuba', moving)
      clips.dance.sync(live === 'dance' || preview === 'dance', moving)
    }
  }
}
