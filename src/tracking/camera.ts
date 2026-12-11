import { Emitter } from "../core/emitter";

export type CameraErrorReason =
  | "permission-denied"
  | "no-camera"
  | "in-use"
  | "unsupported"
  | "unknown";

export type CameraState =
  | { status: "idle" }
  | { status: "requesting" }
  | { status: "active"; width: number; height: number; label: string }
  | { status: "disconnected" }
  | { status: "error"; reason: CameraErrorReason; message: string };

export interface CameraOptions {
  width: number;
  height: number;
}

const DEFAULT_OPTIONS: CameraOptions = { width: 640, height: 480 };

const MESSAGES: Record<CameraErrorReason, string> = {
  "permission-denied": "Camera access was denied. Check your system privacy settings.",
  "no-camera": "No camera was found.",
  "in-use": "The camera is in use by another application or could not be started.",
  unsupported: "The camera does not support the requested settings.",
  unknown: "The camera could not be started.",
};

export function classifyCameraError(error: unknown): CameraErrorReason {
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name: unknown }).name)
      : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "permission-denied";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "no-camera";
    case "NotReadableError":
    case "TrackStartError":
      return "in-use";
    case "OverconstrainedError":
    case "TypeError":
      return "unsupported";
    default:
      return "unknown";
  }
}

function stopStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

/**
 * Owns the webcam stream. Reports state changes (including unplugging) and
 * never throws from start(): failures become an "error" state.
 */
export class CameraManager {
  private state: CameraState = { status: "idle" };
  private stream: MediaStream | null = null;
  private track: MediaStreamTrack | null = null;
  // Incremented by stop() and by disconnects so that a start() that is still
  // waiting (permission prompt, video.play) knows it has been cancelled.
  private generation = 0;
  private readonly changes = new Emitter<CameraState>();

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly mediaDevices: Pick<MediaDevices, "getUserMedia">,
  ) {}

  getState(): CameraState {
    return this.state;
  }

  subscribe(listener: (state: CameraState) => void): () => void {
    return this.changes.subscribe(listener);
  }

  async start(options: CameraOptions = DEFAULT_OPTIONS): Promise<void> {
    if (this.state.status === "requesting" || this.state.status === "active") return;

    const generation = ++this.generation;
    this.setState({ status: "requesting" });

    let stream: MediaStream;
    try {
      stream = await this.mediaDevices.getUserMedia({
        video: { width: { ideal: options.width }, height: { ideal: options.height } },
        audio: false,
      });
    } catch (error) {
      if (generation === this.generation) this.fail(error);
      return;
    }

    if (generation !== this.generation) {
      stopStream(stream); // stop() was called while the prompt was open
      return;
    }

    const track = stream.getVideoTracks()[0];
    if (!track) {
      stopStream(stream);
      this.setState({ status: "error", reason: "no-camera", message: MESSAGES["no-camera"] });
      return;
    }

    this.stream = stream;
    this.track = track;
    track.addEventListener("ended", this.onTrackEnded);
    this.video.srcObject = stream;

    try {
      await this.video.play();
    } catch (error) {
      if (generation === this.generation) {
        this.release();
        this.fail(error);
      }
      return;
    }
    if (generation !== this.generation) return;

    const settings = track.getSettings();
    this.setState({
      status: "active",
      width: settings.width ?? options.width,
      height: settings.height ?? options.height,
      label: track.label,
    });
  }

  stop(): void {
    this.generation++;
    this.release();
    this.setState({ status: "idle" });
  }

  private readonly onTrackEnded = (): void => {
    this.generation++;
    this.release();
    this.setState({ status: "disconnected" });
  };

  private release(): void {
    this.track?.removeEventListener("ended", this.onTrackEnded);
    if (this.stream) stopStream(this.stream);
    this.video.srcObject = null;
    this.stream = null;
    this.track = null;
  }

  private fail(error: unknown): void {
    const reason = classifyCameraError(error);
    this.setState({ status: "error", reason, message: MESSAGES[reason] });
  }

  private setState(state: CameraState): void {
    this.state = state;
    this.changes.emit(state);
  }
}