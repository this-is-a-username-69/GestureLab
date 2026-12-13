import { describe, it, expect } from "vitest";
import {
  GestureRecognizer,
  classifyPose,
  nextPinchActive,
  DEFAULT_GESTURE_CONFIG,
  type GestureEvent,
  type GestureFrame,
  type Pose,
} from "./gestures";
import { measureHand } from "./measure";
import { makeHand, type HandSpec } from "./test-hands";

// Pinch ratios derived from the configured thresholds, so retuning the defaults
// does not break these tests.
const { pinchStart, pinchRelease } = DEFAULT_GESTURE_CONFIG;
const TOUCHING = pinchStart / 2; // clearly pinched
const BETWEEN = (pinchStart + pinchRelease) / 2; // inside the hysteresis band

const POINTING: HandSpec = { index: "extended", middle: "curled", ring: "curled", pinky: "curled" };
const FIST: HandSpec = { index: "curled", middle: "curled", ring: "curled", pinky: "curled" };
const OPEN: HandSpec = {};
const STEP = 50; // 20 Hz

/** Recognizer without debounce, to test classification frame by frame. */
const instant = () => new GestureRecognizer({ holdMs: 0 });

function poseOf(spec: HandSpec): Pose {
  return instant().update([makeHand(spec)], 0).hands[0]?.pose ?? "none";
}

describe("classification", () => {
  it("recognizes pointing, open palm, fist and pinch", () => {
    expect(poseOf({ ...POINTING, pinchRatio: 1 })).toBe("pointing");
    expect(poseOf(OPEN)).toBe("open-palm");
    expect(poseOf({ ...FIST, pinchRatio: 1 })).toBe("fist");
    expect(poseOf({ ...POINTING, index: "bent", pinchRatio: TOUCHING })).toBe("pinch");
  });

  it("recognizes a pinch made with all fingers extended", () => {
    expect(poseOf({ pinchRatio: TOUCHING })).toBe("pinch");
  });

  it("does not pinch at a wide C-shaped gap (regression from the first real-hand test)", () => {
    // A ratio of 0.25 triggered a grab while the hand was still C-shaped.
    expect(poseOf({ ...POINTING, index: "bent", pinchRatio: 0.25 })).not.toBe("pinch");
    expect(poseOf({ pinchRatio: 0.25 })).toBe("open-palm");
  });

  it("prefers pinch over pointing when the thumb touches the index tip", () => {
    expect(poseOf({ ...POINTING, pinchRatio: TOUCHING })).toBe("pinch");
  });

  it("treats a tight fist as a fist even if the thumb is near the index tip", () => {
    expect(poseOf({ ...FIST, pinchRatio: pinchStart * 0.8 })).toBe("fist");
  });

  it("returns none for unclassified shapes", () => {
    // Index and middle extended, ring and pinky curled.
    expect(poseOf({ index: "extended", middle: "extended", ring: "curled", pinky: "curled" })).toBe("none");
  });

  it("returns none for a degenerate hand", () => {
    const hand = makeHand();
    const flat = { ...hand, landmarks: hand.landmarks.map(() => ({ x: 0.5, y: 0.5, z: 0 })) };
    const frame = instant().update([flat], 0);
    expect(frame.hands[0]?.pose).toBe("none");
    expect(frame.hands[0]?.cursor).toBeNull();
  });

  it("classifyPose and nextPinchActive work on measurements directly", () => {
    const m = measureHand(makeHand({ ...POINTING, pinchRatio: 1 }), 4 / 3);
    expect(m && classifyPose(m, false, DEFAULT_GESTURE_CONFIG)).toBe("pointing");
    expect(nextPinchActive(false, BETWEEN, DEFAULT_GESTURE_CONFIG)).toBe(false);
    expect(nextPinchActive(true, BETWEEN, DEFAULT_GESTURE_CONFIG)).toBe(true);
  });
});

describe("pinch hysteresis", () => {
  it("starts below pinchStart and releases only above pinchRelease", () => {
    const recognizer = instant();
    const ratios = [1, BETWEEN, TOUCHING, BETWEEN, pinchRelease * 0.97, pinchRelease * 1.1];
    const poses = ratios.map(
      (pinchRatio, i) => recognizer.update([makeHand({ ...POINTING, pinchRatio })], i * STEP).hands[0]?.pose,
    );
    expect(poses).toEqual(["pointing", "pointing", "pinch", "pinch", "pinch", "pointing"]);
  });

  it("does not flicker when the ratio jitters between the thresholds", () => {
    const recognizer = instant();
    recognizer.update([makeHand({ ...POINTING, pinchRatio: TOUCHING })], 0);
    const poses: Array<Pose | undefined> = [];
    [BETWEEN, pinchRelease * 0.95, pinchStart * 1.2, pinchRelease * 0.9, BETWEEN].forEach((pinchRatio, i) => {
      poses.push(recognizer.update([makeHand({ ...POINTING, pinchRatio })], (i + 1) * STEP).hands[0]?.pose);
    });
    expect(new Set(poses)).toEqual(new Set(["pinch"]));
  });
});

