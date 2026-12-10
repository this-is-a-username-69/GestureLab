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

## Data flow (planned)

```
Webcam -> Tracking -> Gestures ---+
Mouse / keyboard -----------------+--> InteractionManager --> Experiment
```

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