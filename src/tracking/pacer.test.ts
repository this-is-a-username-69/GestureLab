import { describe, it, expect } from "vitest";
import { DetectionPacer, PACING_TIERS, type PacingConfig } from "./pacer";

/** Detections per second on a 60 Hz display when each detection blocks the
 *  main thread for detectMs. Frames that arrive while busy are skipped. */
function simulate(config: PacingConfig, detectMs: number, seconds = 10): number {
  const pacer = new DetectionPacer(config);
  const frameMs = 1000 / 60;
  let busyUntil = 0;
  let detections = 0;
  for (let t = 0; t < seconds * 1000; t += frameMs) {
    if (t < busyUntil) continue;
    if (pacer.shouldDetect(t)) {
      pacer.markDetected(t, detectMs);
      busyUntil = t + detectMs;
      detections++;
    }
  }
  return detections / seconds;
}

describe("DetectionPacer", () => {
  it("detects immediately the first time", () => {
    expect(new DetectionPacer(PACING_TIERS.balanced).shouldDetect(0)).toBe(true);
  });

  it("does not detect again right after a detection", () => {
    const pacer = new DetectionPacer(PACING_TIERS.balanced);
    pacer.markDetected(100, 31);
    expect(pacer.shouldDetect(100)).toBe(false);
    expect(pacer.shouldDetect(120)).toBe(false);
  });

  it("matches the tier rates with the measured 31 ms one-hand detection", () => {
    const high = simulate(PACING_TIERS.high, 31);
    const balanced = simulate(PACING_TIERS.balanced, 31);
    const low = simulate(PACING_TIERS.low, 31);
    expect(high).toBeGreaterThan(28);
    expect(high).toBeLessThan(32);
    expect(balanced).toBeGreaterThan(18);
    expect(balanced).toBeLessThan(22);
    expect(low).toBeGreaterThan(9);
    expect(low).toBeLessThan(11);
  });

  it("is limited by detection time when the detector is slower than the target", () => {
    // 80 ms detections (like the worker measurements) cannot exceed ~12 Hz.
    expect(simulate(PACING_TIERS.high, 80)).toBeLessThan(13);
  });

  it("rejects invalid configs", () => {
    expect(() => new DetectionPacer({ hz: 0, minIdleMs: 0 })).toThrow(RangeError);
    expect(() => new DetectionPacer({ hz: 10, minIdleMs: -1 })).toThrow(RangeError);
  });
});