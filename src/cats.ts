import type { Overlay } from './cues.ts'
import { CatMotion, type Pose } from './cat-motion.ts'
import scuba from './media/scuba.webp'
import scubaFlow from './media/scuba-flow.png'
import scubaInfo from './media/scuba.json'
import dance from './media/dance.webp'
import danceFlow from './media/dance-flow.png'
import danceInfo from './media/dance.json'

export const catNames = { scuba: 'Scuba', dance: 'Dance' }

function prepare(source: string, vectors: string, info: typeof scubaInfo, scale: number, pose: Pose) {
  const colors = new Image()
  const flow = new Image()
  const clip = { colors, flow, info, scale, pose, ready: false, failed: false }
  colors.src = source
  flow.src = vectors
  void Promise.all([colors.decode(), flow.decode()]).then(
    () => { clip.ready = true },
    () => { clip.failed = true }
  )
  return clip
}

export type CatClip = ReturnType<typeof prepare>

export function createCats(notify: (message: string) => void) {
  const motion = new CatMotion(danceInfo.steps)
  const clips = {
    scuba: prepare(scuba, scubaFlow, scubaInfo, 0.84, motion.scuba),
    dance: prepare(dance, danceFlow, danceInfo, 0.69, motion.dance)
  }
  return {
    motion,
    clip(id: Overlay): CatClip | undefined {
      if (!id) return
      const clip = clips[id]
      if (clip.ready) return clip
      if (clip.failed) {
        clip.failed = false
        notify(catNames[id] + ' could not load. Reload the page to retry.')
      }
    }
  }
}
