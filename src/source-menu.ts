import { AudioInput, inputNames, mixerInputs, type Input } from './audio-input.ts'

export function sourceMenu(audio: AudioInput) {
  const toggle = document.querySelector<HTMLButtonElement>('#mic')!
  const picker = document.querySelector<HTMLButtonElement>('#source')!
  const menu = document.getElementById('sources')!
  const kinds = document.getElementById('sourceKinds')!
  const buttons = [...kinds.querySelectorAll('button')]
  const mixer = document.getElementById('mixerInputs')!
  const back = document.getElementById('backToSources')!
  const devices = document.getElementById('devices')!
  let listing: AbortController | undefined

  function update() {
    const input = audio.selected
    const name = inputNames[input.kind]
    const active = audio.name
    const label = active && active !== name ? name + ' · ' + active : name
    picker.title = 'Audio source · ' + label
    picker.setAttribute('aria-label', 'Audio source, ' + label)
    picker.querySelector('span')!.textContent = active || { mic: 'Mic', system: 'System audio', mixer: 'Mixer' }[input.kind]
    const status = document.getElementById('liveSource')!
    status.hidden = !active
    status.textContent = active ? 'Listening to ' + active : ''
    toggle.querySelector('use')!.setAttribute('href', '#' + input.kind + 'Icon')
    toggle.setAttribute('aria-label', label)
    toggle.setAttribute('aria-pressed', String(audio.live))
    toggle.setAttribute('aria-busy', String(audio.pending))
    toggle.title = audio.pending ? 'Stop audio and cancel request (M)' :
      (audio.live ? 'Disable ' : 'Enable ') + label + ' (M)'
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.source === input.kind)))
  }

  function show(open: boolean, returnFocus = false) {
    listing?.abort()
    menu.hidden = !open
    kinds.hidden = false
    mixer.hidden = true
    picker.setAttribute('aria-expanded', String(open))
    if (open) kinds.querySelector<HTMLButtonElement>('[aria-pressed=true]')!.focus({ preventScroll: true })
    else if (returnFocus) picker.focus({ preventScroll: true })
  }

  function choose(input: Input) {
    show(false, true)
    void audio.start(input)
  }

  async function listMixer() {
    listing?.abort()
    listing = new AbortController()
    const { signal } = listing
    kinds.hidden = true
    mixer.hidden = false
    back.focus({ preventScroll: true })
    devices.textContent = 'Allow microphone access to list USB and line inputs.'
    try {
      const inputs = await mixerInputs(signal)
      if (signal.aborted) return
      devices.textContent = inputs.length ? '' : 'No inputs found. Connect a mixer or audio interface and try again.'
      for (const { deviceId, label } of inputs) {
        const button = document.createElement('button')
        button.dataset.device = deviceId
        button.textContent = label
        button.setAttribute('aria-pressed', String(audio.selected.kind === 'mixer' && audio.selected.deviceId === deviceId))
        button.onclick = () => choose({ kind: 'mixer', deviceId, label })
        devices.append(button)
      }
    } catch (error) {
      if (signal.aborted) return
      devices.textContent = error instanceof DOMException && error.name === 'NotAllowedError' ?
        'Allow microphone access in your browser to see mixer inputs.' :
        'Cannot list inputs. Connect your mixer and open Triad on localhost or HTTPS.'
    }
  }

  for (const button of buttons) {
    const kind = button.dataset.source as Input['kind']
    button.setAttribute('aria-label', inputNames[kind])
    if (kind === 'mic' || kind === 'system') button.onclick = () => choose({ kind })
    else button.onclick = listMixer
  }
  back.onclick = () => show(true)
  toggle.onclick = () => void audio.toggle()
  picker.onclick = () => show(menu.hidden)
  function dismiss(event: Event) {
    if (menu.hidden || !(event.target instanceof Node)) return
    if (!menu.contains(event.target) && !picker.contains(event.target)) show(false)
  }
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
  menu.onkeydown = event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const items = mixer.hidden ? buttons : [...mixer.querySelectorAll('button')]
    const step = event.key === 'ArrowUp' ? -1 : 1
    items[(items.indexOf(event.target as HTMLButtonElement) + step + items.length) % items.length].focus()
  }

  update()
  return { update, close: (focus = false) => show(false, focus), get open() { return !menu.hidden } }
}
