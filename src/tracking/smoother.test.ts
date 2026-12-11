import { describe, it, expect } from "vitest";
import { HandSmoother } from "./smoother";
import type { Handedness, TrackedHand } from "./types";

function hand(handedness: Handedness, x: number): TrackedHand {
  return {
    handedness,
    score: 0.9,
    landmarks: Array.from({ length: 21 }, () => ({ x, y: 0.5, z: 0 })),
  };
}

describe("HandSmoother", () => {
  it("passes the first frame through unchanged and keeps metadata", () => {
    const smoother = new HandSmoother();
    const [out] = smoother.smooth([hand("Right", 0.3)], 0);
    expect(out?.handedness).toBe("Right");
    expect(out?.score).toBe(0.9);
    expect(out?.landmarks).toHaveLength(21);
    expect(out?.landmarks[0]).toEqual({ x: 0.3, y: 0.5, z: 0 });
  });

  it("does not modify its input", () => {
    const smoother = new HandSmoother();
    const input = hand("Left", 0.2);
    smoother.smooth([input], 0);
    smoother.smooth([hand("Left", 0.25)], 50);
    expect(input.landmarks[0]?.x).toBe(0.2);
  });

  it("smooths small movements of the same hand over time", () => {
    const smoother = new HandSmoother();
    smoother.smooth([hand("Right", 0.5)], 0);
    const [out] = smoother.smooth([hand("Right", 0.505)], 50);
    const x = out?.landmarks[0]?.x ?? 0;
    expect(x).toBeGreaterThan(0.5);
    expect(x).toBeLessThan(0.505);
  });

  it("tracks two hands independently", () => {
    const smoother = new HandSmoother();
    smoother.smooth([hand("Left", 0.2), hand("Right", 0.8)], 0);
    const out = smoother.smooth([hand("Left", 0.21), hand("Right", 0.79)], 50);
    const left = out.find((h) => h.handedness === "Left");
    const right = out.find((h) => h.handedness === "Right");
    expect(left?.landmarks[0]?.x).toBeGreaterThan(0.2);
    expect(left?.landmarks[0]?.x).toBeLessThan(0.3);
    expect(right?.landmarks[0]?.x).toBeLessThan(0.8);
    expect(right?.landmarks[0]?.x).toBeGreaterThan(0.7);
  });

  it("forgets a hand that disappears, so it reappears without sliding", () => {
    const smoother = new HandSmoother();
    smoother.smooth([hand("Right", 0.1)], 0);
    smoother.smooth([], 50);
    const [out] = smoother.smooth([hand("Right", 0.9)], 100);
    expect(out?.landmarks[0]?.x).toBe(0.9);
  });

  it("falls back to slot order when handedness is ambiguous", () => {
    const smoother = new HandSmoother();
    smoother.smooth([hand("Left", 0.2), hand("Left", 0.8)], 0);
    const out = smoother.smooth([hand("Left", 0.21), hand("Left", 0.79)], 50);
    expect(out[0]?.landmarks[0]?.x).toBeLessThan(0.3);
    expect(out[1]?.landmarks[0]?.x).toBeGreaterThan(0.7);
  });

  it("reset() clears all state", () => {
    const smoother = new HandSmoother();
    smoother.smooth([hand("Right", 0.1)], 0);
    smoother.reset();
    const [out] = smoother.smooth([hand("Right", 0.9)], 50);
    expect(out?.landmarks[0]?.x).toBe(0.9);
  });
});
