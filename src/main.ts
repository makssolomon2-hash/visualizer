import { Geometry, type Scene } from './geometry.ts'
import { AudioInput, inputNames } from './audio-input.ts'
import { sourceMenu } from './source-menu.ts'
import { spectrumPreview } from './spectrum-preview.ts'
import { createRenderer } from './renderer.ts'
import { BeatClock, TapTempo } from './timing.ts'
import { Playback } from './playback.ts'
import { lightingControls } from './lighting.ts'
import { BeatTracker } from './tracker.ts'
import { Projector } from './projector.ts'
import { palettes } from './palettes.ts'
import { CueDeck, type Look, type Boundary, type Overlay } from './cues.ts'
import { createCats, catNames } from './cats.ts'
import { SceneCycle } from './scene-cycle.ts'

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
const cycle = new SceneCycle()
const cats = createCats(notify)
const catButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-overlay]')]
const cycleButton = byId('cycle')
const cycleTime = byId<HTMLSelectElement>('cycleTime')
const clock = new BeatClock(performance.now())
const taps = new TapTempo()
const playback = new Playback()
const lighting = lightingControls()
const mesh = new Geometry()
const tracker = new BeatTracker()
const auto = byId('auto')
const output = byId('output')
const picker = byId('palette')
const choices = byId<HTMLElement>('palettes')
const cueBar = byId<HTMLElement>('cueBar')
const help = byId<HTMLDialogElement>('shortcuts')
const deck = new CueDeck(scenes.find(button => button.getAttribute('aria-pressed') === 'true')!.dataset.scene as Scene)
const monitor = document.createElement('canvas')
let miniRenderer: ReturnType<typeof createRenderer> | undefined
let monitorSpace = 0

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

function choose(button: HTMLButtonElement, preview = false, automatic = false) {
  if (!automatic) cycle.restart(performance.now())
  if (preview) deck.begin()
  deck.selectScene(button.dataset.scene as Scene, playback.position)
  reflectLooks()
}
scenes.forEach(button => button.onclick = event => choose(button, event.shiftKey))

function toggleCat(id: NonNullable<Overlay>, preview: boolean) {
  if (preview) deck.begin()
  deck.selectOverlay(deck.selected.overlay === id ? null : id)
  reflectLooks()
}
for (const button of catButtons) {
  button.onclick = event => toggleCat(button.dataset.overlay as NonNullable<Overlay>, event.shiftKey)
}

function stepScene(direction: number, automatic = false) {
  const index = scenes.findIndex(button => button.dataset.scene === deck.selected.scene)
  choose(scenes[(index + direction + scenes.length) % scenes.length], false, automatic)
}

let cycleMeter = -1
function showCycle() {
  const percent = Math.floor(cycle.progress * 100)
  if (percent === cycleMeter) return
  cycleMeter = percent
  cycleButton.style.setProperty('--elapsed', percent + '%')
}
cycleButton.onclick = () => {
  cycle.enabled = !cycle.enabled
  cycle.restart(performance.now())
  cycleButton.setAttribute('aria-pressed', String(cycle.enabled))
  showCycle()
}
cycleTime.onchange = () => {
  const interval = parseInt(cycleTime.value, 10)
  cycle.bars = cycleTime.value.endsWith('b') ? interval : 0
  if (!cycle.bars) cycle.seconds = interval
  cycle.restart(performance.now())
  showCycle()
  cycleTime.blur()
}

function swatch(element: HTMLElement, colors: readonly number[]) {
  element.style.setProperty('--first', 'rgb(' + colors.slice(0, 3).join(' ') + ')')
  element.style.setProperty('--second', 'rgb(' + colors.slice(3).join(' ') + ')')
}

function selectPalette(index: number) {
  deck.selectPalette(index, playback.time, playback.paused)
  reflectLooks()
}

function showPalette() {
  const palette = deck.selected.palette
  const { name, colors } = palettes[palette.index]
  swatch(picker, colors)
  picker.title = 'Palette · ' + name + ' (C to cycle)'
  picker.setAttribute('aria-label', 'Color palette, ' + name)
  const accent = 'rgb(' + colors.slice(0, 3).join(' ') + ')'
  document.documentElement.style.setProperty('--accent', accent)
  spectrum.setAccent(accent)
  paletteButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === palette.index)))
}

