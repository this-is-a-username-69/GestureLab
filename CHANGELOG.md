# Changelog

## Unreleased

### Added
- Tauri 2 + Vite + TypeScript project scaffold.
- `Experiment` interface and `ExperimentRegistry` with unit tests.
- Dark-theme placeholder dashboard.
- Module folder skeleton and initial documentation.
- Hand tracking pipeline: camera manager, MediaPipe tracker (GPU with CPU fallback), detection pacer, One Euro smoothing, gesture recognizer.
- Interaction layer: coordinate mapper, InteractionManager, mouse and hand adapters.
- Tracking service, persistent settings, and camera/tracking status with settings on the dashboard.
- App shell: hash router, dashboard, lab pages, settings page, experiment workspace with collapsible panels.
- Experiment host with fixed-step simulation, display-scaled canvas, and keyboard, mouse and hand input.
- Interaction Playground tool for practising gestures.
- Projectile Simulator (aim by dragging, predicted path and flight, equations, auto-fit view); shared graph tools moved to rendering/graph.

### Changed
- Library crate built as `rlib` only to avoid the Windows DLL export limit.
- Function Explorer: pan and zoom (drag, wheel, keyboard, on-canvas buttons, two-pointer pinch), larger handles with grab halos.
- Interaction layer: wheel events from the mouse and the + / - keys.