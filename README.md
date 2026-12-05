# Signal Voyager

**Audio-Reactive Desktop Cockpit · v0.1.0**

A procedural 3D spacecraft, VEIL‑09, flies through a crystal canyon, a volumetric nebula and a ringed planet. The ship is an actual generated mesh (lofted hull, extruded wings, separate cockpit canopy and twin engine nacelles), not a 2D sprite, video overlay or downloaded model.

## Open it

1. Extract the entire ZIP into a fresh folder. Do not open index.html from inside the compressed file.
2. Open **index.html** in a recent Chrome or Edge with WebGL 2 and graphics acceleration.
3. Click **Demo audio** for an original synthesized loop, or **Open audio** to play a local song. The app does not upload audio and does not require sign-in or Internet for this flow.
4. Click **Inspect ship** (I) and drag the view to orbit the ship, or click **Scenic** (H) to hide the HUD. Press H again to restore it. Settings lets you select a route, variation, color, render quality, trails and audio sensitivity.

No playback has to be active. Without a signal the ship cruises and changes sectors at a relaxed pace. With music, adaptive spectral flux and a minimum beat interval drive engine thrust; a slower energy envelope and phrase-length gate govern when automatic sector transitions are eligible. It is not a chord recognizer, a strict BPM grid, or a guaranteed chorus detector.

## Desktop cockpit

Settings controls optional clock, song title, mini spectrum, calendar/note and a dock of web links. To pin a link, add it in **Widgets**. Settings, text notes and links use browser local storage when supported. The renderer readout contains measured render FPS and draw geometry, not native CPU/RAM data. A web wallpaper cannot rearrange Windows desktop icons or launch native apps. The app does not access your OS calendar.

## Wallpaper Engine on Windows (optional)

An existing Wallpaper Engine installation can import this distribution as a Web wallpaper. Put only the files in the runtime ZIP in a dedicated folder, then drag index.html onto **Create Wallpaper** in its editor. Test in the editor before making it your desktop. The adapter accepts its system audio callback; track metadata is available only when the Wallpaper Engine media integration is on and the player supplies it. A regular browser tab cannot hear other desktop apps. See the host's [Web import guide](https://docs.wallpaperengine.io/en/web/first/gettingstarted.html), [audio callback guide](https://docs.wallpaperengine.io/en/web/audio/visualizer.html), and [media integration guide](https://docs.wallpaperengine.io/en/web/audio/media.html).

The host callbacks are implemented and exercised with simulated input; this build was not tested inside the installed Steam app or on a physical Windows GPU. The Wallpaper Engine app itself is separate from this free download.

## Source map

* **ship.js** — deterministic triangle mesh generation with normals, materials and twin engine anchors.
* **universe.js** — GLSL signed distance fields for the canyon, raymarched density for the nebula, analytic planet and rings.
* **flight.js** — adaptive onset detection, speed envelopes, world choreography independent of rendering.
* **renderer.js** — WebGL 2 passes, full-resolution ship, lower/adaptive-resolution scenery, adjustable camera, additive particles.
* **audio.js** — built-in synthesized track, browser-local audio playback and optional host callbacks.
* **cockpit.js / cockpit.css** — overlay, settings and local widgets.

## Checks

Run **node --test tests/unit.cjs**. To reproduce the software GPU capture on Linux with Mesa EGL/GLES and Pillow:

    node tests/trace.cjs crystal > /tmp/voyager-frame.json
    python tests/replay.py /tmp/voyager-frame.json qa/crystal.jpg

This records the actual renderer's shader, mesh and draw calls and replays them on OpenGL ES 3. It is not a browser integration test. The output in qa/ covers all three sectors, inspect mode and a tall viewport. Real browser validation on the target computer is still required before reporting hardware-specific FPS or host compatibility. The 10-second teaser uses rendered frames; scene selections are choreographed in the capture harness, not presented as automatic song-section detection.

