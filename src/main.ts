import "./styles.css";
import { SettingsStore } from "./core/settings";
import type { Subject } from "./core/experiment";
import { HandInteractionAdapter } from "./interaction/hand-adapter";
import { InteractionManager } from "./interaction/manager";
import { CoordinateMapper } from "./interaction/mapper";
import { CameraManager } from "./tracking/camera";
import { TrackingService } from "./tracking/service";
import { createMediaPipeTracker } from "./tracking/tracker";
import { createTrackingPanel } from "./ui/tracking-panel";

interface LabCard {
  subject: Subject;
  title: string;
  blurb: string;
  firstExperiment: string;
  available: boolean;
}

const LABS: LabCard[] = [
  {
    subject: "math",
    title: "Mathematics Lab",
    blurb: "Plot functions, manipulate parameters, and see how graphs respond.",
    firstExperiment: "Function Explorer",
    available: true,
  },
  {
    subject: "physics",
    title: "Physics Lab",
    blurb: "Launch projectiles and explore motion under gravity.",
    firstExperiment: "Projectile Simulator",
    available: true,
  },
  {
    subject: "music",
    title: "Music & Acoustics Lab",
    blurb: "Generate waves, hear them, and connect frequency to pitch.",
    firstExperiment: "Wave Synthesizer",
    available: true,
  },
  {
    subject: "cs",
    title: "Computer Science Lab",
    blurb: "Visualize algorithms and data structures.",
    firstExperiment: "Sorting Visualizer",
    available: false,
  },
];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function labCard(lab: LabCard): HTMLElement {
  const card = el("article", lab.available ? "card" : "card card-disabled");
  card.dataset["subject"] = lab.subject;
  card.append(
    el("h2", undefined, lab.title),
    el("p", "blurb", lab.blurb),
    el("p", "first", lab.available ? `Starts with: ${lab.firstExperiment}` : "Planned for a later release"),
  );
  return card;
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function createServices() {
  const settings = new SettingsStore(safeLocalStorage());
  const initial = settings.get();

  const manager = new InteractionManager();
  const mapper = new CoordinateMapper({ mirror: initial.mirror });
  const adapter = new HandInteractionAdapter(manager, mapper);

  // The camera needs a video element; keep it in the page but out of sight.
  const video = el("video");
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

function render(root: HTMLElement): void {
  const { settings, tracking } = createServices();

  const header = el("header", "topbar");
  const brand = el("div", "brand");
  brand.append(el("h1", undefined, "GestureLab"), el("p", "tagline", "Explore. Experiment. Understand."));
  header.append(brand);

  const main = el("main");
  main.append(createTrackingPanel(tracking, settings));
  main.append(el("h2", "section-title", "Laboratories"));
  const grid = el("section", "grid");
  grid.append(...LABS.map(labCard));
  main.append(grid);

  root.replaceChildren(header, main);
}

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app root element");
render(root);