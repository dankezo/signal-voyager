# Windows release validation

The exact v0.1.0 portable EXE passed a fresh-profile WinForms/WebView2 smoke test with the shipped assets. WebGL 2 initialized and drew the procedural VEIL-09 mesh (1,726 triangles) in Crystal Fields.

| Check | CSS viewport | Canvas | Median FPS | p95 interval | Worst interval |
| --- | --- | --- | --- | --- | --- |
| Exact retail EXE, rear view, 241 intervals | 640×400 | 992×620 | 59.88 | 17.0 ms | 17.4 ms |
| Separate instrumented host, 493 intervals | 1280×720 | 1984×1116 | 59.88 | 16.9 ms | 99.9 ms |

The separate 8.30-second stress check used the same web assets, adaptive quality (900×507 world buffer), deterministic 120 BPM input and a triggered sector transition. It detected 16 of 17 injected pulses. The 99.9 ms maximum was one interval; these short runs do not establish stutter-free fullscreen performance or validate Windows system-audio capture. Median FPS means 1,000 divided by the median frame interval.

The previous one-program shader prototype took approximately 45.6 s to show its first scene on the Windows test system and was not shipped. This release compiles sector-specific programs and composites them separately.

All seven world shaders and the cross-world aperture also passed the included GLES replay. Nine automated logic tests passed on Windows.