function collect(recognizer: GestureRecognizer, frames: Array<[number, HandSpec[]]>): GestureFrame[] {
  return frames.map(([t, specs]) => recognizer.update(specs.map((s) => makeHand(s)), t));
}

const allEvents = (frames: GestureFrame[]): GestureEvent[] => frames.flatMap((f) => f.events);

describe("debounce", () => {
  it("activates a pose only after it has been stable for holdMs", () => {
    const frames = collect(new GestureRecognizer(), [
      [0, [{ ...POINTING, pinchRatio: 1 }]],
      [50, [{ ...POINTING, pinchRatio: 1 }]],
      [100, [{ ...POINTING, pinchRatio: 1 }]],
    ]);
    expect(frames.map((f) => f.hands[0]?.pose)).toEqual(["none", "none", "pointing"]);
    const events = allEvents(frames);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ from: "none", to: "pointing", reason: "stable", timestamp: 100 });
  });

  it("ignores a one-frame glitch", () => {
    const pointing = { ...POINTING, pinchRatio: 1 };
    const frames = collect(new GestureRecognizer(), [
      [0, [pointing]],
      [50, [pointing]],
      [100, [pointing]],
      [150, [{ ...FIST, pinchRatio: 1 }]], // glitch
      [200, [pointing]],
      [250, [pointing]],
    ]);
    expect(allEvents(frames)).toHaveLength(1); // only none -> pointing
    expect(frames[5]?.hands[0]?.pose).toBe("pointing");
  });

  it("switches poses once the new pose has held long enough", () => {
    const frames = collect(new GestureRecognizer(), [
      [0, [OPEN]],
      [50, [OPEN]],
      [100, [OPEN]],
      [150, [{ ...FIST, pinchRatio: 1 }]],
      [200, [{ ...FIST, pinchRatio: 1 }]],
      [250, [{ ...FIST, pinchRatio: 1 }]],
    ]);
    const events = allEvents(frames);
    expect(events.map((e) => `${e.from}>${e.to}@${e.timestamp}`)).toEqual([
      "none>open-palm@100",
      "open-palm>fist@250",
    ]);
  });
});

describe("hand loss", () => {
  const pinch = { ...POINTING, index: "bent" as const, pinchRatio: TOUCHING };
  const stable = (r: GestureRecognizer): GestureFrame[] =>
    collect(r, [
      [0, [pinch]],
      [50, [pinch]],
      [100, [pinch]],
      [150, [pinch]],
      [200, [pinch]],
      [250, [pinch]],
    ]);

  it("keeps the pose through a short dropout", () => {
    const recognizer = new GestureRecognizer();
    stable(recognizer);
    const dropout = collect(recognizer, [
      [300, []],
      [400, []], // 150 ms since last seen, inside the 200 ms grace period
      [450, [pinch]],
    ]);
    expect(allEvents(dropout)).toEqual([]);
    expect(dropout[2]?.hands[0]?.pose).toBe("pinch");
  });

  it("drops the pose with reason 'lost' after the grace period", () => {
    const recognizer = new GestureRecognizer();
    const before = stable(recognizer);
    const lastCursor = before[5]?.hands[0]?.cursor;
    const after = collect(recognizer, [
      [300, []],
      [400, []],
      [500, []], // 250 ms since last seen
    ]);
    const events = allEvents(after);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ from: "pinch", to: "none", reason: "lost", timestamp: 500 });
    expect(events[0]?.cursor).toEqual(lastCursor);
  });

  it("does not emit anything for a lost hand that never had a pose", () => {
    const recognizer = new GestureRecognizer();
    collect(recognizer, [[0, [OPEN]]]);
    expect(allEvents(collect(recognizer, [[500, []]]))).toEqual([]);
  });

  it("starts fresh when the hand returns after being dropped", () => {
    const recognizer = new GestureRecognizer();
    stable(recognizer);
    collect(recognizer, [[500, []]]);
    const back = recognizer.update([makeHand(OPEN)], 550);
    expect(back.hands[0]?.pose).toBe("none");
  });
});

