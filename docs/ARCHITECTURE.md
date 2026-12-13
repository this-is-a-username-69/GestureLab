# Architecture

Status: M0. Only the core experiment contract exists so far; other systems are
planned.

## Systems

| System | Folder | Responsibility |
|---|---|---|
| Core | `src/core` | App shell, experiment registry, settings, events |
| Tracking | `src/tracking` | Camera, MediaPipe, smoothing, gesture recognition |
| Interaction | `src/interaction` | Input adapters and the InteractionManager |
| Rendering | `src/rendering` | Canvas helpers, graph rendering |
| Learning | `src/learning` | Theory panels, presets, history |
| Labs | `src/labs/*` | Independent experiment modules |
| UI | `src/ui` | Design system and layout components |

## Data flow

```
Webcam -> CameraManager -> HandTracker (MediaPipe, paced) -> HandSmoother
       -> GestureRecognizer -> HandInteractionAdapter --+
Mouse  -> attachMouse ---------------------------------+--> InteractionManager -> Experiment
```

Experiments subscribe to `InteractionManager` and receive pointer events
(enter, move, down, up, cancel, leave) in 0..1 view coordinates. They never see
MediaPipe, gestures or the camera.

| Hand gesture | Pointer event |
|---|---|
| Pointing | enter, move |
| Pinch starts / ends | down / up (released) |
| Fist during a grab | cancel, then leave (idle) |
| Open palm | up if grabbing, then leave (paused) |
| Hand lost for more than 200 ms | up (lost) if grabbing, then leave (lost) |

## Key rules

1. Experiments never import MediaPipe or camera code.
2. Mouse and hand are both input adapters that produce the same standardized
   interaction events.
3. Simulation updates are separated from rendering.
4. Every experiment implements the `Experiment` interface
   (`src/core/experiment.ts`) and is registered in `ExperimentRegistry`.

## Decisions

- Canvas 2D is the default renderer; Three.js is added only when 3D has clear
  educational value (not in 0.1).
- SQLite is deferred; settings and history use simple local storage until
  structured queries are needed (around M6).
- The registry holds instances for now. It may change to factories in M2 so
  each visit starts from a fresh state.

## App shell

`src/app/app.ts` maps the location hash (`src/core/router.ts`) to a view:
dashboard, lab page, settings, or experiment workspace. Experiments are
registered as factories in `src/app/experiments.ts`, so every visit starts fresh.

`ExperimentHost` (`src/app/host.ts`) runs an experiment: it sizes the canvas for
the display, calls `update()` with a fixed 1/60 s step (`FixedStepper`), and
calls `render()` once per display frame. Input reaches experiments only through
`InteractionManager` (mouse, keyboard and hand adapters).