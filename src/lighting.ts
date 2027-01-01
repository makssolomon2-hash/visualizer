import { Strobe } from './timing.ts'

export function lightingControls() {
  const white = document.querySelector<HTMLButtonElement>('#white')!
  const sync = document.querySelector<HTMLButtonElement>('#strobe')!
  const hold = document.querySelector<HTMLButtonElement>('#holdStrobe')!
  const rate = document.querySelector<HTMLSelectElement>('#strobeRate')!
  const strobe = new Strobe()
  let light = false
  let owner: string | number | undefined
  rate.onchange = () => {
    strobe.setDivision(Number(rate.value))
    rate.blur()
  }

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
    nudgeRate(direction: number) {
      const option = rate.options[rate.selectedIndex + direction]
      if (!option) return
      rate.value = option.value
      strobe.setDivision(Number(rate.value))
    },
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
      const hit = strobe.sample(now, beat, down, bpm)
      // On a white base keep the intermediate ticks close to white.
      if (light && hit > 0 && hit < 1) return 0.968
      return light ? 1 - hit : hit
    }
  }
}
