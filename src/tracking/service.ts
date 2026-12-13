import { Emitter } from "../core/emitter";
import type { CameraManager, CameraState } from "./camera";
import { GestureRecognizer, type GestureFrame } from "./gestures";
import { DetectionPacer, PACING_TIERS, type QualityTier } from "./pacer";
import { HandSmoother } from "./smoother";
import type { HandTracker, TrackerConfig, TrackerDelegate } from "./tracker";

export type TrackingState = "off" | "starting" | "running" | "error";

export interface TrackingStatus {
  state: TrackingState;
  camera: CameraState;
  delegate: TrackerDelegate | null;
  fellBackToCpu: boolean;
  detectMs: number;
  detectionFps: number;
  hands: number;
  error: string | null;
}

export interface TrackingServiceOptions {
  camera: CameraManager;
  video: HTMLVideoElement;
  createTracker: (config: TrackerConfig) => Promise<HandTracker>;
  /** Receives every gesture frame, and the final release when tracking stops. */
  onFrame: (frame: GestureFrame) => void;
  tier?: QualityTier;
  numHands?: number;
  swapHandedness?: boolean;
  schedule?: (callback: () => void) => number;
  cancel?: (handle: number) => void;
  now?: () => number;
}

const STATUS_INTERVAL_MS = 500;
const FPS_WINDOW_MS = 1000;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs the whole pipeline: camera -> tracker (paced) -> smoothing -> gestures,
 * and reports status. Safe against stop() during startup, camera unplugging and
 * detection errors; whenever tracking ends, active grabs are released.
 */
export class TrackingService {
  private readonly camera: CameraManager;
  private readonly video: HTMLVideoElement;
  private readonly createTracker: (config: TrackerConfig) => Promise<HandTracker>;
  private readonly onFrame: (frame: GestureFrame) => void;
  private readonly schedule: (callback: () => void) => number;
  private readonly cancel: (handle: number) => void;
  private readonly now: () => number;
  private readonly changes = new Emitter<TrackingStatus>();
  private readonly smoother = new HandSmoother();
  private readonly numHands: number;

  private tier: QualityTier;
  private swapHandedness: boolean;
  private pacer: DetectionPacer;
  private tracker: HandTracker | null = null;
  private recognizer: GestureRecognizer | null = null;
  private generation = 0;
  private handle: number | null = null;
  private status: TrackingStatus;

  private windowStart = 0;
  private windowFrames = 0;
  private lastEmit = 0;

  constructor(options: TrackingServiceOptions) {
    this.camera = options.camera;
    this.video = options.video;
    this.createTracker = options.createTracker;
    this.onFrame = options.onFrame;
    this.tier = options.tier ?? "balanced";
    this.numHands = options.numHands ?? 1;
    this.swapHandedness = options.swapHandedness ?? false;
    this.schedule = options.schedule ?? ((cb) => requestAnimationFrame(cb));
    this.cancel = options.cancel ?? ((h) => cancelAnimationFrame(h));
    this.now = options.now ?? (() => performance.now());
    this.pacer = new DetectionPacer(PACING_TIERS[this.tier]);
    this.status = {
      state: "off",
      camera: this.camera.getState(),
      delegate: null,
      fellBackToCpu: false,
      detectMs: 0,
      detectionFps: 0,
      hands: 0,
      error: null,
    };

    this.camera.subscribe((state) => {
      this.update({ camera: state });
      if (this.status.state === "running" && (state.status === "disconnected" || state.status === "error")) {
        this.fail(this.generation, "The camera was disconnected.");
      }
    });
  }

  getStatus(): TrackingStatus {
    return this.status;
  }

  subscribe(listener: (status: TrackingStatus) => void): () => void {
    return this.changes.subscribe(listener);
  }

  setTier(tier: QualityTier): void {
    this.tier = tier;
    this.pacer.setConfig(PACING_TIERS[tier]);
  }

  setSwapHandedness(swap: boolean): void {
    this.swapHandedness = swap;
    this.tracker?.setSwapHandedness(swap);
  }

