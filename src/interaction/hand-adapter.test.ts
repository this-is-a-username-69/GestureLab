import { describe, it, expect } from "vitest";
import { HandInteractionAdapter } from "./hand-adapter";
import { InteractionManager, type InteractionEvent } from "./manager";
import { CoordinateMapper } from "./mapper";
import { DEFAULT_GESTURE_CONFIG, GestureRecognizer, type GestureFrame, type HandGesture, type Pose, type PoseChange } from "../tracking/gestures";
import { makeHand, type HandSpec } from "../tracking/test-hands";

// Full-image region, no mirroring, so view coordinates equal camera coordinates.
const mapper = () => new CoordinateMapper({ mirror: false, region: { left: 0, top: 0, right: 1, bottom: 1 } });

function setup() {
  const manager = new InteractionManager(() => 0);
  const adapter = new HandInteractionAdapter(manager, mapper());
  const events: InteractionEvent[] = [];
  manager.subscribe((e) => events.push(e));
  return { manager, adapter, events };
}

const cursor = (x: number, y: number) => ({ x, y });

function change(
  to: Pose,
  from: Pose,
  at = cursor(0.5, 0.5),
  reason: "stable" | "lost" = "stable",
  key = "Right",
): PoseChange {
  return { type: "pose-change", key, handedness: "Right", from, to, reason, cursor: at, timestamp: 0 };
}

function state(pose: Pose, at = cursor(0.5, 0.5), key = "Right"): HandGesture {
  return { key, handedness: "Right", pose, pinchActive: pose === "pinch", pinchRatio: 0.5, cursor: at };
}

const frame = (hands: HandGesture[], events: PoseChange[] = []): GestureFrame => ({ timestamp: 0, hands, events });
const types = (events: InteractionEvent[]): string[] => events.map((e) => e.type);

describe("HandInteractionAdapter with crafted frames", () => {
  it("enters when pointing starts and then follows the cursor", () => {
    const { adapter, events } = setup();
    adapter.handle(frame([state("pointing", cursor(0.2, 0.3))], [change("pointing", "none", cursor(0.2, 0.3))]));
    adapter.handle(frame([state("pointing", cursor(0.4, 0.3))]));
    expect(types(events)).toEqual(["enter", "move"]);
    expect(events[1]?.pointer).toMatchObject({ x: 0.4, y: 0.3, id: "hand:Right", kind: "hand" });
  });

  it("grabs on pinch at the pinch position and releases on opening", () => {
    const { adapter, events } = setup();
    adapter.handle(frame([state("pointing", cursor(0.2, 0.2))], [change("pointing", "none", cursor(0.2, 0.2))]));
    adapter.handle(frame([state("pinch", cursor(0.25, 0.2))], [change("pinch", "pointing", cursor(0.25, 0.2))]));
    adapter.handle(frame([state("pinch", cursor(0.6, 0.5))])); // drag
    adapter.handle(frame([state("pointing", cursor(0.6, 0.5))], [change("pointing", "pinch", cursor(0.6, 0.5))]));
    expect(types(events)).toEqual(["enter", "move", "down", "move", "up"]);
    expect(events[2]?.pointer).toMatchObject({ x: 0.25, y: 0.2, down: true });
    expect(events[4]).toMatchObject({ type: "up", reason: "released" });
  });

  it("cancels a grab on fist and leaves", () => {
    const { adapter, events } = setup();
    adapter.handle(frame([state("pinch")], [change("pinch", "none")]));
    adapter.handle(frame([state("fist")], [change("fist", "pinch")]));
    expect(types(events)).toEqual(["enter", "down", "cancel", "leave"]);
    expect(events[3]).toMatchObject({ type: "leave", reason: "idle" });
  });

  it("releases and pauses on open palm", () => {
    const { adapter, events } = setup();
    adapter.handle(frame([state("pinch")], [change("pinch", "none")]));
    adapter.handle(frame([state("open-palm")], [change("open-palm", "pinch")]));
    expect(types(events)).toEqual(["enter", "down", "up", "leave"]);
    expect(events[2]).toMatchObject({ type: "up", reason: "released" });
    expect(events[3]).toMatchObject({ type: "leave", reason: "paused" });
  });

  it("does not move the pointer while paused or in a fist", () => {
    const { adapter, events } = setup();
    adapter.handle(frame([state("pointing")], [change("pointing", "none")]));
    adapter.handle(frame([state("open-palm", cursor(0.1, 0.1))], [change("open-palm", "pointing")]));
    adapter.handle(frame([state("open-palm", cursor(0.9, 0.9))]));
    expect(types(events)).toEqual(["enter", "leave"]);
  });

  it("releases with reason 'lost' when the hand disappears during a grab", () => {
    const { adapter, events } = setup();
    adapter.handle(frame([state("pinch")], [change("pinch", "none")]));
    adapter.handle(frame([], [change("none", "pinch", cursor(0.5, 0.5), "lost")]));
    expect(types(events)).toEqual(["enter", "down", "up", "leave"]);
    expect(events[2]).toMatchObject({ type: "up", reason: "lost" });
    expect(events[3]).toMatchObject({ type: "leave", reason: "lost" });
  });

  it("holds the grab at its last position while the hand is briefly missing", () => {
    const { adapter, manager, events } = setup();
    adapter.handle(frame([state("pinch", cursor(0.3, 0.4))], [change("pinch", "none", cursor(0.3, 0.4))]));
    adapter.handle(frame([])); // grace period: no event, no hand entry
    adapter.handle(frame([]));
    expect(types(events)).toEqual(["enter", "down"]);
    expect(manager.getPointer("hand:Right")).toMatchObject({ x: 0.3, y: 0.4, down: true });
  });

  it("uses the coordinate mapper (mirror and region)", () => {
    const manager = new InteractionManager(() => 0);
    const mirrored = new CoordinateMapper({ mirror: true, region: { left: 0, top: 0, right: 1, bottom: 1 } });
    const adapter = new HandInteractionAdapter(manager, mirrored);
    adapter.handle(frame([state("pointing", cursor(0.1, 0.2))], [change("pointing", "none", cursor(0.1, 0.2))]));
    expect(manager.getPointer("hand:Right")).toMatchObject({ x: 0.9, y: 0.2 });
  });

  it("drives two hands as separate pointers", () => {
    const { adapter, manager } = setup();
    adapter.handle(
      frame(
        [state("pinch", cursor(0.2, 0.2), "Left"), state("pointing", cursor(0.8, 0.8), "Right")],
        [change("pinch", "none", cursor(0.2, 0.2), "stable", "Left"), change("pointing", "none", cursor(0.8, 0.8))],
      ),
    );
    expect(manager.getPointer("hand:Left")?.down).toBe(true);
    expect(manager.getPointer("hand:Right")?.down).toBe(false);
  });
});

