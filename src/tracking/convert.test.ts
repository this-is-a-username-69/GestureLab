import { describe, it, expect } from "vitest";
import { convertHands, LANDMARK_COUNT, type RawHandResult } from "./convert";

const points = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ x: i / 100, y: 0.5, z: 0 }));

describe("convertHands", () => {
  it("converts landmarks and swaps handedness for unmirrored input", () => {
    const raw: RawHandResult = {
      landmarks: [points(LANDMARK_COUNT)],
      handedness: [[{ categoryName: "Left", score: 0.9 }]],
    };
    const [hand] = convertHands(raw, { swapHandedness: true });
    expect(hand?.handedness).toBe("Right");
    expect(hand?.score).toBe(0.9);
    expect(hand?.landmarks).toHaveLength(LANDMARK_COUNT);
  });

  it("keeps handedness when swapping is disabled", () => {
    const raw: RawHandResult = {
      landmarks: [points(LANDMARK_COUNT)],
      handedness: [[{ categoryName: "Left", score: 0.8 }]],
    };
    expect(convertHands(raw, { swapHandedness: false })[0]?.handedness).toBe("Left");
  });

  it("accepts the older 'handednesses' field", () => {
    const raw: RawHandResult = {
      landmarks: [points(LANDMARK_COUNT)],
      handednesses: [[{ categoryName: "Right", score: 0.7 }]],
    };
    expect(convertHands(raw, { swapHandedness: false })[0]?.handedness).toBe("Right");
  });

  it("returns Unknown when handedness is missing", () => {
    const raw: RawHandResult = { landmarks: [points(LANDMARK_COUNT)] };
    const [hand] = convertHands(raw, { swapHandedness: true });
    expect(hand?.handedness).toBe("Unknown");
    expect(hand?.score).toBe(0);
  });

  it("skips hands without exactly 21 landmarks", () => {
    const raw: RawHandResult = {
      landmarks: [points(5), points(LANDMARK_COUNT)],
      handedness: [
        [{ categoryName: "Left", score: 1 }],
        [{ categoryName: "Right", score: 1 }],
      ],
    };
    const hands = convertHands(raw, { swapHandedness: false });
    expect(hands).toHaveLength(1);
    expect(hands[0]?.handedness).toBe("Right");
  });

  it("copies landmarks instead of aliasing the input", () => {
    const input = points(LANDMARK_COUNT);
    const [hand] = convertHands({ landmarks: [input] }, { swapHandedness: false });
    input[0]!.x = 99;
    expect(hand?.landmarks[0]?.x).toBe(0);
  });

  it("handles no hands", () => {
    expect(convertHands({ landmarks: [] }, { swapHandedness: true })).toEqual([]);
  });
});