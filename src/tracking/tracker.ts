import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { convertHands } from "./convert";
import type { TrackingFrame } from "./types";

export type TrackerDelegate = "GPU" | "CPU";

/** What the rest of the app depends on. Experiments never see MediaPipe. */
export interface HandTracker {
  readonly delegate: TrackerDelegate;
  /** True when the GPU was requested but the (much slower) CPU path is in use. */
  readonly fellBackToCpu: boolean;
  /** Runs detection synchronously on the current video frame. Returns null
   *  when the video has no new frame. Blocks the calling thread (~30 ms). */
  detect(video: HTMLVideoElement, now: number): TrackingFrame | null;
  setNumHands(count: number): Promise<void>;
  /** Swap Left/Right labels (some cameras report them mirrored). */
  setSwapHandedness(swap: boolean): void;
  dispose(): void;
}

export interface TrackerConfig {
  numHands: number;
  /** Swap Left/Right labels. MediaPipe documents that it assumes a mirrored
   *  image, but with MediaPipe 1.3.0 on the development webcam the raw labels
   *  were already correct, so the default is false. Cameras differ, so this
   *  should become a user setting. */
  swapHandedness?: boolean;
  wasmPath?: string;
  modelPath?: string;
}

const DEFAULT_WASM_PATH = "/mediapipe/wasm";
const DEFAULT_MODEL_PATH = "/models/hand_landmarker.task";
const HAVE_CURRENT_DATA = 2;

class MediaPipeHandTracker implements HandTracker {
  private lastVideoTime = -1;
  private lastTimestamp = -1;

  constructor(
    private readonly landmarker: HandLandmarker,
    readonly delegate: TrackerDelegate,
    readonly fellBackToCpu: boolean,
    private swapHandedness: boolean,
  ) {}

  detect(video: HTMLVideoElement, now: number): TrackingFrame | null {
    if (video.readyState < HAVE_CURRENT_DATA) return null;
    if (video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = video.currentTime;

    // MediaPipe throws if timestamps do not strictly increase.
    const timestamp = now > this.lastTimestamp ? now : this.lastTimestamp + 1;
    this.lastTimestamp = timestamp;

    const start = performance.now();
    const result = this.landmarker.detectForVideo(video, timestamp);
    const detectMs = performance.now() - start;
    return {
      timestamp,
      detectMs,
      hands: convertHands(result, { swapHandedness: this.swapHandedness }),
    };
  }

  async setNumHands(count: number): Promise<void> {
    await this.landmarker.setOptions({ numHands: count });
  }
  
  setSwapHandedness(swap: boolean): void {
    this.swapHandedness = swap;
  }

  dispose(): void {
    this.landmarker.close();
  }
}

export async function createMediaPipeTracker(config: TrackerConfig): Promise<HandTracker> {
  const vision = await FilesetResolver.forVisionTasks(config.wasmPath ?? DEFAULT_WASM_PATH);
  const modelAssetPath = config.modelPath ?? DEFAULT_MODEL_PATH;
  const create = (delegate: TrackerDelegate): Promise<HandLandmarker> =>
    HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate },
      runningMode: "VIDEO",
      numHands: config.numHands,
    });

  const swap = config.swapHandedness ?? false;

  try {
    return new MediaPipeHandTracker(await create("GPU"), "GPU", false, swap);
  } catch (error) {
    console.warn("GPU hand tracking unavailable, falling back to CPU", error);
    return new MediaPipeHandTracker(await create("CPU"), "CPU", true, swap);
  }
}