## Prism Continuum

There are no preset maps, scheduled map changes, scene menu, or crossfades between images. One procedural kaleidoscope changes facets, spacing, and color in place. Use **Structural response** to tune how readily the shape reweaves, and **Variation** for the glass pattern seed.

**Windows:** Extract the whole x64 ZIP, open **Signal-Voyager.exe**, and choose **Windows audio**, the built-in demo, or a local song. The Windows audio bridge needs the system's default output. The native live wallpaper option remains experimental on one-monitor Explorer desktops; visible desktop wallpaper was not retested in this release. The Web build can receive broad spectrum through Wallpaper Engine, but that bridge does not expose the precision needed for pitch-class reweaving.

## What was checked

- A 42-second control used identical 120 BPM kicks in both runs: both counted 83 onsets. The repeating-chord control made only its initial configuration (no timed change); the different-chord condition made one additional reweave. Chord spectra came from generated PCM.
- Real external playback on the Windows test machine, using a generator with the same beat before and after the harmony change, produced dominant pitches near MIDI 57 and 62. The renderer advanced and changed structural configuration count from 1 to 2 without WebGL loss. Turning off audio stopped the in-app capture. This was a controlled input, not a transcription benchmark.
- The portable smoke ran at a 640 x 400 CSS viewport (WebGL healthy; 241 RAF samples, p95 17.3 ms). That is not a fullscreen or visual smoothness guarantee.

This release estimates spectral tonal evidence, not isolated vocals, chords by name, or the exact section structure of every track. No audio or images are stored by the visualizer. The downloaded Windows EXE is unsigned.
