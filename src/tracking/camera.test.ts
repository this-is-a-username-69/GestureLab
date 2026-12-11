import { describe, it, expect, vi } from "vitest";
import { CameraManager, classifyCameraError, type CameraState } from "./camera";

function makeTrack() {
  const endedListeners = new Set<() => void>();
  return {
    label: "Fake Camera",
    stop: vi.fn(),
    getSettings: () => ({ width: 640, height: 480 }),
    addEventListener: (_type: string, listener: () => void) => {
      endedListeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      endedListeners.delete(listener);
    },
    emitEnded: () => {
      for (const listener of [...endedListeners]) listener();
    },
  };
}

type FakeTrack = ReturnType<typeof makeTrack>;

function makeStream(track: FakeTrack): MediaStream {
  return { getVideoTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream;
}

function makeVideo(): HTMLVideoElement {
  return {
    srcObject: null,
    play: vi.fn().mockResolvedValue(undefined),
  } as unknown as HTMLVideoElement;
}

function namedError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

function setup(getUserMedia: () => Promise<MediaStream>) {
  const video = makeVideo();
  const camera = new CameraManager(video, { getUserMedia });
  const states: CameraState[] = [];
  camera.subscribe((state) => states.push(state));
  return { video, camera, states };
}

describe("classifyCameraError", () => {
  it("maps known DOM error names", () => {
    expect(classifyCameraError(namedError("NotAllowedError"))).toBe("permission-denied");
    expect(classifyCameraError(namedError("NotFoundError"))).toBe("no-camera");
    expect(classifyCameraError(namedError("NotReadableError"))).toBe("in-use");
    expect(classifyCameraError(namedError("OverconstrainedError"))).toBe("unsupported");
  });

  it("falls back to unknown", () => {
    expect(classifyCameraError(namedError("Weird"))).toBe("unknown");
    expect(classifyCameraError("not an error")).toBe("unknown");
  });
});

describe("CameraManager", () => {
  it("goes requesting -> active and attaches the stream", async () => {
    const stream = makeStream(makeTrack());
    const { camera, video, states } = setup(async () => stream);
    await camera.start();
    expect(states.map((s) => s.status)).toEqual(["requesting", "active"]);
    expect(camera.getState()).toMatchObject({
      status: "active",
      width: 640,
      height: 480,
      label: "Fake Camera",
    });
    expect(video.srcObject).toBe(stream);
  });

  it("reports a permission error instead of throwing", async () => {
    const { camera } = setup(async () => {
      throw namedError("NotAllowedError");
    });
    await camera.start();
    expect(camera.getState()).toMatchObject({ status: "error", reason: "permission-denied" });
  });

  it("reports disconnection and releases the stream when the track ends", async () => {
    const track = makeTrack();
    const { camera, video } = setup(async () => makeStream(track));
    await camera.start();
    track.emitEnded();
    expect(camera.getState().status).toBe("disconnected");
    expect(track.stop).toHaveBeenCalled();
    expect(video.srcObject).toBeNull();
  });

  it("can start again after a disconnect", async () => {
    const { camera } = setup(async () => makeStream(makeTrack()));
    await camera.start();
    camera.stop();
    await camera.start();
    expect(camera.getState().status).toBe("active");
  });

  it("stop() releases tracks and returns to idle", async () => {
    const track = makeTrack();
    const { camera } = setup(async () => makeStream(track));
    await camera.start();
    camera.stop();
    expect(camera.getState().status).toBe("idle");
    expect(track.stop).toHaveBeenCalled();
  });

  it("stop() during the permission prompt never activates the camera", async () => {
    const track = makeTrack();
    let resolveStream!: (stream: MediaStream) => void;
    const pending = new Promise<MediaStream>((resolve) => {
      resolveStream = resolve;
    });
    const { camera } = setup(() => pending);
    const starting = camera.start();
    camera.stop();
    resolveStream(makeStream(track));
    await starting;
    expect(camera.getState().status).toBe("idle");
    expect(track.stop).toHaveBeenCalled();
  });
});