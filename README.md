# Signal Voyager

**A procedural 3D flight, piloted by sound.**

[Free download](../../releases/latest) · [Hướng dẫn tiếng Việt](BAT-DAU.txt) · [Changelog](CHANGELOG.md)

![VEIL‑09 flying through Prism Cathedral, a procedural megastructure](docs/prism-cathedral.png)

*App render generated from the procedural mesh and GLSL scene, not a video or downloaded model.*

A procedural 3D spacecraft, VEIL‑09, flies through six abstract procedural sectors: Prism Cathedral, Crystal Fields, Mirror Rift, Fractal Gate, Phase Garden and Nebula Passage. The current route has no planet or black-hole maps. The runtime includes no video files or pre-rendered wallpaper frames. Shaders generate each frame from live time, geometry and the audio signal. The ship is an actual generated mesh (lofted hull, extruded wings, separate cockpit canopy and twin engine nacelles), not a 2D sprite, video overlay or downloaded model.

## Start flying

**Windows x64:** Download the Windows portable ZIP from [Releases](../../releases/latest), extract it, then run **Signal-Voyager.exe**. Keep its DLLs and `assets/` folder beside the executable. The app uses the Microsoft WebView2 Runtime and opens its own window; it does not launch a browser tab or install a background service. Use **F11** for fullscreen and **Esc** to exit fullscreen. Closing the window sends it to the Windows notification area. Use its tray icon to reopen or select **Exit** to stop it.

**Browser or Wallpaper Engine:** Extract the Web ZIP to a new folder and open **index.html** in Chrome or Edge with WebGL 2 and graphics acceleration. No build or account is required.

- **Demo audio** plays an original synthesized loop. **Open audio** plays a local file. Neither audio source is uploaded.
- **Inspect ship** (I) lets you drag to orbit the real mesh. Return to flight for the stabilized behind-the-ship camera.
- **Scenic** (H) hides the HUD. Settings controls route, time per world (20 seconds by default; 20–240 seconds), palette, variation, quality, trails and sensitivity.

No playback has to be active. Without a signal the ship cruises and changes sectors at a relaxed pace. The chase camera uses critically damped motion, and fast audio transients animate the engines and send a local ripple through the scene without jolting the camera. Sector changes use a gradual, layered iris portal. The next world is visible through the lens before it fills the view. Beats never open unsolicited portals. With music, adaptive spectral flux and a minimum beat interval drive engine thrust; a slower energy envelope and phrase-length gate govern when automatic sector transitions are eligible. The Foundry separates motion into independent lanes: kick transients travel along the structure and push the engines; sustained bass moves apertures; mids twist vanes; treble adds wake light and sparks. These are band envelopes, not separated vocal, drum, or instrument stems.

It is not a chord recognizer, a strict BPM grid, or a guaranteed chorus detector.

## Windows audio and live desktop

- **Windows audio** analyzes the system's default playback output with WASAPI, including audio from an external player on that output. It is session-only and off until selected. Select it again to stop, or start the local file/demo instead. No microphone, WAV recording, audio upload, or track-title access.
- **Settings → Start live wallpaper** puts the moving scene behind desktop icons. Right-click the tray icon to stop or reopen the preview. It does not change the configured Windows picture. This is an opt-in Explorer integration for one monitor, not a supported Microsoft wallpaper API. A changed or incompatible desktop returns to preview rather than forcing an overlay.

[Microsoft WASAPI loopback overview](https://learn.microsoft.com/en-us/windows/win32/coreaudio/loopback-recording)

## Desktop cockpit

Settings controls optional clock, song title, mini spectrum, calendar/note and a dock of web links. Use **Edit Layout** to position and resize widgets; lock the layout when done. To pin a link, add it in **Widgets**. Settings, text notes and links use browser local storage when supported. The renderer readout contains measured render FPS and draw geometry, not native CPU/RAM data. A web wallpaper cannot rearrange Windows desktop icons or launch native apps. The app does not access your OS calendar.

**Set Windows wallpaper** captures a still frame from the flight and sets it as a Windows Picture after confirmation, with a guarded restore for the previous compatible picture. This static option is independent of live wallpaper mode.

## Wallpaper Engine on Windows (optional)

An existing Wallpaper Engine installation can import this distribution as a Web wallpaper. Put only the files in the runtime ZIP in a dedicated folder, then drag index.html onto **Create Wallpaper** in its editor. Test in the editor before making it your desktop. The adapter accepts its system audio callback; track metadata is available only when the Wallpaper Engine media integration is on and the player supplies it. A regular browser tab cannot capture audio from other desktop apps. The EXE has its own Windows output option without metadata. See the host's [Web import guide](https://docs.wallpaperengine.io/en/web/first/gettingstarted.html), [audio callback guide](https://docs.wallpaperengine.io/en/web/audio/visualizer.html), and [media integration guide](https://docs.wallpaperengine.io/en/web/audio/media.html).

The Wallpaper Engine host callbacks are implemented and exercised with simulated input; this build has not been tested inside the installed Steam app. The Wallpaper Engine app itself is separate from this free download.

## Source map

* **ship.js** — deterministic triangle mesh generation with normals, materials and twin engine anchors.
* **universe.js / dimensions.js / anomaly.js / matrix.js** — sector routing, crystal and mirror architecture, volumetric nebula, recursive gates, folded caustics, and the Prism Cathedral mosaic.
* **flight.js** — adaptive onset detection, speed envelopes, world choreography independent of rendering.
* **renderer.js** — WebGL 2 passes, full-resolution ship, lower/adaptive-resolution scenery, adjustable camera, additive particles.
* **audio.js** — built-in synthesized track, browser-local audio playback and optional host callbacks.
* **cockpit.js / cockpit.css** — overlay, settings and local widgets.
* **native/** — Windows WebView2 host, build recipe and native dependencies documentation.

## Checks

Run **node --test tests/unit.cjs tests/audio.cjs tests/beat-pcm.cjs**. To reproduce the software GPU capture on Linux with Mesa EGL/GLES and Pillow:

    node tests/trace.cjs crystal > /tmp/voyager-frame.json
    python tests/replay.py /tmp/voyager-frame.json qa/crystal.jpg

This records the actual renderer's shader, mesh and draw calls and replays them on OpenGL ES 3. It is not a browser integration test. The output in qa/ covers the six current sectors, inspect mode and a tall viewport. Software-rendered capture timing is not a hardware FPS benchmark. The 10-second teaser uses rendered frames; scene selections are choreographed in the capture harness, not presented as automatic song-section detection.


## Distribution

The ready-to-open wallpaper is offered as a free download. Public source visibility does not grant permission to redistribute or use the source in another project; an open-source license has not been selected.
