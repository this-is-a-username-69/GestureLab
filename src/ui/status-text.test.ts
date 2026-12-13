import { describe, it, expect } from "vitest";
import { describeStatus } from "./status-text";
import type { TrackingStatus } from "../tracking/service";

const base: TrackingStatus = {
  state: "off",
  camera: { status: "idle" },
  delegate: null,
  fellBackToCpu: false,
  detectMs: 0,
  detectionFps: 0,
  hands: 0,
  error: null,
};

describe("describeStatus", () => {
  it("shows everything off by default", () => {
    expect(describeStatus(base)).toEqual({
      camera: { text: "off", tone: "off" },
      tracking: { text: "off", tone: "off" },
      message: null,
    });
  });

  it("shows busy states while starting", () => {
    const view = describeStatus({ ...base, state: "starting", camera: { status: "requesting" } });
    expect(view.camera.tone).toBe("busy");
    expect(view.tracking.tone).toBe("busy");
  });

  it("shows resolution, device and fps when running", () => {
    const view = describeStatus({
      ...base,
      state: "running",
      camera: { status: "active", width: 640, height: 480, label: "cam" },
      delegate: "GPU",
      detectionFps: 19.8,
    });
    expect(view.camera).toEqual({ text: "on (640\u00d7480)", tone: "ok" });
    expect(view.tracking).toEqual({ text: "GPU \u00b7 20 fps", tone: "ok" });
    expect(view.message).toBeNull();
  });

  it("omits fps until it is measured", () => {
    const view = describeStatus({ ...base, state: "running", delegate: "GPU" });
    expect(view.tracking.text).toBe("GPU");
  });

  it("warns when running on the CPU fallback", () => {
    const view = describeStatus({ ...base, state: "running", delegate: "CPU", fellBackToCpu: true });
    expect(view.tracking.tone).toBe("warn");
    expect(view.message).toContain("GPU");
  });

  it("shows the error message", () => {
    const view = describeStatus({
      ...base,
      state: "error",
      camera: { status: "disconnected" },
      error: "The camera was disconnected.",
    });
    expect(view.camera).toEqual({ text: "disconnected", tone: "error" });
    expect(view.tracking.tone).toBe("error");
    expect(view.message).toBe("The camera was disconnected.");
  });
});