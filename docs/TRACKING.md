# Hand tracking

Status: M1 in progress. Findings below come from benchmark spikes.

## Benchmark results

Machine: Ryzen 5 3500U (Vega 8), 8 GB RAM, Windows 11, Tauri 2 (WebView2),
camera at 640x480, MediaPipe Hand Landmarker (float16 model).

| Setup | Hands | Detect | Tracking rate | Notes |
|---|---|---|---|---|
| Main thread, GPU | 0 | 25-30 ms | 30+ fps | camera-limited |
| Main thread, GPU | 1 | ~31 ms | ~35 fps | 320x240 gives the same time |
| Main thread, GPU | 2 | 45-55 ms | 15-20 fps | |
| Main thread, CPU | 0 | 100-200 ms | 5-6 fps | unusable |
| Main thread, CPU | 2 | 260-300 ms | under 4 fps | unusable |
| Worker, GPU | 1 | 79 ms (640) / 65-70 ms (320) | 10-14 fps | UI stays at 52-56 fps |
| Worker, GPU | 2 | 156 ms | 5 fps | |
| Worker, CPU | 1 | ~195 ms (640) / ~140 ms (320) | | |

Frame transfer to the worker costs about 0.5 ms and is not the bottleneck.
GPU inference is about 2.5 times slower inside the worker than on the main
thread on this machine; the cause is not yet known.

## Decisions

- GPU delegate is the default. CPU is a fallback with a visible warning.
- Tracking runs on the main thread with rate pacing (tiers: High about 30 Hz,
  Balanced about 20 Hz, Low about 10 Hz). One hand by default; two hands on
  demand.
- Camera resolution defaults to 640x480; it does not change main-thread cost.
- A worker backend may be added later behind the same `HandTracker` interface.