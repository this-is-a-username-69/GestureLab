import { FixedStepper } from "../core/stepper";
import type { Experiment } from "../core/experiment";
import type { InteractionManager } from "../interaction/manager";
import { computeCanvasSize } from "../rendering/canvas";

export interface HostOptions {
  experiment: Experiment;
  canvas: HTMLCanvasElement;
  interaction: InteractionManager;
  /** Called once if the experiment throws; the loop stops. */
  onError?: (error: unknown) => void;
}

const MAX_FRAME_MS = 250;

/**
 * Runs an experiment: sizes the canvas for the display, steps the simulation
 * with a fixed time step, and renders once per display frame. Simulation and
 * rendering are separate, so physics does not depend on the frame rate.
 */
export class ExperimentHost {
  private readonly stepper = new FixedStepper();
  private ctx: CanvasRenderingContext2D | null = null;
  private observer: ResizeObserver | null = null;
  private frameHandle: number | null = null;
  private running = false;
  private last = 0;
  private scale = 1;
  private cssWidth = 0;
  private cssHeight = 0;

  constructor(private readonly options: HostOptions) {}

  start(): void {
    const { experiment, canvas, interaction } = this.options;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is not available.");
    this.ctx = ctx;
    this.running = true;
    try {
      experiment.initialize({ canvas, ctx, interaction });
      this.applySize();
    } catch (error) {
      this.fail(error);
      return;
    }
    this.observer = new ResizeObserver(() => {
      try {
        this.applySize();
      } catch (error) {
        this.fail(error);
      }
    });
    this.observer.observe(canvas);
    this.last = performance.now();
    this.frameHandle = requestAnimationFrame(this.frame);
  }

  dispose(): void {
    this.running = false;
    if (this.frameHandle !== null) cancelAnimationFrame(this.frameHandle);
    this.frameHandle = null;
    this.observer?.disconnect();
    this.observer = null;
    try {
      this.options.experiment.dispose();
    } catch (error) {
      console.error("Experiment dispose failed", error);
    }
  }

  private applySize(): void {
    const { canvas, experiment } = this.options;
    const rect = canvas.getBoundingClientRect();
    const size = computeCanvasSize(rect.width, rect.height, window.devicePixelRatio);
    if (size.pixelWidth === 0 || size.pixelHeight === 0) return;
    if (canvas.width !== size.pixelWidth) canvas.width = size.pixelWidth;
    if (canvas.height !== size.pixelHeight) canvas.height = size.pixelHeight;
    this.scale = size.scale;
    this.cssWidth = size.cssWidth;
    this.cssHeight = size.cssHeight;
    experiment.resize?.(size.cssWidth, size.cssHeight);
  }

  private readonly frame = (now: number): void => {
    if (!this.running || !this.ctx) return;
    const delta = Math.min(now - this.last, MAX_FRAME_MS);
    this.last = now;
    try {
      const steps = this.stepper.advance(delta);
      for (let i = 0; i < steps; i++) this.options.experiment.update(this.stepper.stepMs / 1000);
      this.ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      this.ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);
      this.options.experiment.render();
    } catch (error) {
      this.fail(error);
      return;
    }
    this.frameHandle = requestAnimationFrame(this.frame);
  };

  private fail(error: unknown): void {
    this.running = false;
    console.error("Experiment failed", error);
    this.options.onError?.(error);
  }
}