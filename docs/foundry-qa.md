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
