import { describe, it, expect, vi } from "vitest";
import { CameraManager } from "./camera";
import type { GestureFrame } from "./gestures";
import type { HandTracker } from "./tracker";
import { TrackingService, type TrackingState, type TrackingStatus } from "./service";
import { makeHand, type HandSpec } from "./test-hands";
import type { TrackedHand } from "./types";
import type { QualityTier } from "./pacer";

const POINTING: HandSpec = { index: "extended", middle: "curled", ring: "curled", pinky: "curled", pinchRatio: 1 };
const PINCH: HandSpec = { index: "bent", middle: "curled", ring: "curled", pinky: "curled", pinchRatio: 0.05 };

function namedError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

interface HarnessOptions {
  getUserMedia?: () => Promise<MediaStream>;
  createTracker?: () => Promise<HandTracker>;
  tier?: QualityTier;
}

function harness(options: HarnessOptions = {}) {
  // Fake camera track and stream.
  const ended = new Set<() => void>();
  const track = {
    label: "Fake Camera",
    stop: vi.fn(),
    getSettings: () => ({ width: 640, height: 480 }),
    addEventListener: (_t: string, l: () => void) => ended.add(l),
    removeEventListener: (_t: string, l: () => void) => ended.delete(l),
  };
  const stream = { getVideoTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream;
  const video = { readyState: 4, currentTime: 0, srcObject: null, play: vi.fn().mockResolvedValue(undefined) } as unknown as HTMLVideoElement;
  const camera = new CameraManager(video, { getUserMedia: options.getUserMedia ?? (async () => stream) });

  // Fake tracker: returns whatever `scene.hands` currently holds.
  const scene: { hands: TrackedHand[] } = { hands: [] };
  const tracker = {
    delegate: "GPU" as const,
    fellBackToCpu: false,
    detect: vi.fn((_video: HTMLVideoElement, now: number) => ({ timestamp: now, detectMs: 30, hands: scene.hands })),
    setNumHands: vi.fn().mockResolvedValue(undefined),
    setSwapHandedness: vi.fn(),
    dispose: vi.fn(),
  };
  const createTracker = vi.fn(options.createTracker ?? (async () => tracker as HandTracker));

  // Manual clock and frame scheduler (60 Hz).
  let time = 0;
  let nextId = 1;
  const queue = new Map<number, () => void>();
  const advance = (ms: number): void => {
    const end = time + ms;
    while (time < end) {
      time += 1000 / 60;
      const callbacks = [...queue.values()];
      queue.clear();
      for (const cb of callbacks) cb();
    }
  };

  const frames: GestureFrame[] = [];
  const service = new TrackingService({
    camera,
    video,
    createTracker,
    onFrame: (f) => frames.push(f),
    ...(options.tier ? { tier: options.tier } : {}),
    schedule: (cb) => {
      const id = nextId++;
      queue.set(id, cb);
      return id;
    },
    cancel: (id) => {
      queue.delete(id);
    },
    now: () => time,
  });
  const states: TrackingState[] = [];
  service.subscribe((s: TrackingStatus) => {
    if (states[states.length - 1] !== s.state) states.push(s.state);
  });

  const events = () => frames.flatMap((f) => f.events);
  return { service, camera, track, tracker, createTracker, scene, frames, events, states, advance, ended, queue };
}

describe("TrackingService startup", () => {
  it("goes off -> starting -> running and reports the tracker", async () => {
    const h = harness();
    await h.service.start();
    expect(h.states).toEqual(["starting", "running"]);
    expect(h.service.getStatus()).toMatchObject({ state: "running", delegate: "GPU", fellBackToCpu: false });
    expect(h.service.getStatus().camera.status).toBe("active");
  });

  it("start() is idempotent", async () => {
    const h = harness();
    await h.service.start();
    await h.service.start();
    expect(h.createTracker).toHaveBeenCalledTimes(1);
  });

  it("reports a camera error and never creates a tracker", async () => {
    const h = harness({
      getUserMedia: async () => {
        throw namedError("NotAllowedError");
      },
    });
    await h.service.start();
    expect(h.service.getStatus()).toMatchObject({ state: "error" });
    expect(h.service.getStatus().error).toContain("denied");
    expect(h.createTracker).not.toHaveBeenCalled();
  });

  it("reports tracker creation failures and releases the camera", async () => {
    const h = harness({
      createTracker: async () => {
        throw new Error("model missing");
      },
    });
    await h.service.start();
    expect(h.service.getStatus().state).toBe("error");
    expect(h.service.getStatus().error).toContain("model missing");
    expect(h.track.stop).toHaveBeenCalled();
    expect(h.service.getStatus().camera.status).toBe("idle");
  });

  it("stop() during startup leaves nothing running", async () => {
    let resolveStream!: (s: MediaStream) => void;
    const pending = new Promise<MediaStream>((r) => {
      resolveStream = r;
    });
    const h = harness({ getUserMedia: () => pending });
    const starting = h.service.start();
    h.service.stop();
    resolveStream({ getVideoTracks: () => [h.track], getTracks: () => [h.track] } as unknown as MediaStream);
    await starting;
    expect(h.service.getStatus().state).toBe("off");
    expect(h.createTracker).not.toHaveBeenCalled();
    expect(h.track.stop).toHaveBeenCalled();
  });

  it("disposes a tracker that finishes loading after stop()", async () => {
    let finish!: (t: HandTracker) => void;
    const slow = new Promise<HandTracker>((r) => {
      finish = r;
    });
    const h = harness({ createTracker: () => slow });
    const starting = h.service.start();
    await vi.waitFor(() => expect(h.createTracker).toHaveBeenCalled());
    h.service.stop();
    finish(h.tracker as HandTracker);
    await starting;
    expect(h.tracker.dispose).toHaveBeenCalled();
    expect(h.service.getStatus().state).toBe("off");
  });
});

describe("TrackingService running", () => {
  it("runs detection at the tier rate", async () => {
    const counts: Record<string, number> = {};
    for (const tier of ["high", "balanced", "low"] as const) {
      const h = harness({ tier });
      await h.service.start();
      h.advance(2000);
      counts[tier] = h.tracker.detect.mock.calls.length / 2;
    }
    expect(counts["high"]).toBeGreaterThan(26);
    expect(counts["high"]).toBeLessThan(32);
    expect(counts["balanced"]).toBeGreaterThan(16);
    expect(counts["balanced"]).toBeLessThan(22);
    expect(counts["low"]).toBeGreaterThan(8);
    expect(counts["low"]).toBeLessThan(11);
  });

  it("setTier changes the rate while running", async () => {
    const h = harness({ tier: "high" });
    await h.service.start();
    h.service.setTier("low");
    h.advance(2000);
    expect(h.tracker.detect.mock.calls.length / 2).toBeLessThan(11);
  });

  it("delivers gesture events to onFrame", async () => {
    const h = harness();
    await h.service.start();
    h.scene.hands = [makeHand(POINTING)];
    h.advance(500);
    expect(h.events().map((e) => `${e.from}>${e.to}`)).toEqual(["none>pointing"]);
  });

  it("publishes detection stats", async () => {
    const h = harness();
    await h.service.start();
    h.scene.hands = [makeHand(POINTING)];
    h.advance(2500);
    const status = h.service.getStatus();
    expect(status.detectMs).toBe(30);
    expect(status.hands).toBe(1);
    expect(status.detectionFps).toBeGreaterThan(16);
    expect(status.detectionFps).toBeLessThan(22);
  });

  it("forwards setSwapHandedness to the tracker", async () => {
    const h = harness();
    await h.service.start();
    h.service.setSwapHandedness(true);
    expect(h.tracker.setSwapHandedness).toHaveBeenCalledWith(true);
  });

  it("passes the initial swap setting to the tracker factory", async () => {
    const h = harness();
    h.service.setSwapHandedness(true);
    await h.service.start();
    expect(h.createTracker).toHaveBeenCalledWith({ numHands: 1, swapHandedness: true });
  });
});

describe("TrackingService shutdown", () => {
  it("stop() releases a grab, disposes the tracker, and stops the loop", async () => {
    const h = harness();
    await h.service.start();
    h.scene.hands = [makeHand(PINCH)];
    h.advance(500);
    expect(h.events().some((e) => e.to === "pinch")).toBe(true);

    h.service.stop();
    const all = h.events();
    const last = all[all.length - 1];
    expect(last).toMatchObject({ from: "pinch", to: "none", reason: "lost" });
    expect(h.tracker.dispose).toHaveBeenCalledTimes(1);
    expect(h.service.getStatus()).toMatchObject({ state: "off", delegate: null });
    expect(h.service.getStatus().camera.status).toBe("idle");

    const calls = h.tracker.detect.mock.calls.length;
    h.advance(500);
    expect(h.tracker.detect.mock.calls.length).toBe(calls);
    expect(h.queue.size).toBe(0);
  });

  it("an unplugged camera ends tracking with an error and releases grabs", async () => {
    const h = harness();
    await h.service.start();
    h.scene.hands = [makeHand(PINCH)];
    h.advance(500);
    for (const listener of [...h.ended]) listener(); // camera unplugged
    expect(h.service.getStatus().state).toBe("error");
    expect(h.service.getStatus().error).toContain("camera");
    const all = h.events();
    expect(all[all.length - 1]).toMatchObject({ to: "none", reason: "lost" });
    expect(h.tracker.dispose).toHaveBeenCalled();
  });

  it("a detection error ends tracking with an error", async () => {
    const h = harness();
    await h.service.start();
    h.tracker.detect.mockImplementation(() => {
      throw new Error("gpu lost");
    });
    h.advance(200);
    expect(h.service.getStatus().state).toBe("error");
    expect(h.service.getStatus().error).toContain("gpu lost");
    expect(h.tracker.dispose).toHaveBeenCalled();
  });

  it("can start again after an error", async () => {
    const h = harness();
    await h.service.start();
    h.tracker.detect.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    h.advance(200);
    expect(h.service.getStatus().state).toBe("error");
    await h.service.start();
    expect(h.service.getStatus().state).toBe("running");
  });

  it("stop() when already off is harmless", () => {
    const h = harness();
    h.service.stop();
    expect(h.service.getStatus().state).toBe("off");
  });
});