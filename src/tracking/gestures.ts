import { handKeys } from "./hand-keys";
import { measureHand, type HandMeasure, type Point } from "./measure";
import type { Handedness, TrackedHand } from "./types";

export type Pose = "none" | "pointing" | "pinch" | "open-palm" | "fist";

export type CursorAnchor = "index-tip" | "pinch-midpoint";

export interface GestureConfig {
  /** Image width / height; needed to measure distances correctly. */
  aspectRatio: number;
  /** Pinch starts when thumb-index distance / hand size drops below this... */
  pinchStart: number;
  /** ...and ends only when it rises above this (hysteresis, must be larger). */
  pinchRelease: number;
  /** "index-tip": cursor stays on the index tip. "pinch-midpoint": cursor moves
   *  to the middle between the fingertips while pinching. */
  cursorAnchor: CursorAnchor;

  extendedRatio: number;
  /** A finger counts as curled below this ratio (used for pointing). */
  curledRatio: number;
  /** All four fingers below this ratio make a fist. Stricter than curledRatio so
   *  a pinch with a bent index finger is not mistaken for a fist. */
  fistRatio: number;
  /** A new pose must persist this long before it becomes active (debounce). */
  holdMs: number;
  /** A missing hand keeps its state this long before the pose is dropped. */
  graceMs: number;
}

// First estimates from hand geometry. Verified on synthetic hands only; they
// still need tuning on real hands and other cameras.
export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  aspectRatio: 4 / 3,
  pinchStart: 0.15,
  pinchRelease: 0.3,
  cursorAnchor: "index-tip",
  extendedRatio: 1.15,
  curledRatio: 1.0,
  fistRatio: 0.85,
  holdMs: 80,
  graceMs: 200,
};

function validate(c: GestureConfig): void {
  if (!(c.aspectRatio > 0)) throw new RangeError("aspectRatio must be greater than 0");
  if (!(c.pinchStart > 0 && c.pinchStart < c.pinchRelease)) {
    throw new RangeError("pinchStart must be positive and smaller than pinchRelease");
  }
  if (!(c.fistRatio <= c.curledRatio && c.curledRatio < c.extendedRatio)) {
    throw new RangeError("ratios must satisfy fistRatio <= curledRatio < extendedRatio");
  }
  if (!(c.holdMs >= 0 && c.graceMs >= 0)) throw new RangeError("holdMs and graceMs must be 0 or more");
}

/** Pinch with hysteresis: harder to start than to keep, so it cannot flicker. */
export function nextPinchActive(active: boolean, ratio: number, c: GestureConfig): boolean {
  return active ? ratio < c.pinchRelease : ratio < c.pinchStart;
}

/** Instantaneous pose of one hand. Priority: fist, pinch, open palm, pointing. */
export function classifyPose(m: HandMeasure, pinchActive: boolean, c: GestureConfig): Pose {
  const fingers = [m.index, m.middle, m.ring, m.pinky];
  if (fingers.every((r) => r < c.fistRatio)) return "fist";
  if (pinchActive) return "pinch";
  if (fingers.every((r) => r > c.extendedRatio)) return "open-palm";
  if (m.index > c.extendedRatio && m.middle < c.curledRatio && m.ring < c.curledRatio && m.pinky < c.curledRatio) {
    return "pointing";
  }
  return "none";
}

export interface HandGesture {
  key: string;
  handedness: Handedness;
  /** Debounced pose. */
  pose: Pose;
  pinchActive: boolean;
  pinchRatio: number | null;
  /** Normalized image coordinates of the cursor anchor. Null for a degenerate hand. */
  cursor: Point | null;
}

export interface PoseChange {
  type: "pose-change";
  key: string;
  handedness: Handedness;
  from: Pose;
  to: Pose;
  /** "stable": the new pose held for holdMs. "lost": the hand disappeared. */
  reason: "stable" | "lost";
  cursor: Point | null;
  timestamp: number;
}

export type GestureEvent = PoseChange;

