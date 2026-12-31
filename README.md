# Triad

Three procedural WebGL2 visuals built with TypeScript and Vite. Triad has no runtime dependencies. It starts at 128 BPM with the triangle vortex active. Both microphone capture and flash accents start off.

## Run locally

Use Node.js 24 and npm. From this folder, run `npm ci` and then `npm run dev`. Open the loopback address that Vite prints. The browser needs WebGL2. Use a localhost address or HTTPS for microphone access.

- `npm test` runs the clock, tap, flash, spectrum, pulse and geometry checks using Node's test runner.
- `npm run build` type-checks and builds the production app in `dist/`.
- `npm run preview` serves the production build locally.
- `npm run portable` also creates `dist/Triad.html`, a self-contained copy you can open directly in a browser. If a browser blocks microphone access from local files, use the local server.

## Live controls

| Key | Action |
| --- | --- |
| 1 / 2 / 3 | Triangle vortex, orbital rings, hexagon tunnel |
| T | Tap tempo. Tap twice or more to set the BPM. |
| S | Sync the downbeat to this instant without resetting the rotation. |
| M | Toggle the microphone. The button turns orange during capture. |
| F | Toggle fullscreen. |
| H | Hide or restore the panel. You can also tap the hidden stage to restore it. |

Set the tempo from 60 to 220 using the slider or by typing in the number field. The four dots show the current beat in the bar. Tap or use Sync on the first beat of the track. The clock stays at your chosen tempo even in silence.

Sensitivity adjusts the input level used by the analyzer. Reaction scales the amount of audio-driven motion and brightness. At zero, the selected tempo still animates the visuals. Bass expands the shapes, mids add spin and change the spacing or arc openings, and highs lift the brightness. A new low-frequency attack adds a short pulse.

Flash adds a brief warm-white accent on beats or kicks. It only affects the geometry. Accents are separated by at least 650 ms. Turn Flash off to immediately stop the accent.

## Implementation

- `src/geometry.ts` defines the layers and their motion in beat units.
- `src/renderer.ts` generates paired vertices in a WebGL2 vertex shader. One instanced triangle strip draw renders a scene. The canvas adapts to sustained low frame rates.
- `src/timing.ts` provides the tempo clock, tap estimator and flash rate limit.
- `src/microphone.ts` and `src/spectrum.ts` handle capture, band envelopes and kick detection. Microphone audio stays in the browser. The app does not record, transmit or play back the input. Hiding controls leaves capture active. Press M to release the microphone.
