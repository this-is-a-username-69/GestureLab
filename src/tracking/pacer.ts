export type QualityTier = "high" | "balanced" | "low";

export interface PacingConfig {
  /** Target detections per second. */
  hz: number;
  /** Minimum gap between the end of one detection and the start of the next,
   *  so the main thread can render in between. */
  minIdleMs: number;
}

export const PACING_TIERS: Record<QualityTier, PacingConfig> = {
  high: { hz: 30, minIdleMs: 0 },
  balanced: { hz: 20, minIdleMs: 8 },
  low: { hz: 10, minIdleMs: 16 },
};

// Frames arrive about every 16.7 ms (60 Hz); allow starting up to half a
// frame early so a 20 Hz target does not degrade to 15 Hz.
const FRAME_TOLERANCE_MS = 8;

export class DetectionPacer {
  private lastStart = -Infinity;
  private lastEnd = -Infinity;

  constructor(private config: PacingConfig) {
    this.validate(config);
  }

  setConfig(config: PacingConfig): void {
    this.validate(config);
    this.config = config;
  }

  shouldDetect(now: number): boolean {
    const interval = 1000 / this.config.hz;
    return (
      now - this.lastStart >= interval - FRAME_TOLERANCE_MS &&
      now - this.lastEnd >= this.config.minIdleMs
    );
  }

  markDetected(startMs: number, durationMs: number): void {
    this.lastStart = startMs;
    this.lastEnd = startMs + durationMs;
  }

  private validate(config: PacingConfig): void {
    if (!(config.hz > 0)) throw new RangeError("hz must be greater than 0");
    if (!(config.minIdleMs >= 0)) throw new RangeError("minIdleMs must be 0 or more");
  }
}