  async start(): Promise<void> {
    if (this.status.state === "starting" || this.status.state === "running") return;
    const generation = ++this.generation;
    this.update({
      state: "starting",
      error: null,
      delegate: null,
      fellBackToCpu: false,
      detectMs: 0,
      detectionFps: 0,
      hands: 0,
    });

    await this.camera.start();
    if (generation !== this.generation) return;
    const cam = this.camera.getState();
    if (cam.status !== "active") {
      this.fail(generation, cam.status === "error" ? cam.message : "The camera is not available.");
      return;
    }

    let tracker: HandTracker;
    try {
      tracker = await this.createTracker({ numHands: this.numHands, swapHandedness: this.swapHandedness });
    } catch (error) {
      this.fail(generation, `Hand tracking could not start: ${messageOf(error)}`);
      return;
    }
    if (generation !== this.generation) {
      tracker.dispose();
      return;
    }

    this.tracker = tracker;
    this.recognizer = new GestureRecognizer({ aspectRatio: cam.width / cam.height });
    this.smoother.reset();
    this.pacer = new DetectionPacer(PACING_TIERS[this.tier]);
    this.windowStart = this.now();
    this.windowFrames = 0;
    this.lastEmit = this.windowStart;
    this.update({ state: "running", delegate: tracker.delegate, fellBackToCpu: tracker.fellBackToCpu });
    this.handle = this.schedule(() => this.loop(generation));
  }

  stop(): void {
    this.generation++;
    this.teardown();
    this.camera.stop();
    this.update({
      state: "off",
      error: null,
      delegate: null,
      fellBackToCpu: false,
      detectMs: 0,
      detectionFps: 0,
      hands: 0,
    });
  }

  private loop(generation: number): void {
    if (generation !== this.generation) return;
    const tracker = this.tracker;
    const recognizer = this.recognizer;
    if (!tracker || !recognizer) return;

    const now = this.now();
    if (this.pacer.shouldDetect(now)) {
      try {
        const frame = tracker.detect(this.video, now);
        if (frame) {
          this.pacer.markDetected(now, frame.detectMs);
          const hands = this.smoother.smooth(frame.hands, frame.timestamp);
          this.onFrame(recognizer.update(hands, frame.timestamp));
          this.record(now, frame.detectMs, hands.length);
        }
      } catch (error) {
        this.fail(generation, `Tracking failed: ${messageOf(error)}`);
        return;
      }
    }
    this.handle = this.schedule(() => this.loop(generation));
  }

  private record(now: number, detectMs: number, hands: number): void {
    this.windowFrames++;
    let fpsChanged = false;
    if (now - this.windowStart >= FPS_WINDOW_MS) {
      this.status = { ...this.status, detectionFps: (this.windowFrames * 1000) / (now - this.windowStart) };
      this.windowStart = now;
      this.windowFrames = 0;
      fpsChanged = true;
    }
    if (fpsChanged || now - this.lastEmit >= STATUS_INTERVAL_MS) {
      this.lastEmit = now;
      this.update({ detectMs, hands });
    }
  }

  private fail(generation: number, message: string): void {
    if (generation !== this.generation) return;
    this.generation++;
    this.teardown();
    this.camera.stop();
    this.update({
      state: "error",
      error: message,
      delegate: null,
      fellBackToCpu: false,
      detectMs: 0,
      detectionFps: 0,
      hands: 0,
    });
  }

  private teardown(): void {
    if (this.handle !== null) {
      this.cancel(this.handle);
      this.handle = null;
    }
    if (this.recognizer) {
      this.onFrame(this.recognizer.releaseAll(this.now()));
      this.recognizer = null;
    }
    if (this.tracker) {
      try {
        this.tracker.dispose();
      } catch (error) {
        console.error("Failed to dispose hand tracker", error);
      }
      this.tracker = null;
    }
    this.smoother.reset();
  }

  private update(partial: Partial<TrackingStatus>): void {
    this.status = { ...this.status, ...partial };
    this.changes.emit(this.status);
  }
}