function openPicker(open: boolean, returnFocus = false) {
  choices.hidden = !open
  picker.setAttribute('aria-expanded', String(open))
  if (open) paletteButtons[deck.selected.palette.index].focus({ preventScroll: true })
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
  if (autoSync && document.activeElement === bpm) bpm.select()
  paintSlider(tempoControl)
}
function changeBpm(value: number, now: number) {
  if (autoSync) setAuto(false)
  clock.change(value, now)
  showBpm()
}
function adjustTempo(direction: number, coarse: boolean) {
  changeBpm(clock.bpm + direction * (coarse ? 5 : 1), performance.now())
}
byId('bpmDown').onclick = event => adjustTempo(-1, event.shiftKey)
byId('bpmUp').onclick = event => adjustTempo(1, event.shiftKey)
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

function syncBeat(tap: boolean) {
  const now = performance.now()
  if (tap) {
    if (autoSync) setAuto(false)
    const estimate = taps.tap(now)
    if (estimate) changeBpm(estimate, now)
  }
  clock.sync(now)
  if (!playback.paused && deck.advance(0, true)) reflectLooks()
  previousBeat = -1
  const key = byId(tap ? 'tap' : 'sync')
  key.classList.add('pressed')
  window.setTimeout(() => key.classList.remove('pressed'), 120)
}
// Trigger on contact, not release. Keyboard and assistive clicks have detail 0.
for (const id of ['tap', 'sync']) {
  byId(id).onpointerdown = event => {
    if (event.button === 0 && event.isPrimary) syncBeat(id === 'tap')
  }
  byId(id).onclick = event => { if (!event.detail) syncBeat(id === 'tap') }
}

const audio = new AudioInput((event, message) => {
  sources.update()
  spectrum.refresh(event === 'connected' || event === 'stopped')
  if (event === 'stopped' && autoSync) setAuto(false)
  if (event === 'connected') {
    lastMatch = -Infinity
    tracker.reset()
    if (renderer) notify('')
  }
  showAuto()
  if (message) notify(message)
})
const sources = sourceMenu(audio)
const spectrum = spectrumPreview(audio, measure, () => {
  tracker.reset()
  lastMatch = -Infinity
  showAuto()
})
showPalette()

function showAuto() {
  const locked = Number.isFinite(lastMatch)
  const name = audio.name || inputNames[audio.selected.kind]
  auto.setAttribute('aria-label', 'Auto sync from ' + name)
  auto.setAttribute('aria-pressed', String(autoSync))
  auto.dataset.locked = String(locked)
  const noBass = audio.lowHz >= 160
  auto.querySelector('span')!.textContent = !autoSync ? 'Auto BPM' : locked ? 'Locked' : noBass ? 'No bass' : 'Listening'
  auto.title = !autoSync ? 'Auto sync from ' + name + ' (A)' : locked ?
    'Following ' + name + '. Click for manual tempo (A)' :
    noBass ? 'Include frequencies below 160 Hz for Auto BPM. Holding the last tempo.' :
    'Waiting for a regular kick pattern. Click for manual tempo (A)'
}

function setAuto(enabled: boolean) {
  autoSync = enabled
  lastMatch = -Infinity
  tracker.reset()
  showAuto()
  if (enabled && !audio.live && !audio.pending) void audio.toggle()
  else if (!enabled && audio.pending && !audio.live) audio.stop()
}
showAuto()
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
  clock.follow(estimate.bpm, estimate.beatTime - audio.analysisDelay, now, first)
  lastMatch = now
  if (first) {
    previousBeat = -1
    if (!playback.paused && deck.advance(0, true)) reflectLooks()
    showAuto()
  }
  // Focusing the number does not leave Auto. Only an actual edit takes over.
  if (first || previous !== clock.bpm) showBpm()
}

