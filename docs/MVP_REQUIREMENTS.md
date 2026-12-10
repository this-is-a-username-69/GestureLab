# GestureLab 0.1: MVP requirements

## Core
- Tauri desktop app, dashboard, laboratory navigation, settings, experiment workspace.

## Hand tracking
- Webcam initialization and status indicators.
- MediaPipe integration with 21-landmark visualization.
- One-hand and two-hand detection.
- Pointing, pinch, and release gestures with basic smoothing.

## Experiments
- **Function Explorer:** plot quadratics, adjust coefficients, show equations,
  update in real time, mouse and hand control.
- **Projectile Simulator:** adjust speed, angle, and gravity; show trajectory,
  maximum height, range, and flight time. State assumptions (no air resistance).
- **Wave Synthesizer:** sine, square, triangle, sawtooth; adjust frequency and
  amplitude; waveform display; audio playback; gesture parameter control.

## Learning
- Theory panels, formulas, instructions, basic presets.

## Excluded from 0.1
- Computer Science Lab, Three.js 3D, SQLite, Linux packaging.

## Acceptance criteria (initial)
- Every experiment is usable with mouse alone.
- Simulation outputs match reference equations in automated tests.
- Camera failure or disconnect does not crash the app.