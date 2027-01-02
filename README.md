# Triad

Ten audio-reactive WebGL2 scenes with six color palettes, built with TypeScript and Vite. Triad has no runtime dependencies. It starts at 128 BPM with the Hexagon Tunnel scene and the Apricot palette. Audio capture, scene cycling, flash accents and background strobe start off.

See the [DJ audio setup guide](AUDIO-SETUP.md) for Pioneer CDJ-2000 with the Allen & Heath Xone:92 and Serato DJ Lite or Pro with the Numark Mixtrack Platinum FX.

## Run locally

Use Node.js 24 and npm. From this folder, run `npm ci` and then `npm run dev`. Open the loopback address that Vite prints. The browser needs WebGL2. Use a localhost address or HTTPS for audio access.

- `npm test` checks playback controls, source switching, audio analysis, cue isolation, scheduled changes, timing, geometry and palette transitions.
- `npm run build` type-checks and builds the production app in `dist/`.
- `npm run preview` serves the production build locally.
- `npm run portable` also creates `dist/Triad.html`, a self-contained copy you can open directly in a browser. If the browser blocks audio capture from local files, use the local server.

## Choose an audio source

Click **Mic ⌃** beside the input icon in the bottom panel. Choosing a source starts it immediately. Press **M** or click the icon to stop or restart the selected input.

| Source | How to connect |
| --- | --- |
| Microphone | Allow microphone access. Triad uses your browser's default recording input. |
| System audio | In Chrome or Edge on Windows, choose **Entire screen** and turn on **Share system audio**. For just one browser tab, select the tab playing the music and enable tab audio. Click **Share**. |
| Mixer | Connect a USB mixer or feed the mixer's REC OUT to an interface's line inputs. Choose **Mixer**, allow browser access to audio inputs and select the device carrying the master mix. |

System audio requires a fresh browser sharing prompt each time. If your browser offers audio for a single window, you can share that window. Otherwise, try a tab or the entire screen. Triad disables the video track and analyzes only the audio. Press **M** or use the browser's **Stop sharing** control to end sharing.

The source button shows the active recording device or shared source. Hover or open the menu to read a long name. Some browsers hide window and tab titles. In that case Triad shows the available source type, such as **Tab audio**, **Window audio** or **Entire screen**.

For a DJ setup, route the master or recording mix to the mixer's USB recording channels. The browser must see a Windows recording input. An ASIO-only output won't appear in the list. The browser calls permission for all recording inputs “microphone”. If it hides device names, Triad briefly opens the default input to reveal them, then releases it. Select the mixer by name. Reopen **Mixer** to refresh the list after connecting hardware.

The current source keeps driving the visuals while you pick a replacement. If you cancel or the new input fails, the previous input stays active. Audio stays local to the browser. Triad never records, uploads or plays it back.

## Read the live spectrum

The spectrum opens on the controller when audio starts. Press **V** or click the graph button beside the input name to hide or reopen it. Triad remembers that choice for this session. The audience output stays free of controls and audio meters.

- Read frequency from left to right on a logarithmic 20 Hz–20 kHz scale. The vertical scale shows the browser analyzer's relative dB values. The colored curve shows current levels. The thin line holds recent peaks and falls away.
- Hover for frequency and level. The graph labels prominent peaks automatically. Click a peak to mark its integer multiples up to 10×. For example, selecting 220 Hz draws guides at 440 Hz, 660 Hz, 880 Hz and higher. A guide marks where an overtone would occur. The measured curve shows whether it is present. Click the root again to clear the guides.
- The analyzer reads the full input before filtering, Reaction and Sensitivity. It keeps monitoring when visuals pause. The spectrum uses a separate 16,384-point FFT at 44.1 or 48 kHz, with 32,768 points above 64 kHz.

## Choose which frequencies drive the visuals

Press **V**. Drag across the graph to choose a band, drag either handle to fine-tune it, or type the **Low** and **High** limits in Hz. You can set this up before connecting audio. For a quick start, try **Kick** to make the tunnel respond to the low end of a drum track.

| Preset | Range | Drives |
| --- | --- | --- |
| All | 20–20,000 Hz | Restores all audio reactions. |
| Kick | 40–120 Hz | Low-end expansion, kick pulses and beat tracking. |
| Bass | 20–160 Hz | Includes deeper sub-bass and the upper part of the bass band. |
| Mids | 160–3,000 Hz | Rotation and shape changes. |
| Highs | 3,000–20,000 Hz | Brightness. |

Dimmed frequencies remain visible for comparison. The filter only affects analysis. It leaves the music unchanged, stays active when you hide the graph or switch sources and resets to **All** on page reload. A dot on the graph button indicates a limited range. Hover over the button to see the limits.