describe("two hands", () => {
  it("tracks each hand's pose independently", () => {
    const left = { ...POINTING, index: "bent" as const, pinchRatio: TOUCHING, handedness: "Left" as const };
    const right = { ...OPEN, handedness: "Right" as const };
    const frames = collect(new GestureRecognizer(), [
      [0, [left, right]],
      [50, [left, right]],
      [100, [left, right]],
    ]);
    const byKey = Object.fromEntries((frames[2]?.hands ?? []).map((h) => [h.key, h.pose]));
    expect(byKey).toEqual({ Left: "pinch", Right: "open-palm" });
    expect(allEvents(frames).map((e) => `${e.key}:${e.to}`).sort()).toEqual([
      "Left:pinch",
      "Right:open-palm",
    ]);
  });
});

describe("cursor anchor", () => {
  const pinching = makeHand({ ...POINTING, index: "bent", pinchRatio: TOUCHING });
  const thumb = pinching.landmarks[4];
  const tip = pinching.landmarks[8];

  it("uses the index tip when not pinching", () => {
    const hand = makeHand({ ...POINTING, pinchRatio: 1 });
    const frame = instant().update([hand], 0);
    expect(frame.hands[0]?.cursor).toEqual({ x: hand.landmarks[8]?.x, y: hand.landmarks[8]?.y });
  });

  it("stays on the index tip while pinching by default", () => {
    const frame = instant().update([pinching], 0);
    expect(frame.hands[0]?.pose).toBe("pinch");
    expect(frame.hands[0]?.cursor).toEqual({ x: tip?.x, y: tip?.y });
  });

  it("does not jump when a pinch begins", () => {
    const recognizer = instant();
    const before = recognizer.update([makeHand({ ...POINTING, index: "bent", pinchRatio: BETWEEN })], 0);
    const after = recognizer.update([pinching], 50);
    expect(before.hands[0]?.pose).not.toBe("pinch");
    expect(after.hands[0]?.pose).toBe("pinch");
    expect(after.hands[0]?.cursor).toEqual(before.hands[0]?.cursor);
  });

  it("can anchor to the thumb-index midpoint while pinching", () => {
    const recognizer = new GestureRecognizer({ holdMs: 0, cursorAnchor: "pinch-midpoint" });
    const frame = recognizer.update([pinching], 0);
    expect(frame.hands[0]?.cursor?.x).toBeCloseTo(((thumb?.x ?? 0) + (tip?.x ?? 0)) / 2, 12);
    expect(frame.hands[0]?.cursor?.y).toBeCloseTo(tip?.y ?? 0, 12);
  });
});

describe("releaseAll", () => {
  it("emits a lost event for each hand with an active pose and forgets them", () => {
    const recognizer = new GestureRecognizer();
    const pinch = { ...POINTING, index: "bent" as const, pinchRatio: TOUCHING };
    collect(recognizer, [
      [0, [pinch]],
      [50, [pinch]],
      [100, [pinch]],
    ]);
    const frame = recognizer.releaseAll(120);
    expect(frame.hands).toEqual([]);
    expect(frame.events).toHaveLength(1);
    expect(frame.events[0]).toMatchObject({ from: "pinch", to: "none", reason: "lost", timestamp: 120 });
    expect(recognizer.releaseAll(130).events).toEqual([]);
  });

  it("emits nothing for hands without a pose", () => {
    const recognizer = new GestureRecognizer();
    recognizer.update([makeHand(OPEN)], 0);
    expect(recognizer.releaseAll(10).events).toEqual([]);
  });
});

describe("misc", () => {
  it("never reports a timestamp earlier than a previous one", () => {
    const recognizer = new GestureRecognizer();
    recognizer.update([makeHand(OPEN)], 100);
    expect(recognizer.update([makeHand(OPEN)], 50).timestamp).toBe(100);
  });

  it("reset() forgets all hands", () => {
    const recognizer = instant();
    recognizer.update([makeHand(OPEN)], 0);
    recognizer.reset();
    const frame = recognizer.update([makeHand(OPEN)], 0);
    expect(frame.events).toHaveLength(1); // none -> open-palm again
  });

  it("rejects invalid configs", () => {
    expect(() => new GestureRecognizer({ pinchStart: 0.5, pinchRelease: 0.4 })).toThrow(RangeError);
    expect(() => new GestureRecognizer({ fistRatio: 1.05, curledRatio: 1.0 })).toThrow(RangeError);
    expect(() => new GestureRecognizer({ curledRatio: 1.2, extendedRatio: 1.15 })).toThrow(RangeError);
    expect(() => new GestureRecognizer({ holdMs: -1 })).toThrow(RangeError);
    expect(() => new GestureRecognizer({ aspectRatio: 0 })).toThrow(RangeError);
  });
});