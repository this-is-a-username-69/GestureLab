# Roadmap

| Milestone | Scope | Status |
|---|---|---|
| M0 | Project initialization, architecture, docs | Done |
| M1 | Hand-tracking engine | Done |
| M2 | Core interface (dashboard, workspace, settings, mouse fallback) | Done |
| M3 | Mathematics Lab: Function Explorer | Done |
| M4 | Physics Lab: Projectile Simulator | Done |
| M5 | Music Lab: Wave Synthesizer | In Progress |
| M6 | Learning system (theory, presets, history) | Planned |
| M7 | Optimization and release (Windows, Linux) | Planned |
| M8 | Expansion (Computer Science Lab, more labs) | Planned |

## M0 progress

- [x] Tauri 2 + Vite + TypeScript scaffold running
- [x] Experiment interface and registry with tests
- [x] Dark theme and placeholder dashboard
- [x] Module folder skeleton
- [x] Initial documentation
- [x] Remove unused template code

## M1 progress

- [x] Camera manager (permission errors, unplug handling)
- [x] MediaPipe hand tracker (GPU, with CPU fallback)
- [x] Detection pacing and quality tiers (about 30, 20 and 10 Hz)
- [x] One Euro landmark smoothing
- [x] Gesture recognition: pointing, pinch, open palm, fist (hysteresis, debounce, hand-loss grace)
- [x] Coordinate mapping (mirroring, active camera region)
- [x] Interaction layer: InteractionManager with mouse, hand and keyboard adapters
- [x] Tracking service, persistent settings, camera and tracking status
- [ ] Two-hand gestures (zoom, rotate); Function Explorer uses on-screen zoom buttons for now
- [ ] Tune gesture thresholds on more hands and cameras

## M2 progress

- [x] Hash router: dashboard, lab pages, settings, experiment workspace
- [x] Workspace with collapsible tools, parameters and theory panels
- [x] Experiment host: fixed-step simulation, display-scaled canvas
- [x] Mouse and keyboard fallback
- [x] Settings page (tracking quality, mirror camera, swap hands)
- [x] Camera and tracking status indicators
- [x] Interaction Playground tool for practising gestures

## M3 progress

- [x] Quadratic math (vertex, roots, discriminant), validated against reference cases
- [x] Function Explorer: graph, draggable handles, coefficient sliders
- [x] Equations rendered with KaTeX
- [x] Pan and zoom (mouse, keyboard, on-canvas buttons, hand)
- [ ] Other function types (trigonometric, exponential): later, not in the 0.1 scope

## M4 progress

- [x] Projectile physics (closed-form solution), validated against reference cases and conservation laws
- [x] Flight simulation with exact landing, trails for comparison
- [x] Aim by dragging, sliders, launch, auto-fit view with pan and zoom
- [x] Equations and assumptions shown; units everywhere
- [ ] Presets (Earth, Moon, Mars, Jupiter): planned for M6
- [ ] Air resistance and other projectile extensions: later, not in the 0.1 scope

## Known issues

- Hand tracking feels increasingly laggy as the app grows (mouse is fine). To investigate after M7's
  performance milestone starts, or earlier if it blocks testing. Suspects, none measured yet:
  - detection runs on the main thread (about 30 ms per detection), competing with rendering and DOM updates;
  - the workspace rebuilds readouts and KaTeX equations every 150 ms;
  - Function Explorer redraws the full grid, curve, halos and buttons every frame;
  - the Balanced tier (about 20 Hz) may be too slow for pinch and drag.
  Planned first step: an on-screen profiler (render fps, tracking fps, time per frame, time spent in
  detection) so the cause is measured before anything is changed.