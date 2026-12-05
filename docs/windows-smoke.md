# Windows host baseline before the split-shader revision

A pre-release Windows x64 host build was launched as Signal-Voyager.exe on Windows with Microsoft WebView2 158.0.4370.45. It exited successfully after observing its own rendered page: WebGL 2 active, Crystal Fields loaded, 1,726 ship triangles, and a 992×620 canvas in a 640×400 CSS viewport.

The first approximately four-second, unfocused smoke run recorded 207 frame intervals in the default rear chase view: median cadence 59.88 FPS (1000 ÷ median frame interval), p95 interval 16.8 ms, and a worst interval of 550.1 ms. The second run, focused and with no binary or asset changes, recorded 240 intervals, 59.88 FPS median cadence, 16.9 ms p95, and 17.7 ms worst. These are two short runs; they do not establish the cause of the first spike or sustained performance across devices, window sizes or scenes.

The unit tests separately check that the rear camera does not snap on synthetic kicks, and that the critically damped motion remains consistent across different time-step subdivisions. The renderer capture harness separately exercised each of the six sectors. Neither replaces an interactive play test across all Windows hardware.