const pause = byId('pause')
const flash = byId('flash')
function changePlayback(control: 'pause' | 'motion' | 'pulse' | 'flash') {
  const held = playback.paused
  if (control === 'pause') playback.togglePause()
  if (control === 'motion') playback.motion = !playback.motion
  if (control === 'pulse') playback.togglePulse()
  if (control === 'flash') playback.flash.enabled = !playback.flash.enabled
  lighting.block(playback.paused || projector.blackedOut)

  // A queued take waits for the next musical boundary after resuming.
  if (held && !playback.paused && deck.queued) deck.queue(deck.queued, clock.beats(performance.now()))
  const label = playback.paused ? 'Resume' : 'Pause'
  pause.setAttribute('aria-pressed', String(playback.paused))
  pause.setAttribute('aria-label', label + ' visuals')
  pause.title = label + ' visuals (K)'
  pause.querySelector('span')!.textContent = playback.paused ? 'Play' : 'Pause'
  byId('motion').setAttribute('aria-checked', String(playback.motion))
  byId('pulse').setAttribute('aria-checked', String(playback.pulse))
  flash.disabled = !playback.pulse
  flash.title = playback.pulse ? 'Rate-limited flash accents (L)' : 'Enable Pulse to use Flash'
  flash.setAttribute('aria-checked', String(playback.flash.enabled))
}
for (const control of ['pause', 'motion', 'pulse', 'flash'] as const) {
  byId(control).onclick = () => changePlayback(control)
}

function sceneName(look: Look) {
  return scenes.find(button => button.dataset.scene === look.scene)!.getAttribute('aria-label')!
}

function describe(look: Look) {
  return sceneName(look) + ' · ' + palettes[look.palette.index].name +
    (look.overlay ? ' + ' + catNames[look.overlay] : '')
}

// With a projector the laptop previews full-size, with a small live monitor.
// On a single screen the main canvas stays live and the small monitor previews.
function reflectLooks() {
  const projecting = projector.active
  const { preview, selected, live } = deck
  catButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.overlay === selected.overlay)))
  canvas.setAttribute('aria-label', 'Animated ' + sceneName(projecting ? selected : live))
  scenes.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.scene === selected.scene)))
  showPalette()
  byId('blackout').hidden = !projector.blackedOut
  byId('cue').setAttribute('aria-pressed', String(!!preview))
  byId('cue').title = preview ? 'Cancel preview (Q)' : 'Preview privately (Q), then press G to go live'
  cueBar.hidden = !preview
  if (!preview) return
  byId('liveName').textContent = describe(live)
  byId('cueName').textContent = describe(preview)
  byId('beat').setAttribute('aria-pressed', String(deck.queued === 'beat'))
  byId('bar').setAttribute('aria-pressed', String(deck.queued === 'bar'))
  const label = projecting ? 'Live' : 'Cue'
  byId('monitorLabel').textContent = label
  monitor.setAttribute('aria-label', label + ' monitor')
  if (!miniRenderer && !monitor.isConnected) {
    try {
      cueBar.querySelector('.monitor')!.prepend(monitor)
      miniRenderer = createRenderer(monitor)
      miniRenderer.resize(224, 126, 1)
    } catch {
      notify('Small preview unavailable. The cue names and controls still work.')
    }
  }
}

new ResizeObserver(() => {
  monitorSpace = cueBar.hidden ? 0 : cueBar.offsetTop + cueBar.offsetHeight
}).observe(cueBar)
monitor.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  miniRenderer = undefined
})
monitor.addEventListener('webglcontextrestored', () => {
  monitor.remove()
  reflectLooks()
})

function toggleCue() {
  if (deck.preview) deck.cancel()
  else deck.begin()
  reflectLooks()
}
function take(boundary?: Boundary) {
  if (!deck.preview) return
  if (boundary) deck.queue(boundary, clock.beats(performance.now()))
  else deck.take()
  reflectLooks()
}
byId('cue').onclick = byId('cancel').onclick = toggleCue
byId('take').onclick = () => take()
byId('beat').onclick = () => take('beat')
byId('bar').onclick = () => take('bar')
byId('cut').onclick = byId('blackout').onclick = () => {
  projector.blackedOut = !projector.blackedOut
  lighting.block(playback.paused || projector.blackedOut)
  byId('cut').setAttribute('aria-pressed', String(projector.blackedOut))
  byId('blackout').hidden = !projector.blackedOut
}

function toggleHelp() {
  lighting.release()
  openPicker(false)
  sources.close()
  if (help.open) help.close()
  else help.showModal()
}
byId('keys').onclick = byId('closeKeys').onclick = toggleHelp
help.onclick = event => {
  if (event.target !== help) return
  const rect = help.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) help.close()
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
  lighting.release()
  openPicker(false)
  sources.close()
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
function nudge(input: HTMLInputElement, step: number) {
  input.valueAsNumber += step
  input.dispatchEvent(new Event('input'))
}

