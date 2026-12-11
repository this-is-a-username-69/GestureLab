/**
 * One Euro filter (Casiez, Roussel, Vogel, CHI 2012).
 *
 * A low-pass filter whose cutoff rises with the signal's speed: strong
 * smoothing while the hand is still (removes jitter), little smoothing while
 * it moves fast (removes lag). Time is taken from real timestamps, so it works
 * with the uneven sample rates produced by the detection pacer.
 */
export interface OneEuroConfig {
  /** Cutoff in Hz when the signal is still. Lower means smoother but laggier. */
  minCutoff: number;
  /** How quickly the cutoff grows with speed, in Hz per (unit/second). Landmarks
   *  are normalized to 0..1, so useful values are much larger than the
   *  pixel-based values in the paper. */
  beta: number;
  /** Cutoff in Hz for the speed estimate. */
  dCutoff: number;
}

// beta 8 chosen by eye on the development webcam: about 30% less lag than
// beta 4 for a small increase in residual jitter. Revisit with more cameras.
export const DEFAULT_ONE_EURO: OneEuroConfig = { minCutoff: 1.0, beta: 8, dCutoff: 1.0 };

function smoothingFactor(cutoffHz: number, dtSeconds: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSeconds);
}

function lowPass(value: number, previous: number, alpha: number): number {
  return alpha * value + (1 - alpha) * previous;
}

function validate(config: OneEuroConfig): void {
  if (!(config.minCutoff > 0)) throw new RangeError("minCutoff must be greater than 0");
  if (!(config.beta >= 0)) throw new RangeError("beta must be 0 or more");
  if (!(config.dCutoff > 0)) throw new RangeError("dCutoff must be greater than 0");
}

export class OneEuroFilter {
  private previous: number | null = null; // previous filtered value
  private previousSpeed = 0; // previous filtered speed, units per second
  private previousTime = 0;

  constructor(private readonly config: OneEuroConfig = DEFAULT_ONE_EURO) {
    validate(config);
  }

  filter(value: number, timestampMs: number): number {
    if (!Number.isFinite(value)) return this.previous ?? value; // never poison the state
    if (this.previous === null) {
      this.previous = value;
      this.previousTime = timestampMs;
      return value;
    }

    const dt = (timestampMs - this.previousTime) / 1000;
    if (!(dt > 0)) return this.previous; // duplicate or out-of-order timestamp

    const speed = (value - this.previous) / dt;
    const filteredSpeed = lowPass(
      speed,
      this.previousSpeed,
      smoothingFactor(this.config.dCutoff, dt),
    );
    const cutoff = this.config.minCutoff + this.config.beta * Math.abs(filteredSpeed);
    const filtered = lowPass(value, this.previous, smoothingFactor(cutoff, dt));

    this.previous = filtered;
    this.previousSpeed = filteredSpeed;
    this.previousTime = timestampMs;
    return filtered;
  }

  reset(): void {
    this.previous = null;
    this.previousSpeed = 0;
    this.previousTime = 0;
  }
}