With **Auto BPM** on, changing the band restarts kick detection. **No bass** means the selection excludes the kick detector's range. The clock holds its last tempo until you bring the bass back. The normal BPM animation continues even if nothing is in range. Turn off **Pulse** with **U** to keep just the motion.

The detector estimates each peak's frequency before accepting it. It uses 2,048 samples for **All** and 4,096 for a selected band at 44.1 or 48 kHz (8,192 above 64 kHz). At 48 kHz, the clock compensates for about 21 ms or 43 ms of analysis delay respectively. Very close simultaneous tones can blend. **Kick** selects a frequency band, so bass notes in that same band can also trigger it.

## Play on a second screen

1. Connect the audience display and set your computer to **Extend**. On Windows, press **Win + P** and choose **Extend**. Mirroring duplicates the controls too.
2. Keep the original Triad window on your laptop. Click **Output** (the monitor icon) or press **P**. If the browser blocks the window, allow pop-ups for Triad.
3. Drag the new window to the audience display. Double-click the animation there or press **F** in that window to enter fullscreen.
4. Return to the laptop to operate the set. The output draws only the visual, with no control panel, cursor or notifications. Both windows share one audio input and clock.

Press **P** again on the controller to focus the existing output. Close the output window to end projection without stopping the controller. Keep the controller page open while playing. Closing or reloading it ends the output and releases the audio input.

## Control movement during a set

The playback buttons apply to all scenes on both screens. Motion and Pulse start on. Flash starts off.

| What you want | Control |
| --- | --- |
| Freeze the current frame | Press **K** or click **Pause**. Press it again to resume from that position. |
| Keep moving without pulses | Turn **Pulse** off with **U**. Rotation and travel continue. Beat accents, bass expansion, kick pulses and brightness changes stop. |
| Pulse in place | Leave **Pulse** on and turn **Motion** off with **R**. The beat still drives expansion while rotation and travel hold still. |
| Cut the audience screen to black | Press **B** or click the crossed-out eye beside Output. Repeat to restore the visual. |

Pause holds animation and palette fades. The beat clock and any active audio analysis stay running, so pulses are in time when you resume. Scheduled cues wait for the next selected beat or bar after you resume. You can still choose scenes and colors manually while paused. If both Motion and Pulse are off, press **K** to restart both.

Turning off Pulse also turns off Flash. To bring back flashes, enable Pulse and then press **L**.

## White mode and strobe

**W** toggles a steady white background with dark outlines and the selected accent color. **Strobe** briefly reverses the background on both displays. It flashes white on the standard dark background and dark in White mode. It is separate from the shape-only **Flash** control.

- Click **Strobe** or press **Shift + X** for continuous beat sync. Repeat to stop.
- Hold **X** or press and hold **Hold** for a momentary strobe. It starts on contact and continues on the selected grid. Release to stop. A held strobe also stops if the controller loses focus.
- Choose a division next to **Hold** or use **comma** to slow down and **period** to speed up. The same setting drives both modes. Press **Space** on beat one to realign the pattern.
- **Esc**, Pause and Blackout stop the strobe. It stays off after resuming.

| Division | Pattern | At 120 BPM |
| --- | --- | --- |
| 1/1 | Once per four-beat bar | 2 seconds |
| 1/2 | Every two beats | 1 second |
| 1/4 (default) | Every beat | 500 ms |
| 1/8 | Twice per beat | 250 ms |
| 1/16 | Four times per beat | 125 ms |

Full background reversals are limited to one every 460 ms at most. Faster patterns use softer pulses between full accents. These are subtle in White mode. Pulse length shortens with the selected interval and never exceeds 95 ms.

**Flashing light warning.** The background strobe changes the entire projected image. Leave it off for audiences sensitive to flashing lights. See [W3C guidance on flashing content](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html).

## Put a cat over the visuals

Click **Scuba** or press **I** for the dancing kitten. Click **Dance** or press **O** for the rolling cat. Use the same control again to clear the overlay, or choose the other cat to switch. Both start off. One cat can play at a time over any of the ten scenes, including during automatic scene changes.

Use **Shift + I** or **Shift + O** to try a cat privately. Press **G** to go live, **Enter** to take it on the next beat, or **Shift + Enter** to wait for the next bar. **Esc** cancels the preview. If a cat is already live, cue its own key to preview removing it.

The cats use short, silent loops cut from the original clips. Scuba bounces on every beat. Dance spins once on each of the first three beats, then stands and hops on the fourth. Both follow the same four-beat bar as the stage, including tempo edits, tap tempo and Auto Sync. Press **Space** or **S** on the first beat of a phrase to line up the bar. Cueing a cat mid-song picks up the current beat.

**Pause** or turning off **Motion** holds the pose. Resuming rejoins the current beat. **Blackout** hides the cat with the scene. Both loops are embedded in the portable HTML and leave the DJ input alone.

## Cue a change from the laptop

