import type { HandLandmark, TrackedHand } from "./types";

/** MediaPipe hand landmark indices used for gestures. */
export const LM = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_PIP: 6,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_TIP: 12,
  RING_PIP: 14,
  RING_TIP: 16,
  PINKY_PIP: 18,
  PINKY_TIP: 20,
} as const;

const LANDMARK_COUNT = 21;
const MIN_SIZE = 1e-6;

export interface Point {
  x: number;
  y: number;
}

export interface HandMeasure {
  /** Wrist to middle-finger base, in normalized units (aspect corrected). */
  handSize: number;
  /** Thumb tip to index tip distance divided by handSize. Small means pinched. */
  pinchRatio: number;
  /** Per finger: distance(tip, wrist) / distance(pip, wrist). Above 1 the finger
   *  points away from the wrist (extended); well below 1 it is folded (curled).
   *  Using distances from the wrist keeps this independent of hand rotation. */
  index: number;
  middle: number;
  ring: number;
  pinky: number;
  indexTip: Point;
  thumbTip: Point;
  pinchMidpoint: Point;
}

/** Distance in a space where both axes have the same scale. Landmarks are
 *  normalized separately by image width and height, so x is stretched by the
 *  image aspect ratio (width / height) first. */
function distance(a: HandLandmark, b: HandLandmark, aspect: number): number {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

/** Returns null for a malformed or degenerate hand. */
export function measureHand(hand: TrackedHand, aspect: number): HandMeasure | null {
  const points = hand.landmarks;
  if (points.length !== LANDMARK_COUNT) return null;
  const at = (i: number): HandLandmark => {
    const p = points[i];
    if (!p) throw new RangeError(`missing landmark ${i}`);
    return p;
  };

  const wrist = at(LM.WRIST);
  const handSize = distance(wrist, at(LM.MIDDLE_MCP), aspect);
  if (!(handSize > MIN_SIZE)) return null;

  const extension = (tip: number, pip: number): number => {
    const base = distance(at(pip), wrist, aspect);
    return base > MIN_SIZE ? distance(at(tip), wrist, aspect) / base : Number.NaN;
  };
  const index = extension(LM.INDEX_TIP, LM.INDEX_PIP);
  const middle = extension(LM.MIDDLE_TIP, LM.MIDDLE_PIP);
  const ring = extension(LM.RING_TIP, LM.RING_PIP);
  const pinky = extension(LM.PINKY_TIP, LM.PINKY_PIP);
  if ([index, middle, ring, pinky].some((r) => !Number.isFinite(r))) return null;

  const thumbTip = at(LM.THUMB_TIP);
  const indexTip = at(LM.INDEX_TIP);
  return {
    handSize,
    pinchRatio: distance(thumbTip, indexTip, aspect) / handSize,
    index,
    middle,
    ring,
    pinky,
    indexTip: { x: indexTip.x, y: indexTip.y },
    thumbTip: { x: thumbTip.x, y: thumbTip.y },
    pinchMidpoint: { x: (thumbTip.x + indexTip.x) / 2, y: (thumbTip.y + indexTip.y) / 2 },
  };
}