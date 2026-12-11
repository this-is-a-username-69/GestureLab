import type { Handedness, TrackedHand } from "./types";

export const LANDMARK_COUNT = 21;

// Structural subset of MediaPipe's result, so this file does not import
// MediaPipe and can be tested with plain objects.
export interface RawLandmark {
  x: number;
  y: number;
  z: number;
}
export interface RawCategory {
  categoryName: string;
  score: number;
}
export interface RawHandResult {
  landmarks: ReadonlyArray<ReadonlyArray<RawLandmark>>;
  handedness?: ReadonlyArray<ReadonlyArray<RawCategory>>;
  handednesses?: ReadonlyArray<ReadonlyArray<RawCategory>>; // older name
}

export interface ConvertOptions {
  /** MediaPipe assumes a mirrored (selfie) image. Raw webcam frames are not
   *  mirrored, so Left and Right come back swapped and must be swapped back. */
  swapHandedness: boolean;
}

function parseHandedness(name: string | undefined, swap: boolean): Handedness {
  if (name !== "Left" && name !== "Right") return "Unknown";
  if (!swap) return name;
  return name === "Left" ? "Right" : "Left";
}

export function convertHands(result: RawHandResult, options: ConvertOptions): TrackedHand[] {
  const categories = result.handedness ?? result.handednesses ?? [];
  const hands: TrackedHand[] = [];
  result.landmarks.forEach((points, index) => {
    if (points.length !== LANDMARK_COUNT) return; // malformed hand: skip
    const category = categories[index]?.[0];
    hands.push({
      handedness: parseHandedness(category?.categoryName, options.swapHandedness),
      score: category?.score ?? 0,
      // Copy into plain objects so we never hold the library's buffers.
      landmarks: points.map((p) => ({ x: p.x, y: p.y, z: p.z })),
    });
  });
  return hands;
}