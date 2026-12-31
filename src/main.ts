import { Geometry, type Scene } from './geometry.ts'
import { Microphone } from './microphone.ts'
import { createRenderer } from './renderer.ts'
import { BeatClock, FlashGate, TapTempo } from './timing.ts'
import { BeatTracker } from './tracker.ts'
import { Projector } from './projector.ts'
import { Palette, palettes } from './palettes.ts'

const byId = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T
const canvas = byId<HTMLCanvasElement>('stage')
const panel = byId<HTMLElement>('dock')
const notice = byId<HTMLParagraphElement>('notice')
const tempoControl = byId<HTMLInputElement>('tempo')
const bpm = byId<HTMLInputElement>('bpm')
const sens = byId<HTMLInputElement>('sens')
const reaction = byId<HTMLInputElement>('react')
const meter = document.querySelectorAll('.meter i')
const scenes = [...document.querySelectorAll<HTMLButtonElement>('[data-scene]')]
const clock = new BeatClock(performance.now())
const taps = new TapTempo()
const gate = new FlashGate()
const mesh = new Geometry()
const tracker = new BeatTracker()
const auto = byId('auto')
const output = byId('output')
const palette = new Palette()
const picker = byId('palette')
const choices = byId<HTMLElement>('palettes')

let scene = document.querySelector<HTMLButtonElement>('[data-scene][aria-pressed="true"]')!.dataset.scene as Scene
let start = 0
let spin = 0
let previousBeat = -1
let noticeTimer = 0
let idleTimer = 0
let hidden = false
let autoSync = false
let lastMatch = -Infinity

function notify(message: string, persistent = false) {
  window.clearTimeout(noticeTimer)
  notice.textContent = message
  notice.hidden = !message
  if (!persistent) noticeTimer = window.setTimeout(() => { notice.hidden = true }, 4300)
}

function choose(button: HTMLButtonElement) {
  if (scene === button.dataset.scene) return
  scene = button.dataset.scene as Scene
  scenes.forEach(item => item.setAttribute('aria-pressed', String(item === button)))
  canvas.setAttribute('aria-label', 'Animated ' + button.getAttribute('aria-label'))
  start = clock.motion(performance.now())
  spin = 0
}
scenes.forEach(button => button.onclick = () => choose(button))

function swatch(element: HTMLElement, colors: readonly number[]) {
  element.style.setProperty('--first', 'rgb(' + colors.slice(0, 3).join(' ') + ')')
  element.style.setProperty('--second', 'rgb(' + colors.slice(3).join(' ') + ')')
}

function selectPalette(index: number) {
  palette.select(index, performance.now())
  const { name, colors } = palettes[palette.index]
  swatch(picker, colors)
  picker.title = 'Palette · ' + name + ' (C to cycle)'
  picker.setAttribute('aria-label', 'Color palette, ' + name)
  document.documentElement.style.setProperty('--accent', 'rgb(' + colors.slice(0, 3).join(' ') + ')')
  paletteButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === palette.index)))
}

function openPicker(open: boolean, returnFocus = false) {
  choices.hidden = !open
  picker.setAttribute('aria-expanded', String(open))
  if (open) paletteButtons[palette.index].focus({ preventScroll: true })
  else if (returnFocus) picker.focus({ preventScroll: true })
}

const paletteButtons = palettes.map(({ name, colors }, index) => {
  const button = document.createElement('button')
  button.dataset.palette = name.toLowerCase()
  const chip = document.createElement('span')
  chip.className = 'swatch'
  swatch(chip, colors)
  button.append(chip, name)
  button.onclick = () => {
    selectPalette(index)
    openPicker(false, true)
  }
  choices.append(button)
  return button
})
selectPalette(0)
picker.onclick = () => openPicker(choices.hidden)
function dismissPicker(event: Event) {
  if (choices.hidden || !(event.target instanceof Node)) return
  if (!choices.contains(event.target) && !picker.contains(event.target)) openPicker(false)
}
document.addEventListener('pointerdown', dismissPicker)
document.addEventListener('focusin', dismissPicker)
choices.onkeydown = event => {
  const direction = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -2, ArrowDown: 2 }[event.key]
  if (direction === undefined) return
  event.preventDefault()
  const i = paletteButtons.indexOf(event.target as HTMLButtonElement)
  paletteButtons[(i + direction + palettes.length) % palettes.length].focus()
}