let tabNavigation = false
document.addEventListener('pointerdown', () => { tabNavigation = false })
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && lighting.cancel()) {
    event.preventDefault()
    return
  }
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      event.target instanceof HTMLSelectElement ||
      (event.target instanceof HTMLInputElement && event.target.type === 'number') || event.defaultPrevented) return
  const key = event.key.toLowerCase()
  if (key === 'tab') {
    tabNavigation = true
    return
  }
  if (key === '?' || key === '/') {
    event.preventDefault()
    if (!event.repeat) toggleHelp()
    return
  }
  if (help.open) return
  if (key === 'enter') {
    if (event.target === byId('holdStrobe') && (tabNavigation || !deck.preview)) {
      event.preventDefault()
      if (!event.repeat) lighting.hold('enter')
      return
    }
    // Let Enter select menu items and keep Tab navigation usable.
    if (!choices.hidden || sources.open || !deck.preview || event.repeat ||
        (tabNavigation && event.target instanceof HTMLButtonElement)) {
      if (event.repeat) event.preventDefault()
      return
    }
    event.preventDefault()
    take(event.shiftKey ? 'bar' : 'beat')
    return
  }
  if (key !== 'shift') tabNavigation = false
  if (key.startsWith('arrow') && ((event.target instanceof HTMLInputElement && event.target !== tempoControl) ||
      !choices.hidden || sources.open)) return
  if ((key === 'pageup' || key === 'pagedown') && event.target instanceof HTMLInputElement) return
  if (sources.open && key !== 'shift') {
    sources.close(true)
    if (key === 'escape') {
      event.preventDefault()
      return
    }
  }
  if (event.repeat && !key.startsWith('arrow') && !['[', ']', '=', '+', '-'].includes(key)) return
  // On most keyboards Shift changes the printed symbol on the number row.
  const digit = /^(Digit|Numpad)[0-9]$/.test(event.code) ? event.code.slice(-1) : key
  if (/^[0-9]$/.test(digit)) {
    event.preventDefault()
    if (!choices.hidden) openPicker(false, true)
    choose(scenes[(Number(digit) + 9) % 10], event.shiftKey)
    return
  }
  switch (key) {
    case 'escape':
      if (!choices.hidden) {
        event.preventDefault()
        openPicker(false, true)
      } else if (deck.preview) {
        event.preventDefault()
        toggleCue()
      }
      return
    case 'q':
      openPicker(false)
      toggleCue()
      break
    case 'g': take(); break
    case 'i': toggleCat('scuba', event.shiftKey); break
    case 'o': toggleCat('dance', event.shiftKey); break
    case 'd': cycleButton.click(); break
    case 'v': byId('spectrum').click(); break
    case 'w': lighting.white.click(); break
    case ',': case '.': lighting.nudgeRate(key === ',' ? -1 : 1); break
    case 'x':
      if (event.shiftKey) lighting.sync.click()
      else lighting.hold()
      break
    case 'pageup': case 'pagedown': stepScene(key === 'pageup' ? -1 : 1); break
    case 'arrowleft': case 'arrowright': case 'arrowup': case 'arrowdown':
      adjustTempo(key === 'arrowup' || key === 'arrowright' ? 1 : -1, event.shiftKey)
      break
    case '[': case ']': nudge(sens, key === '[' ? -5 : 5); break
    case '-': case '+': case '=': nudge(reaction, key === '-' ? -5 : 5); break
    case 'k': pause.click(); break
    case 'r': byId('motion').click(); break
    case 'u': byId('pulse').click(); break
    case 'l': flash.click(); break
    case 'b': byId('blackout').click(); break
    case 'c':
      selectPalette(deck.selected.palette.index + (event.shiftKey ? -1 : 1))
      if (!choices.hidden) openPicker(false, true)
      break
    case 'h': togglePanel(); break
    case 'f': void fullscreen(); break
    case 'm': void audio.toggle(); break
    case 'a': setAuto(!autoSync); break
    case 'p': projector.open(); break
    case 't': syncBeat(true); break
    case 's': case ' ': syncBeat(false); break
    default: return
  }
  event.preventDefault()
})

let renderer: ReturnType<typeof createRenderer> | undefined
let width = 0
let height = 0
let inset = 0
let topInset = 0
let panelSpace = 0
let lastTime = 0
let animationFrame = 0
let resolution = 1
let elapsed = 0
let frames = 0
let driver: Window = window
let frameOffset = 0

