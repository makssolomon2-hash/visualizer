import { Strobe } from './timing.ts'

export function lightingControls() {
  const white = document.querySelector<HTMLButtonElement>('#white')!
  const sync = document.querySelector<HTMLButtonElement>('#strobe')!
  const hold = document.querySelector<HTMLButtonElement>('#holdStrobe')!
  const strobe = new Strobe()
  let light = false
  let owner: string | number | undefined

  function set(mode: Strobe['mode'], trigger?: string | number) {
    if (mode !== 'off' && hold.disabled) return
    owner = trigger
    strobe.set(mode)
    sync.setAttribute('aria-checked', String(mode === 'sync'))
    hold.setAttribute('aria-pressed', String(mode === 'hold'))
  }

  function release(trigger?: string | number) {
    if (strobe.mode === 'hold' && (trigger === undefined || trigger === owner)) set('off')
  }

  white.onclick = () => {
    light = !light
    white.setAttribute('aria-checked', String(light))
  }
  sync.onclick = () => set(strobe.mode === 'sync' ? 'off' : 'sync')
  hold.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary || hold.disabled) return
    hold.setPointerCapture(event.pointerId)
    set('hold', event.pointerId)
  }
  hold.onpointerup = hold.onpointercancel = hold.onlostpointercapture = event => release(event.pointerId)
  hold.oncontextmenu = event => event.preventDefault()
  hold.onblur = () => release('enter')
  window.addEventListener('keyup', event => release(event.key.toLowerCase()))
  window.addEventListener('blur', () => release())
  document.addEventListener('visibilitychange', () => { if (document.hidden) release() })
  window.addEventListener('pagehide', () => set('off'))

  return {
    white, sync,
    hold: (key = 'x') => set('hold', key),
    release: () => release(),
    cancel() {
      if (strobe.mode === 'off') return false
      set('off')
      return true
    },
    block(disabled: boolean) {
      if (disabled) set('off')
      sync.disabled = hold.disabled = disabled
    },
    background(now: number, beat: number, down: boolean, bpm: number) {
      return light !== strobe.sample(now, beat, down, bpm)
    }
  }
}