export interface GestureFrame {
  timestamp: number;
  /** Hands visible in this frame. A hand inside its grace period is absent here
   *  and keeps its pose until it returns or the grace period ends. */
  hands: HandGesture[];
  events: GestureEvent[];
}

interface Track {
  handedness: Handedness;
  pinchActive: boolean;
  pose: Pose;
  candidate: Pose;
  candidateSince: number;
  lastSeen: number;
  lastCursor: Point | null;
}

export class GestureRecognizer {
  private readonly config: GestureConfig;
  private readonly tracks = new Map<string, Track>();
  private lastTime = -Infinity;

  constructor(config: Partial<GestureConfig> = {}) {
    this.config = { ...DEFAULT_GESTURE_CONFIG, ...config };
    validate(this.config);
  }

  update(hands: readonly TrackedHand[], timestampMs: number): GestureFrame {
    const c = this.config;
    const t = Math.max(timestampMs, this.lastTime); // never go back in time
    this.lastTime = t;

    const keys = handKeys(hands);
    const seen = new Set<string>();
    const states: HandGesture[] = [];
    const events: GestureEvent[] = [];

    hands.forEach((hand, i) => {
      const key = keys[i] ?? `slot${i}`;
      seen.add(key);
      let track = this.tracks.get(key);
      if (!track) {
        track = {
          handedness: hand.handedness,
          pinchActive: false,
          pose: "none",
          candidate: "none",
          candidateSince: t,
          lastSeen: t,
          lastCursor: null,
        };
        this.tracks.set(key, track);
      }
      track.lastSeen = t;
      track.handedness = hand.handedness;

      const m = measureHand(hand, c.aspectRatio);
      let raw: Pose = "none";
      let cursor: Point | null = null;
      if (m) {
        track.pinchActive = nextPinchActive(track.pinchActive, m.pinchRatio, c);
        raw = classifyPose(m, track.pinchActive, c);
        cursor = c.cursorAnchor === "pinch-midpoint" && track.pinchActive ? m.pinchMidpoint : m.indexTip;
      } else {
        track.pinchActive = false;
      }
      track.lastCursor = cursor;

      // Debounce: a different pose must be seen continuously for holdMs.
      if (raw !== track.candidate) {
        track.candidate = raw;
        track.candidateSince = t;
      }
      if (track.candidate !== track.pose && t - track.candidateSince >= c.holdMs) {
        events.push({
          type: "pose-change",
          key,
          handedness: track.handedness,
          from: track.pose,
          to: track.candidate,
          reason: "stable",
          cursor,
          timestamp: t,
        });
        track.pose = track.candidate;
      }

      states.push({
        key,
        handedness: track.handedness,
        pose: track.pose,
        pinchActive: track.pinchActive,
        pinchRatio: m ? m.pinchRatio : null,
        cursor,
      });
    });

    for (const [key, track] of this.tracks) {
      if (seen.has(key) || t - track.lastSeen <= c.graceMs) continue;
      if (track.pose !== "none") {
        events.push({
          type: "pose-change",
          key,
          handedness: track.handedness,
          from: track.pose,
          to: "none",
          reason: "lost",
          cursor: track.lastCursor,
          timestamp: t,
        });
      }
      this.tracks.delete(key);
    }

    return { timestamp: t, hands: states, events };
  }
  /** Drops every hand at once (tracking stopped). Emits a "lost" event for each
   *  hand that has an active pose, so grabs are released. */
  releaseAll(timestampMs: number): GestureFrame {
    const t = Math.max(timestampMs, this.lastTime);
    this.lastTime = t;
    const events: GestureEvent[] = [];
    for (const [key, track] of this.tracks) {
      if (track.pose === "none") continue;
      events.push({
        type: "pose-change",
        key,
        handedness: track.handedness,
        from: track.pose,
        to: "none",
        reason: "lost",
        cursor: track.lastCursor,
        timestamp: t,
      });
    }
    this.tracks.clear();
    return { timestamp: t, hands: [], events };
  }
  
  reset(): void {
    this.tracks.clear();
    this.lastTime = -Infinity;
  }
}