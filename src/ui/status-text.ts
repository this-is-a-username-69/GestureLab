import type { CameraState } from "../tracking/camera";
import type { TrackingStatus } from "../tracking/service";

export type Tone = "off" | "busy" | "ok" | "warn" | "error";

export interface Pill {
  text: string;
  tone: Tone;
}

export interface StatusView {
  camera: Pill;
  tracking: Pill;
  /** Error or warning to show under the status pills, or null. */
  message: string | null;
}

function cameraPill(state: CameraState): Pill {
  switch (state.status) {
    case "idle":
      return { text: "off", tone: "off" };
    case "requesting":
      return { text: "requesting access", tone: "busy" };
    case "active":
      return { text: `on (${state.width}\u00d7${state.height})`, tone: "ok" };
    case "disconnected":
      return { text: "disconnected", tone: "error" };
    case "error":
      return { text: "error", tone: "error" };
  }
}

function trackingPill(status: TrackingStatus): Pill {
  switch (status.state) {
    case "off":
      return { text: "off", tone: "off" };
    case "starting":
      return { text: "starting", tone: "busy" };
    case "error":
      return { text: "error", tone: "error" };
    case "running": {
      const fps = status.detectionFps > 0 ? ` \u00b7 ${status.detectionFps.toFixed(0)} fps` : "";
      const device = status.delegate ?? "";
      return { text: `${device}${fps}`.trim() || "running", tone: status.fellBackToCpu ? "warn" : "ok" };
    }
  }
}

export function describeStatus(status: TrackingStatus): StatusView {
  let message: string | null = null;
  if (status.state === "error") message = status.error ?? "Tracking stopped.";
  else if (status.state === "running" && status.fellBackToCpu) {
    message = "GPU tracking is unavailable. Tracking runs at only a few frames per second; the mouse works fully.";
  }
  return { camera: cameraPill(status.camera), tracking: trackingPill(status), message };
}