## Blackglass

A near-black procedural background, drifting color ribbons, and layered cut glass. No textures, images, videos, or alternate maps are required by the renderer.

Motion is choreographed rather than connected directly to the waveform. Individual accents open or contract the layers, signed optical zoom changes the glass projection, and larger accents add a turn and a one-way diagonal front. Those actions peak and settle at different times. The camera no longer receives beat, amplitude, or world-speed sway. **Gesture strength** sets how far the geometry travels.

On Windows, extract the complete ZIP and choose **Windows audio** for sound on the default output, **Demo audio**, or a local file. Live wallpaper remains experimental and was not retested on an exposed desktop in this release.

## Validation

- 20 automated tests passed, including a controlled 120 BPM fixture for separate gesture curves, no beat-driven camera displacement, and reduced-motion scaling.
- On the local Windows machine, an external synthetic rhythm and chord change drove bloom, fold, rotation, positive and negative zoom, and the diagonal sweep through the actual app. The renderer advanced across 476 callbacks; p95 callback interval was 17 ms, with a worst interval of 33.4 ms. No sampled callback observed a frozen app clock. This is an offscreen viewport check, not a claim of fixed FPS or subjective smoothness on every display or track.
- The standalone EXE is unsigned. The assets include a SHA-256 manifest.
