import type { Handedness, HandLandmark, TrackedHand } from "./types";

/** Synthetic hands with known geometry, for tests only. */
export type FingerPose = "extended" | "bent" | "curled";

export interface HandSpec {
  index?: FingerPose;
  middle?: FingerPose;
  ring?: FingerPose;
  pinky?: FingerPose;
  /** Thumb tip to index tip distance divided by hand size. Default 1 (open). */
  pinchRatio?: number;
  /** Image width / height. Default 4/3. */
  aspect?: number;
  handedness?: Handedness;
  /** Horizontal shift in physical units (one unit = image height). */
  shiftX?: number;
}

export const HAND_SIZE = 0.15; // wrist to middle finger base, physical units

// Offsets from the wrist x position, and base height, per finger.
const FINGER_BASES = {
  index: { dx: -0.06, y: 0.66 },
  middle: { dx: 0, y: 0.65 },
  ring: { dx: 0.06, y: 0.66 },
  pinky: { dx: 0.12, y: 0.68 },
} as const;

// Heights of PIP, DIP, TIP relative to the finger base (negative is up/away).
const FINGER_SHAPES: Record<FingerPose, [number, number, number]> = {
  extended: [-0.06, -0.1, -0.13],
  bent: [-0.05, -0.07, -0.04],
  curled: [-0.04, -0.01, 0.04],
};

/** Physical-space geometry (x spans the image width, y the height), converted
 *  to normalized image coordinates at the end. */
export function makeHand(spec: HandSpec = {}): TrackedHand {
  const aspect = spec.aspect ?? 4 / 3;
  const cx = aspect / 2 + (spec.shiftX ?? 0);
  const wristY = 0.8;
  const phys: Array<[number, number]> = new Array<[number, number]>(21).fill([0, 0]);
  phys[0] = [cx, wristY];
  phys[1] = [cx - 0.08, 0.76];
  phys[2] = [cx - 0.11, 0.71];
  phys[3] = [cx - 0.12, 0.66];

  const fingers = [
    ["index", 5],
    ["middle", 9],
    ["ring", 13],
    ["pinky", 17],
  ] as const;
  for (const [name, first] of fingers) {
    const base = FINGER_BASES[name];
    const [pip, dip, tip] = FINGER_SHAPES[spec[name] ?? "extended"];
    const x = cx + base.dx;
    phys[first] = [x, base.y];
    phys[first + 1] = [x, base.y + pip];
    phys[first + 2] = [x, base.y + dip];
    phys[first + 3] = [x, base.y + tip];
  }

  const indexTip = phys[8] ?? [0, 0];
  phys[4] = [indexTip[0] - (spec.pinchRatio ?? 1) * HAND_SIZE, indexTip[1]];

  const landmarks: HandLandmark[] = phys.map(([x, y]) => ({ x: x / aspect, y, z: 0 }));
  return { handedness: spec.handedness ?? "Right", score: 0.95, landmarks };
}