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

### Changed
- Library crate built as `rlib` only to avoid the Windows DLL export limit.