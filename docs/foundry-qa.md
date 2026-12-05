# Signal Foundry checks

The portable application contains JavaScript, GLSL, HTML and CSS rather than video assets. Live audio analysis and view transforms are applied to each rendered frame. The preview captures are not runtime material.

## Audio evidence

Generated 48 kHz, 16-bit PCM mixes were processed using a biquad bandpass and a windowed FFT before being evaluated by the flight detector. Known kick start times were withheld from the detector and matched after analysis (±93 ms).

| Fixture | Expected | Detected | Extra events | Median detection delay |
| --- | ---: | ---: | ---: | ---: |
| 95 BPM mix with sustained bass and hi-hats | 20 | 20 | 0 | 19 ms |
| 120 BPM mix | 25 | 25 | 0 | 16 ms |
| 120 BPM with an intentionally quiet kick | 25 | 22 | 2 | 16 ms |
| Sustained bass and hi-hats, no kick | 0 | 0 | 1 | — |
| Beacon Loop synth output with original app gain | 15 | 15 | 0 | 17 ms |

These are reproducible fixture results, not a general music benchmark. The in-app Web Audio analyzer uses its own windowing and timing. Timing and accuracy can vary with frame rate, music and sensitivity.

## Graphics and layout

The included software GLES replay exercised all six scenes, a route portal, and a separate beat pulse in Signal Foundry. The route portal opens only for a sector change; live transients perturb the scene in place. DOM and pointer tests cover widget editing, resize, keyboard control, cancellation and layout persistence. These checks do not modify the Windows desktop.

Open/close-to-tray and still-picture capture are native. No background change is performed by test or at installation. The desktop command is deliberately limited to obtaining and restoring a compatible existing Picture wallpaper after explicit interaction.

## Windows release gate

The first, heavier Foundry shader lost its WebGL context within roughly 0.07 s on the test Windows 11 machine (AMD Radeon 780M, WebView2 158.0.4370.45). The release uses the lighter analytic chamber from the start instead. Its strict smoke checked the app's own clock in addition to browser frame callbacks. The app advanced from 0.45 to 4.47 s, stayed WebGL-healthy, and the 640 x 400 offscreen compositor sample had p95 frame interval 16.8 ms. This is not a general Windows performance guarantee.

An extended native instrumentation run with matching runtime assets exercised the built-in synthesized audio and manually selected Foundry -> Rift -> Foundry. The app advanced from 0.78 to 32.87 s with 1,922 active updates, detected 50 onsets at an estimated 95 BPM, and rendered both portals with no context loss or recovery. It also verified tray hide/suspend/reopen, widget keyboard movement and lock, and scenic capture in memory. It did not write Windows wallpaper settings or test the installed Wallpaper Engine host. The recording does not assess all six scenes on this GPU, full-screen endurance, or onset accuracy across arbitrary music.
