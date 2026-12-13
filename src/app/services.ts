import { SettingsStore } from "../core/settings";
import { HandInteractionAdapter } from "../interaction/hand-adapter";
import { InteractionManager } from "../interaction/manager";
import { CoordinateMapper } from "../interaction/mapper";
import { CameraManager } from "../tracking/camera";
import { TrackingService } from "../tracking/service";
import { createMediaPipeTracker } from "../tracking/tracker";

export interface Services {
  settings: SettingsStore;
  tracking: TrackingService;
  manager: InteractionManager;
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createServices(): Services {
  const settings = new SettingsStore(safeLocalStorage());
  const initial = settings.get();

  const manager = new InteractionManager();
  const mapper = new CoordinateMapper({ mirror: initial.mirror });
  const adapter = new HandInteractionAdapter(manager, mapper);

  // The camera needs a video element; keep it in the page but out of sight.
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("aria-hidden", "true");
  video.style.cssText = "position:fixed;left:-9999px;top:0;width:160px;height:120px;";
  document.body.append(video);

  const camera = new CameraManager(video, navigator.mediaDevices);
  const tracking = new TrackingService({
    camera,
    video,
    createTracker: createMediaPipeTracker,
    onFrame: (frame) => adapter.handle(frame),
    tier: initial.tier,
    swapHandedness: initial.swapHandedness,
  });

  settings.subscribe((s) => {
    mapper.setConfig({ mirror: s.mirror });
    tracking.setTier(s.tier);
    tracking.setSwapHandedness(s.swapHandedness);
  });

  if (initial.trackingEnabled) void tracking.start();
  return { settings, tracking, manager };
}