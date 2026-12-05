# Flight architecture

Signal Voyager has three independent clocks: audio arrives whenever a source has samples, the flight model advances on elapsed time, and the renderer draws as often as the display and quality budget allow. Quiet playback does not invent beats or stop the camera.

| Layer | Responsibility |
| --- | --- |
| audio.js | Local file and synthesized playback, or a host-provided stereo spectrum. Supplies a normalized spectrum and source metadata. |
| flight.js | Detects bass-weighted positive spectral flux against a running floor. Holds a refractory interval between onsets. Uses fast transients for engine response, slower envelopes for motion and scene timing. |
| renderer.js | Moves the view with a critically damped spring. Compiles a separate GPU program for each sector, lazily. Draws low-resolution world, optional portal world, and a separate composite; then renders the crisp mesh and emissive exhaust ribbons. |
| ship.js | Lofted sections, plate extrusions, engine rings, canopy and fins. Generates positions, normals, material parameters and engine anchors without loading a mesh. |
| universe.js / dimensions.js / anomaly.js | Separate scene equations for crystalline solid geometry, cloud density, a ringed planet, mirror reflections, gravitational lensing, and nested gates and a parallel stack of folded caustic planes. |
| native/ | Windows host. Locally packaged assets render inside its WebView2 window, separate from browser or Wallpaper Engine distribution. |

The seed is deterministic. A full automatic voyage increments its journey seed so revisiting a scene does not just play back a recorded loop. The renderer draws one sector per pixel during sector transitions; the transition boundary exposes the destination without a full-screen flash. Variation changes geometry and palette; music steers the continuous motion, rather than mapping every beat to a hard cut. Isolated onsets trigger a localized travelling refraction front. Strong beat groups can open a bounded aperture where the renderer samples a second sector only inside the opening.

Recommended bug reports include screen resolution, renderer quality setting, sector, audio source type and the version. Use the included demo if reproducing with a personal recording would expose anything private.