**Cue** lets you try scenes and colors without changing what the audience sees. Press **Q** to start a preview. Press **Q** again to cancel it. Keep the controller window focused. Press **?** or click the keyboard icon to see the shortcuts. Outside Cue, the ten number keys switch scenes immediately.

1. Press **Shift + 4** to preview Bloom while the audience continues seeing the current scene. You can also press **Q** or click **Cue** to start with a copy of the live scene.
2. Try different scenes with **1–9**, **0** or **Page Up / Page Down**. Press **C** to change the preview palette. The Live and Cue labels show both choices.
3. Use **G** to send the preview live immediately, **Enter** to wait for the next beat, or **Shift + Enter** to wait for the next four-beat bar. The highlighted control shows the selected timing.
4. Press **Esc** to discard the preview and any pending change. Choosing a different scene or palette also clears a scheduled change so you can check your edit before sending it live.

With Output connected, the laptop previews the cue full-size and the small monitor shows the live scene. Without Output, the main canvas stays live and the small monitor previews the cue. Taking a cue preserves its animation and palette fade. Audio, tempo and playback controls affect both views.

Scheduled changes follow BPM edits. A manual downbeat sync or a new Auto Sync lock counts as a downbeat, including for a queued bar. For a precise bar change, use **S** or **Space** on beat one before scheduling.

Press **B** for blackout. With a projector open, only the audience output goes black. The laptop continues to animate and the clock keeps running. On a single screen, blackout clears the main canvas. Press **B** again to restore the current live scene.

## Follow the beat

Click **Auto BPM** or press **A** to follow the selected input. **Listening** means Triad is waiting for a regular bass pulse. After at least four clear kicks, **Locked** means it is matching both tempo and beat timing. The BPM number and fader follow the detected tempo together, even when the number field has focus. Switching inputs keeps the last tempo while Auto listens for a new pattern. Use **Sync** on the first beat of a bar to align the four dots with the track.

If the kick drops out, the clock keeps the last tempo. The button returns to **Listening** after three seconds without a match. Triad follows the beat again when a clear pattern returns. Adjust Sensitivity if the kicks are faint. Syncopated or irregular bass can produce a half-time or double-time reading.

Press **A** again, tap a tempo, or edit the BPM to take manual control. The input stays active for audio reactions. Press **M** to stop capture and Auto together. Setting Reaction to zero preserves Auto tempo tracking.

## Scenes and colors

Use the ten scene buttons or press a number key. The current BPM, beat grid and Auto Sync settings carry over when you switch.

**Cycle** advances through all ten scenes in order, then loops back to the tunnel. Press **D** or click **Cycle** to start or stop. The line under the button shows progress. Choose an interval beside it.

- **Time** offers 5, 10, 15 or 30 seconds, or 1, 2 or 5 minutes. The default is 30 seconds. Each change lands on the first beat at or after the interval, even without audio.
- **Bars** offers 4, 8, 16 or 32 bars of four beats each. Press **Space** on beat one to set the phrase start. If you enable Cycle partway through a bar, the count starts at the next bar. Tempo changes stretch or shorten the interval. Syncing again or acquiring a new Auto BPM lock restarts the phrase.

Choosing a scene manually restarts its timer. Pause and Blackout suspend the countdown. A private Cue takes priority and gives you a fresh interval after you take or cancel it. The selected palette stays in place.

| Key | Scene | Motion |
| --- | --- | --- |
| 1 | Hexagon tunnel | A ring emerges every four beats. Each outline swells on the beat while its inner edge expands steadily. |
| 2 | Triangle vortex | Five nested triangles turn and expand. |
| 3 | Orbital rings | Open rings rotate in opposite directions around a pulsing core. |
| 4 | Bloom | Eight overlapping circles form a rotating flower that opens with the bass. |
| 5 | Waves | Nine ribbons bend across the screen and swell on each beat. |
| 6 | Iris | Sixteen curved blades spiral around a pulsing aperture. |
| 7 | Knot | Striped ribbons weave over and under each other in a turning trefoil. |
| 8 | Prism | Twenty triangular panels open in a wave around a rotating icosahedron. The mids twist the insets. |
| 9 | Dunes | An orbiting moon circles a sliced sun above rolling layers of terrain. |
| 0 | Kaleidoscope | Mirrored polygons fold around a rotating center, with diamonds opening in the gaps. |

Click the split-color circle next to the scene icons to choose **Apricot**, **Glacier**, **Orchid**, **Citrus**, **Ember** or **Mono**. Press **C** to cycle forward or **Shift + C** to cycle backward, even with controls hidden. The colors fade over 280 ms. You can also use the arrow keys inside the picker, Enter to select or Escape to close it.

## Live controls

