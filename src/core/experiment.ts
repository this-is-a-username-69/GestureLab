import type { InteractionManager } from "../interaction/manager";

export type Subject = "math" | "physics" | "music" | "cs" | "tools";

/** Metadata shown in lists; available without creating the experiment. */
export interface ExperimentInfo {
  id: string;
  name: string;
  subject: Subject;
  description: string;
  learningObjectives: string[];
}

export interface ExperimentContext {
  canvas: HTMLCanvasElement;
  /** Already scaled for the display: draw in CSS pixels. */
  ctx: CanvasRenderingContext2D;
  /** Subscribe to pointer events (mouse, hand, keyboard). Experiments never
   *  see the camera or MediaPipe. */
  interaction: InteractionManager;
}

export interface ParameterDef {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export interface Readout {
  label: string;
  value: string;
}

export interface TheoryContent {
  summary: string;
  instructions: string[];
}

export interface Experiment extends ExperimentInfo {
  initialize(context: ExperimentContext): void;
  /** Called with the canvas size in CSS pixels at start and whenever it changes. */
  resize?(width: number, height: number): void;
  /** Fixed time step in seconds; independent of the display frame rate. */
  update(deltaTime: number): void;
  render(): void;
  dispose(): void;

  parameters?: readonly ParameterDef[];
  getParameter?(id: string): number;
  setParameter?(id: string, value: number): void;
  readouts?(): Readout[];
  /** Current equations as LaTeX, shown with the theory; may change every frame. */
  equations?(): string[];
  theory?: TheoryContent;
}