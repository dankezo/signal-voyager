## Counterpoint

Dedicated low, mid and high measurements from the native audio path and the app's local playback drive different motion layers. Bass breathes through the curtains, mid attacks travel along facets, high attacks release sparks, and stable pitch changes leave melodic ribbons. An independent, slower arrangement layer changes spacing, connection density, color warmth and depth movement as the mix changes. Fast layers do not move the camera or pick a new form; the structural generator remains tonal and map-free.

**Windows audio** uses the default Windows output. Demo and local playback also work. A coarse spectrum host can approximate band attacks but does not supply the same tonal precision. Frequency-band cues do not identify or isolate individual instruments. The desktop attachment is experimental and was not retested on an exposed desktop.

## Validation

- 24 automated tests passed. A controlled arrangement pair had the same 23 kick events and held pitch. Openness moved from 0.59 to 0.15, tension from 0.43 to 1.00, with the same topology seed. An offbeat test produced 8 mid attacks, 9 high attacks and 2 note articulations, with no recognized kicks.
- In Windows WebView2, isolated PCM used the actual native audio meter and renderer. With pitch and kick pattern held, the denser passage added 7 mid and 11 high attacks and changed the arrangement without a structural reweave. A later chord change produced one reweave. There were 926 sampled callbacks, p95 16.8 ms, with a 50.1 ms worst sample and no repeated app clock. This is a small offscreen fixture, not a fullscreen or real-song judgment.
- The Windows EXE is unsigned; compare the release ZIPs with the SHA-256 manifest.