| Key | Action |
| --- | --- |
| ? | Show or close the shortcut guide. |
| 1–9, 0 | Select a scene directly. |
| Page Up / Page Down | Previous or next scene. |
| I / O | Toggle Scuba or Dance over the selected scene. Add Shift for a private preview. |
| D | Start or stop timed scene changes. |
| Q / Shift + number | Toggle Cue or load a specific scene into preview. |
| C / Shift + C | Next or previous palette. |
| G | Take the preview live now. |
| Enter / Shift + Enter | Take on the next beat or bar. |
| Esc | Stop an active strobe first. Otherwise close a menu or cancel the cue. |
| K | Pause or resume visual playback. |
| R | Toggle rotation and travel. |
| U | Toggle beat and audio pulses. |
| B | Black out or restore the live output. |
| T | Tap tempo. Tap twice or more to set the BPM. |
| S / Space | Sync the downbeat to this instant without resetting the rotation. |
| ← / → or ↓ / ↑ | Lower or raise BPM by one. Hold Shift for five. |
| A | Toggle automatic tempo and beat tracking. |
| M | Toggle the selected audio source. The icon lights up during capture. |
| V | Show or hide the spectrum and reaction filter on the laptop. |
| [ / ] | Decrease or increase sensitivity by five percentage points. |
| − / + | Decrease or increase audio reaction by five percentage points. |
| L | Toggle rate-limited flash accents. |
| W | Switch between dark and white backgrounds. |
| Shift + X | Toggle the beat-synced background strobe. |
| Hold X | Run the background strobe until release. |
| Comma / period | Select a slower or faster strobe division. |
| P | Open or focus the audience output. |
| F | Toggle fullscreen in the active window. |
| H | Hide or restore the panel. You can also tap the hidden stage to restore it. |

Set the tempo from 60 to 220 with the slider, the clickable arrows beside the BPM number, or by typing in the number field. Hold **Shift** while clicking an arrow to step by five. A manual tempo change turns off Auto BPM. Press Enter to leave a number field and resume shortcuts. Arrow keys adjust a focused slider or navigate the open palette picker. The four dots show the current beat in the bar. Tap or use Sync on the first beat of the track. The clock stays at your chosen tempo even in silence.

Sensitivity adjusts the input level used by the analyzer. Reaction scales the amount of audio-driven motion and brightness. At zero, the selected tempo still animates the visuals. Bass expands the shapes, mids add spin and change the spacing or arc openings, and highs lift the brightness. A new low-frequency attack adds a short pulse.

Flash briefly brightens the selected colors on beats or kicks. It only affects the geometry. Accents are separated by at least 650 ms. Turn Flash off to immediately stop the accent.

## Implementation

- `src/geometry.ts` defines the layers and their motion in beat units.
- `src/knot.ts`, `src/prism.ts`, `src/dunes.ts` and `src/kaleidoscope.ts` pair each scene's beat and audio controls with its vertex shader. Knot and Prism use depth testing for overlapping surfaces.
- `src/palettes.ts` blends color pairs and applies audio brightness and flash accents once per frame for both displays.
- `src/renderer.ts` generates paired vertices in a WebGL2 vertex shader. One instanced triangle strip draw renders a scene. The controller and output share the display frame timestamp and can reduce render resolution during sustained slowdowns.
- `src/timing.ts` provides the tempo clock, tap estimator and flash rate limit.
- `src/playback.ts` smooths visual reactions in milliseconds across all ten scenes. Kick detection, cue timing and the cats follow the original beat clock.
- `src/lighting.ts` handles white mode and the synced or momentary background strobe.
- `src/tracker.ts` estimates tempo and beat timing from recent low-frequency attacks, allowing occasional skipped beats and extra notes.
- `src/cues.ts` keeps the preview and live animations independent and schedules changes on the beat grid.
- `src/cat-motion.ts` samples both cats from the beat clock. Each WebGL canvas uploads each cat's pose sheet and motion map once on first use. The shader interpolates between poses at the display frame rate. Fast turns can look a little softer between source frames.
- `scripts/prepare-motion.py` regenerates the checked-in sheets from the silent, masked MP4s in `src/media/`. This optional offline step needs Python, NumPy and OpenCV with WebP and DIS optical flow. Run `python scripts/prepare-motion.py` only when editing the source frames. The normal build uses the generated WebP, PNG and JSON files directly.
- `src/scene-cycle.ts` schedules scene changes by elapsed time or musical bars.
- `src/projector.ts` renders the live animation in a separate WebGL2 canvas at the audience display's aspect ratio.
- `src/source-menu.ts` and `src/audio-input.ts` select and capture a microphone, shared audio or a specific mixer input. Hiding controls leaves capture active.
- `src/reaction-filter.ts` handles range selection. `src/spectrum.ts` measures in-range peaks and detects kicks for every source.
- `src/frequencies.ts` and `src/spectrum-preview.ts` find peaks and render the laptop spectrum and harmonic guides.
