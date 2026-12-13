import type { SettingsStore } from "../core/settings";
import type { QualityTier } from "../tracking/pacer";
import type { TrackingService } from "../tracking/service";
import { describeStatus, type Pill } from "./status-text";

const TIER_LABELS: Record<QualityTier, string> = {
  high: "High (about 30 Hz)",
  balanced: "Balanced (about 20 Hz)",
  low: "Low (about 10 Hz)",
};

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

function pillElement(label: string): { root: HTMLElement; set: (pill: Pill) => void } {
  const root = el("div", "pill");
  const dot = el("span", "dot");
  const name = el("span", "pill-label", `${label}: `);
  const value = el("span", "pill-value");
  root.append(dot, name, value);
  return {
    root,
    set: (pill) => {
      value.textContent = pill.text;
      root.dataset["tone"] = pill.tone;
    },
  };
}

function checkbox(label: string, checked: boolean, onChange: (value: boolean) => void): HTMLLabelElement {
  const wrapper = el("label", "setting");
  const input = el("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  wrapper.append(input, el("span", undefined, label));
  return wrapper;
}

/** Camera and tracking status, a start/stop button, and the tracking settings. */
export function createTrackingPanel(service: TrackingService, settings: SettingsStore): HTMLElement {
  const root = el("section", "tracking-bar");

  const camera = pillElement("Camera");
  const tracking = pillElement("Hand tracking");
  const button = el("button", "primary", "Start tracking");
  button.type = "button";
  const message = el("p", "tracking-message");
  message.hidden = true;

  button.addEventListener("click", () => {
    const state = service.getStatus().state;
    if (state === "starting") return;
    if (state === "running") {
      settings.update({ trackingEnabled: false });
      service.stop();
    } else {
      settings.update({ trackingEnabled: true });
      void service.start();
    }
  });

  const tierSelect = el("select");
  for (const tier of Object.keys(TIER_LABELS) as QualityTier[]) {
    const option = el("option", undefined, TIER_LABELS[tier]);
    option.value = tier;
    tierSelect.append(option);
  }
  tierSelect.value = settings.get().tier;
  tierSelect.addEventListener("change", () => settings.update({ tier: tierSelect.value as QualityTier }));
  const tierRow = el("label", "setting");
  tierRow.append(el("span", undefined, "Tracking quality"), tierSelect);

  const mirror = checkbox("Mirror camera", settings.get().mirror, (mirrorValue) =>
    settings.update({ mirror: mirrorValue }),
  );
  const swap = checkbox("Swap left and right hands", settings.get().swapHandedness, (swapValue) =>
    settings.update({ swapHandedness: swapValue }),
  );

  const details = el("details", "settings");
  details.append(el("summary", undefined, "Tracking settings"), tierRow, mirror, swap);

  const bar = el("div", "tracking-row");
  bar.append(camera.root, tracking.root, button);
  root.append(bar, message, details);

  const refresh = (): void => {
    const status = service.getStatus();
    const view = describeStatus(status);
    camera.set(view.camera);
    tracking.set(view.tracking);
    message.hidden = view.message === null;
    message.textContent = view.message ?? "";
    button.textContent =
      status.state === "running" ? "Stop tracking" : status.state === "starting" ? "Starting\u2026" : "Start tracking";
    button.disabled = status.state === "starting";
  };
  service.subscribe(refresh);
  refresh();

  return root;
}