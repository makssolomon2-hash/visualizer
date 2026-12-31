# Triad

Six audio-reactive WebGL2 scenes with six color palettes, built with TypeScript and Vite. Triad has no runtime dependencies. It starts at 128 BPM with the Hexagon Tunnel scene and the Apricot palette. Both microphone capture and flash accents start off.

## Run locally

Use Node.js 24 and npm. From this folder, run `npm ci` and then `npm run dev`. Open the loopback address that Vite prints. The browser needs WebGL2. Use a localhost address or HTTPS for microphone access.

- `npm test` runs the clock, tap, flash, spectrum, pulse and geometry checks using Node's test runner.
- `npm run build` type-checks and builds the production app in `dist/`.
- `npm run preview` serves the production build locally.
- `npm run portable` also creates `dist/Triad.html`, a self-contained copy you can open directly in a browser. If a browser blocks microphone access from local files, use the local server.

## Play on a second screen

1. Connect the audience display and set your computer to **Extend**. On Windows, press **Win + P** and choose **Extend**. Mirroring duplicates the controls too.
2. Keep the original Triad window on your laptop. Click **Output** (the monitor icon) or press **P**. If the browser blocks the window, allow pop-ups for Triad.
3. Drag the new window to the audience display. Double-click the animation there or press **F** in that window to enter fullscreen.
4. Return to the laptop to operate the set. The output draws only the visual, with no control panel, cursor or notifications. Both windows share one microphone and clock.

Press **P** again on the controller to focus the existing output. Close the output window to end projection without stopping the controller. Keep the controller page open while playing. Closing or reloading it ends the output and releases the microphone.

## Follow the microphone

Click **Auto** or press **A** to enable the microphone and follow the beat. Allow microphone access if prompted. **Listening** means Triad is waiting for a regular bass pulse. After at least four clear kicks, **Locked** means it is matching both tempo and beat timing. Use **Sync** on the first beat of a bar to align the four dots with the track.

If the kick drops out, the clock keeps the last tempo. The button returns to **Listening** after three seconds without a match. Triad follows the beat again when a clear pattern returns. Adjust Sensitivity if the kicks are faint. Syncopated or irregular bass can produce a half-time or double-time reading.

Press **A** again, tap a tempo, or edit the BPM to take manual control. The microphone stays active for audio reactions. Press **M** to stop capture and Auto together. Setting Reaction to zero preserves Auto tempo tracking.

## Scenes and colors

Use the six scene buttons or press a number key. The current BPM, beat grid and Auto Sync settings carry over when you switch.

| Key | Scene | Motion |
| --- | --- | --- |
| 1 | Triangle vortex | Five nested triangles turn and expand. |
| 2 | Orbital rings | Open rings rotate in opposite directions around a pulsing core. |
| 3 | Hexagon tunnel | Alternating hexagons expand out of the center. |
| 4 | Bloom | Eight overlapping circles form a rotating flower that opens with the bass. |
| 5 | Waves | Nine ribbons bend across the screen and swell on each beat. |
| 6 | Iris | Sixteen curved blades spiral around a pulsing aperture. |

Click the split-color circle next to the scene icons to choose **Apricot**, **Glacier**, **Orchid**, **Citrus**, **Ember** or **Mono**. Press **C** to cycle forward or **Shift + C** to cycle backward, even with controls hidden. The colors fade together over 280 ms on both screens. You can also use the arrow keys inside the picker, Enter to select or Escape to close it.

## Live controls

| Key | Action |
| --- | --- |
| 1–6 | Select a scene. |
| C / Shift + C | Next or previous palette. |
| T | Tap tempo. Tap twice or more to set the BPM. |
| S | Sync the downbeat to this instant without resetting the rotation. |
| A | Toggle automatic tempo and beat tracking. |
| M | Toggle the microphone. The button turns orange during capture. |
| P | Open or focus the audience output. |
| F | Toggle fullscreen in the active window. |
| H | Hide or restore the panel. You can also tap the hidden stage to restore it. |

Set the tempo from 60 to 220 using the slider or by typing in the number field. The four dots show the current beat in the bar. Tap or use Sync on the first beat of the track. The clock stays at your chosen tempo even in silence.

Sensitivity adjusts the input level used by the analyzer. Reaction scales the amount of audio-driven motion and brightness. At zero, the selected tempo still animates the visuals. Bass expands the shapes, mids add spin and change the spacing or arc openings, and highs lift the brightness. A new low-frequency attack adds a short pulse.

Flash briefly brightens the selected colors on beats or kicks. It only affects the geometry. Accents are separated by at least 650 ms. Turn Flash off to immediately stop the accent.

## Implementation

- `src/geometry.ts` defines the layers and their motion in beat units.
- `src/palettes.ts` blends color pairs and applies audio brightness and flash accents once per frame for both displays.
- `src/renderer.ts` generates paired vertices in a WebGL2 vertex shader. One instanced triangle strip draw renders a scene. The canvas adapts to sustained low frame rates.
- `src/timing.ts` provides the tempo clock, tap estimator and flash rate limit.
- `src/tracker.ts` estimates tempo and beat timing from recent low-frequency attacks, allowing occasional skipped beats and extra notes.
- `src/projector.ts` renders the same animation in a separate WebGL2 canvas at the audience display's aspect ratio.
- `src/microphone.ts` and `src/spectrum.ts` handle capture, band envelopes and kick detection. Microphone audio stays in the browser. The app does not record, transmit or play back the input. Hiding controls leaves capture active. Press M to release the microphone.