describe("full chain: synthetic hands -> recognizer -> adapter -> manager", () => {
  const POINTING: HandSpec = { index: "extended", middle: "curled", ring: "curled", pinky: "curled", pinchRatio: 1 };
  const PINCH: HandSpec = { index: "bent", middle: "curled", ring: "curled", pinky: "curled", pinchRatio: DEFAULT_GESTURE_CONFIG.pinchStart / 2 };
  const FIST: HandSpec = { index: "curled", middle: "curled", ring: "curled", pinky: "curled", pinchRatio: 1 };
  const OPEN: HandSpec = {};

  function run(sequence: HandSpec[]) {
    const recognizer = new GestureRecognizer();
    const manager = new InteractionManager(() => 0);
    const adapter = new HandInteractionAdapter(manager, mapper());
    const events: InteractionEvent[] = [];
    manager.subscribe((e) => events.push(e));
    // Hold each pose for 4 frames at 20 Hz (200 ms), long enough to debounce.
    let t = 0;
    for (const spec of sequence) {
      for (let i = 0; i < 4; i++) {
        adapter.handle(recognizer.update([makeHand(spec)], t));
        t += 50;
      }
    }
    return events;
  }

  it("point, grab, drag-free release", () => {
    const events = run([POINTING, PINCH, POINTING]);
    expect(types(events).filter((t) => t !== "move")).toEqual(["enter", "down", "up"]);
  });

  it("point, grab, then fist cancels", () => {
    const events = run([POINTING, PINCH, FIST]);
    expect(types(events).filter((t) => t !== "move")).toEqual(["enter", "down", "cancel", "leave"]);
  });

  it("grab then open palm releases and pauses", () => {
    const events = run([POINTING, PINCH, OPEN]);
    expect(types(events).filter((t) => t !== "move")).toEqual(["enter", "down", "up", "leave"]);
    expect(events[events.length - 1]).toMatchObject({ type: "leave", reason: "paused" });
  });

  it("a pinch never produces a grab before the debounce time", () => {
    const recognizer = new GestureRecognizer();
    const manager = new InteractionManager(() => 0);
    const adapter = new HandInteractionAdapter(manager, mapper());
    const events: InteractionEvent[] = [];
    manager.subscribe((e) => events.push(e));
    adapter.handle(recognizer.update([makeHand(POINTING)], 0));
    adapter.handle(recognizer.update([makeHand(POINTING)], 50));
    adapter.handle(recognizer.update([makeHand(POINTING)], 100));
    adapter.handle(recognizer.update([makeHand(PINCH)], 150)); // one frame only
    adapter.handle(recognizer.update([makeHand(POINTING)], 200));
    expect(types(events)).not.toContain("down");
  });
});
