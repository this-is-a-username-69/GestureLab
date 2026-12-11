import { describe, it, expect } from "vitest";
import { measureHand } from "./measure";
import { HAND_SIZE, makeHand } from "./test-hands";
import type { TrackedHand } from "./types";

const ASPECT = 4 / 3;

describe("measureHand", () => {
  it("measures hand size in aspect-corrected units", () => {
    const m = measureHand(makeHand(), ASPECT);
    expect(m?.handSize).toBeCloseTo(HAND_SIZE, 10);
  });

  it("separates extended, bent and curled fingers by extension ratio", () => {
    const hand = makeHand({ index: "extended", middle: "bent", ring: "curled", pinky: "curled" });
    const m = measureHand(hand, ASPECT);
    expect(m?.index).toBeGreaterThan(1.15);
    expect(m?.middle).toBeGreaterThan(0.85);
    expect(m?.middle).toBeLessThan(1.0);
    expect(m?.ring).toBeLessThan(0.85);
    expect(m?.pinky).toBeLessThan(0.85);
  });

  it("measures pinch ratio relative to hand size", () => {
    expect(measureHand(makeHand({ pinchRatio: 0.3 }), ASPECT)?.pinchRatio).toBeCloseTo(0.3, 10);
    expect(measureHand(makeHand({ pinchRatio: 1 }), ASPECT)?.pinchRatio).toBeCloseTo(1, 10);
  });

  it("needs the correct aspect ratio for horizontal distances", () => {
    const hand = makeHand({ pinchRatio: 0.3, aspect: ASPECT });
    expect(measureHand(hand, ASPECT)?.pinchRatio).toBeCloseTo(0.3, 10);
    // Treating the image as square shrinks horizontal distances by 3/4.
    expect(measureHand(hand, 1)?.pinchRatio).toBeCloseTo(0.225, 10);
  });

  it("is independent of where the hand is in the image", () => {
    const a = measureHand(makeHand({ pinchRatio: 0.2 }), ASPECT);
    const b = measureHand(makeHand({ pinchRatio: 0.2, shiftX: 0.3 }), ASPECT);
    expect(b?.pinchRatio).toBeCloseTo(a?.pinchRatio ?? 0, 10);
    expect(b?.index).toBeCloseTo(a?.index ?? 0, 10);
  });

  it("reports the pinch midpoint between thumb and index tips", () => {
    const m = measureHand(makeHand({ pinchRatio: 0.2 }), ASPECT);
    expect(m?.pinchMidpoint.x).toBeCloseTo(((m?.thumbTip.x ?? 0) + (m?.indexTip.x ?? 0)) / 2, 12);
    expect(m?.pinchMidpoint.y).toBeCloseTo(m?.indexTip.y ?? 0, 12);
  });

  it("returns null for a degenerate hand (all landmarks identical)", () => {
    const hand: TrackedHand = {
      handedness: "Right",
      score: 1,
      landmarks: Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 })),
    };
    expect(measureHand(hand, ASPECT)).toBeNull();
  });

  it("returns null when the landmark count is wrong", () => {
    const hand = makeHand();
    expect(measureHand({ ...hand, landmarks: hand.landmarks.slice(0, 20) }, ASPECT)).toBeNull();
  });
});