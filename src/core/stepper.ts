/**
 * Turns variable frame times into a whole number of fixed simulation steps, so
 * physics is deterministic and independent of the display frame rate.
 * If the page falls far behind (tab hidden, slow frame), the backlog is dropped
 * instead of replayed, which avoids a spiral of ever longer frames.
 */
export class FixedStepper {
  private accumulator = 0;

  constructor(
    readonly stepMs: number = 1000 / 60,
    private readonly maxSteps: number = 5,
  ) {
    if (!(stepMs > 0)) throw new RangeError("stepMs must be greater than 0");
    if (!(maxSteps >= 1)) throw new RangeError("maxSteps must be at least 1");
  }

  /** Number of fixed steps to run for a frame that took frameMs. */
  advance(frameMs: number): number {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return 0;
    this.accumulator += frameMs;
    const steps = Math.floor(this.accumulator / this.stepMs);
    if (steps > this.maxSteps) {
      this.accumulator = 0;
      return this.maxSteps;
    }
    this.accumulator -= steps * this.stepMs;
    return steps;
  }

  reset(): void {
    this.accumulator = 0;
  }
}