function paintSlider(input: HTMLInputElement) {
  const ratio = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min))
  input.style.setProperty('--value', ratio * 100 + '%')
}
function showBpm() {
  bpm.value = tempoControl.value = String(clock.bpm)
  paintSlider(tempoControl)
}
function changeBpm(value: number, now: number) {
  if (autoSync) setAuto(false)
  clock.change(value, now)
  showBpm()
}
tempoControl.oninput = () => changeBpm(tempoControl.valueAsNumber, performance.now())
bpm.onfocus = () => bpm.select()
bpm.oninput = () => {
  if (autoSync) setAuto(false)
  if (bpm.validity.valid && bpm.value) changeBpm(bpm.valueAsNumber, performance.now())
}
bpm.onblur = () => {
  if (autoSync) showBpm()
  else changeBpm(bpm.valueAsNumber, performance.now())
}
bpm.onkeydown = event => {
  if (event.key === 'Enter' || event.key === 'Escape') bpm.blur()
}
paintSlider(tempoControl)
for (const input of [sens, reaction]) {
  const output = byId<HTMLOutputElement>(input.id + 'Value')
  input.oninput = () => {
    paintSlider(input)
    output.value = input.value + '%'
  }
  paintSlider(input)
}

function cue(tap: boolean) {
  const now = performance.now()
  if (tap) {
    if (autoSync) setAuto(false)
    const estimate = taps.tap(now)
    if (estimate) changeBpm(estimate, now)
  }
  clock.sync(now)
  previousBeat = -1
  const key = byId(tap ? 'tap' : 'sync')
  key.classList.add('pressed')
  window.setTimeout(() => key.classList.remove('pressed'), 120)
}
// Trigger on contact, not release. Keyboard and assistive clicks have detail 0.
for (const id of ['tap', 'sync']) {
  byId(id).onpointerdown = event => {
    if (event.button === 0 && event.isPrimary) cue(id === 'tap')
  }
  byId(id).onclick = event => { if (!event.detail) cue(id === 'tap') }
}

const mic = new Microphone((state, message) => {
  const button = byId('mic')
  button.setAttribute('aria-pressed', String(state === 'live'))
  button.setAttribute('aria-busy', String(state === 'pending'))
  button.title = state === 'off' ? 'Enable microphone (M)' :
    state === 'pending' ? 'Cancel microphone request (M)' : 'Disable microphone (M)'
  if (state === 'off' && autoSync) setAuto(false)
  if (message) notify(message)
})
byId('mic').onclick = () => void mic.toggle()

function showAuto() {
  const locked = Number.isFinite(lastMatch)
  auto.setAttribute('aria-pressed', String(autoSync))
  auto.dataset.locked = String(locked)
  auto.querySelector('span')!.textContent = !autoSync ? 'Auto' : locked ? 'Locked' : 'Listening'
  auto.title = !autoSync ? 'Auto sync from microphone (A)' : locked ?
    'Following microphone tempo. Click for manual tempo (A)' :
    'Waiting for a regular kick pattern. Click for manual tempo (A)'
}

function setAuto(enabled: boolean) {
  autoSync = enabled
  lastMatch = -Infinity
  tracker.reset()
  showAuto()
  if (enabled && mic.state === 'off') void mic.toggle()
  else if (!enabled && mic.state === 'pending') mic.stop()
}
auto.onclick = () => setAuto(!autoSync)

function trackBeat(now: number, onset: boolean) {
  if (Number.isFinite(lastMatch) && now - lastMatch > 3000) {
    lastMatch = -Infinity
    // The tracker forgets old hits on silence, but can keep collecting
    // evidence for a new, slower tempo during a transition.
    showAuto() // Let the clock coast through a breakdown.
  }
  const estimate = tracker.update(now, onset)
  if (!estimate) return
  const first = !Number.isFinite(lastMatch)
  const previous = clock.bpm
  clock.follow(estimate.bpm, estimate.beatTime - mic.analysisDelay, now, first)
  lastMatch = now
  if (first) {
    previousBeat = -1
    showAuto()
  }
  if (previous !== clock.bpm && document.activeElement !== bpm) showBpm()
}
byId('flash').onclick = () => {
  gate.enabled = !gate.enabled
  byId('flash').setAttribute('aria-checked', String(gate.enabled))
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notify('Fullscreen is unavailable in this window. Try opening the page in a browser tab.')
  }
}
byId('full').onclick = fullscreen
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement)
  const label = active ? 'Exit fullscreen' : 'Enter fullscreen'
  const button = byId('full')
  button.title = label + ' (F)'
  button.setAttribute('aria-label', label)
  button.setAttribute('aria-pressed', String(active))
  resize()
})