const projector = new Projector(() => {
  reflectLooks()
  output.setAttribute('aria-pressed', String(projector.active))
  output.title = projector.active ? 'Focus visuals-only window (P)' : 'Open visuals-only window (P)'
  if (driver === projector.driver) return
  if (!driver.closed) driver.cancelAnimationFrame(animationFrame)
  driver = projector.driver
  frameOffset = driver.performance.timeOrigin - performance.timeOrigin
  animationFrame = driver.requestAnimationFrame(render)
}, notify)
output.onclick = () => projector.open()
window.addEventListener('pagehide', () => {
  sources.close()
  audio.stop()
  projector.close()
})

function measure() {
  panelSpace = panel.offsetHeight + parseFloat(getComputedStyle(panel).bottom)
  if (!spectrum.panel.hidden) panelSpace += spectrum.panel.offsetHeight + 10
}
function resize() {
  width = Math.max(1, canvas.clientWidth)
  height = Math.max(1, canvas.clientHeight)
  measure()
  renderer?.resize(width, height, resolution)
}
window.addEventListener('resize', resize)
new ResizeObserver(measure).observe(panel)

function render(timestamp: number) {
  // Sample at the display's frame boundary. JS callback latency varies even
  // when the display is perfectly regular. Translate popup timestamps to
  // the controller's clock so switching drivers cannot restart a beat.
  const now = Math.max(lastTime, timestamp + frameOffset)
  animationFrame = driver.requestAnimationFrame(render)
  const delta = now - lastTime
  const dt = Math.min(0.1, Math.max(0, delta / 1000))
  lastTime = now

  // Keep the stage centered as controls slide out. No layout reads per frame.
  inset += ((hidden ? 0 : panelSpace) - inset) * (1 - Math.exp(-dt * 16))
  const top = hidden || !deck.preview ? 0 : monitorSpace
  topInset += (top - topInset) * (1 - Math.exp(-dt * 16))
  const signal = audio.sample(now, dt, sens.valueAsNumber * 0.01)
  spectrum.draw(now, hidden)
  if (autoSync && audio.live) trackBeat(now, signal.kick)
  const beat = clock.beats(now)
  if (!playback.paused && deck.advance(beat)) reflectLooks()
  const count = Math.floor(beat)
  const down = count > previousBeat
  if (down) {
    previousBeat = count
    meter.forEach((dot, i) => dot.classList.toggle('lit', i === (count & 3)))
  }

  if (cycle.enabled) {
    if (cycle.advance(now, playback.paused || projector.blackedOut, !!deck.preview, down, beat)) stepScene(1, true)
    showCycle()
  }
  playback.advance(now, clock.motion(now), beat, down, signal, reaction.valueAsNumber * 0.01)
  const { live, preview } = deck
  if (live.overlay || preview?.overlay) cats.motion.advance(beat, playback.motion && !playback.paused)
  playback.update(live)
  if (preview) playback.update(preview)
  const shade = lighting.background(now, beat, down, clock.bpm)
  // Resizing clears a WebGL canvas. Adjust before drawing so the audience
  // never gets a blank frame when the backing resolution changes.
  if (delta > 0 && delta < 120) {
    elapsed += delta
    frames++
    if (elapsed > 2500) {
      if (elapsed / frames > 20.5 && resolution > 0.64 &&
          (canvas.width * canvas.height > 680000 || projector.active)) {
        resolution = Math.max(0.64, resolution * 0.83)
        renderer?.resize(width, height, resolution)
        projector.setResolution(resolution)
      }
      elapsed = frames = 0
    }
  }
  projector.draw(live, playback, shade, cats.clip(live.overlay))
  if (!renderer || document.hidden) return
  const projecting = projector.active
  const stage = projecting && preview ? preview : live
  if (!projecting && projector.blackedOut) renderer.blackout()
  else {
    const area = Math.max(1, height - inset - topInset)
    playback.compose(mesh, stage, width, area)
    if (topInset > 0.1) {
      for (let i = 1; i < mesh.count * 4; i += 4) mesh.placement[i] += topInset
    }
    renderer.draw(mesh, stage.palette.ink, shade, cats.clip(stage.overlay), topInset, area)
  }
  if (preview && miniRenderer && !hidden) {
    const mini = projecting ? live : preview
    playback.compose(mesh, mini, 224, 126)
    miniRenderer.draw(mesh, mini.palette.ink, shade, cats.clip(mini.overlay))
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