function wake() {
  if (!hidden) return
  window.clearTimeout(idleTimer)
  document.body.classList.remove('idle')
  idleTimer = window.setTimeout(() => document.body.classList.add('idle'), 1400)
}
function togglePanel() {
  openPicker(false)
  hidden = !hidden
  panel.inert = hidden
  document.body.classList.toggle('clean', hidden)
  document.body.classList.remove('idle')
  window.clearTimeout(idleTimer)
  if (hidden) wake()
}
byId('hide').onclick = byId('reveal').onclick = togglePanel
canvas.onclick = () => { if (hidden) togglePanel() }
document.addEventListener('pointermove', wake, { passive: true })
document.addEventListener('keydown', event => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.target === bpm) return
  switch (event.key.toLowerCase()) {
    case 'escape':
      if (!choices.hidden) {
        event.preventDefault()
        openPicker(false, true)
      }
      break
    case 'c':
      selectPalette(palette.index + (event.shiftKey ? -1 : 1))
      if (!choices.hidden) openPicker(false, true)
      break
    case 'h': togglePanel(); break
    case 'f': void fullscreen(); break
    case 'm': void mic.toggle(); break
    case 'a': setAuto(!autoSync); break
    case 'p': projector.open(); break
    case 't': cue(true); break
    case 's': cue(false); break
    case '1': case '2': case '3': case '4': case '5': case '6':
      if (!choices.hidden) openPicker(false, true)
      choose(scenes[Number(event.key) - 1])
      break
  }
})

let renderer: ReturnType<typeof createRenderer> | undefined
let width = 0
let height = 0
let inset = 0
let panelSpace = 0
let lastTime = 0
let animationFrame = 0
let resolution = 1
let elapsed = 0
let frames = 0
let driver: Window = window

const projector = new Projector(() => {
  output.setAttribute('aria-pressed', String(projector.active))
  output.title = projector.active ? 'Focus visuals-only window (P)' : 'Open visuals-only window (P)'
  if (driver === projector.driver) return
  if (!driver.closed) driver.cancelAnimationFrame(animationFrame)
  driver = projector.driver
  animationFrame = driver.requestAnimationFrame(render)
}, notify)
output.onclick = () => projector.open()
window.addEventListener('pagehide', () => {
  mic.stop()
  projector.close()
})

function measure() {
  panelSpace = panel.offsetHeight + parseFloat(getComputedStyle(panel).bottom)
}
function resize() {
  width = Math.max(1, canvas.clientWidth)
  height = Math.max(1, canvas.clientHeight)
  measure()
  renderer?.resize(width, height, resolution)
}
window.addEventListener('resize', resize)
new ResizeObserver(measure).observe(panel)

function render() {
  // Both screens use the controller's time origin, regardless of which
  // window owns the current animation callback.
  const now = performance.now()
  animationFrame = driver.requestAnimationFrame(render)
  const delta = now - lastTime
  const dt = Math.min(0.1, Math.max(0, delta / 1000))
  lastTime = now

  // Keep the stage centered as controls slide out. No layout reads per frame.
  inset += ((hidden ? 0 : panelSpace) - inset) * (1 - Math.exp(-dt * 16))
  const signal = mic.sample(now, dt, sens.valueAsNumber * 0.01)
  if (autoSync && mic.state === 'live') trackBeat(now, signal.kick)
  const beat = clock.beats(now)
  const count = Math.floor(beat)
  const down = count > previousBeat
  if (down) {
    previousBeat = count
    meter.forEach((dot, i) => dot.classList.toggle('lit', i === (count & 3)))
  }

  const amount = reaction.valueAsNumber * 0.01
  const mid = signal.mids * amount
  spin += mid * dt * 0.65
  const flash = gate.sample(now, down || (signal.kick && amount > 0))
  const motion = clock.motion(now) - start
  const bass = signal.bass * amount
  const kick = signal.pulse * amount
  palette.update(now, signal.highs * amount, flash)
  projector.draw(scene, motion, beat, spin, bass, mid, kick, palette.ink)
  if (!renderer || document.hidden) return
  mesh.compose(scene, width, Math.max(1, height - inset), motion, beat, spin, bass, mid, kick)
  renderer.draw(mesh, palette.ink)

  // Sustained slow frames (e.g. a software GPU driving a projector) reduce
  // backing resolution only. Timing and stroke widths are unaffected.
  if (delta > 0 && delta < 120) {
    elapsed += delta
    frames++
    if (elapsed > 2500) {
      if (elapsed / frames > 20.5 && resolution > 0.64 && canvas.width * canvas.height > 680000) {
        resolution = Math.max(0.64, resolution * 0.83)
        renderer.resize(width, height, resolution)
      }
      elapsed = frames = 0
    }
  }
}

function initialize() {
  try {
    renderer = createRenderer(canvas)
    resize()
    inset = hidden ? 0 : panelSpace
    lastTime = performance.now()
    notify('')
  } catch (error) {
    console.error(error)
    notify('WebGL2 could not start. Enable graphics acceleration or try another browser.', true)
  }
}
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  renderer = undefined
  notify('Graphics interrupted. Waiting for WebGL2 to recover…', true)
})
canvas.addEventListener('webglcontextrestored', initialize)
initialize()
animationFrame = driver.requestAnimationFrame(render)
