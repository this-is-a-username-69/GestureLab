import { formatRoute } from "../core/router";
import type { Services } from "../app/services";
import { el, link, type View } from "./dom";
import { createTrackingSettings, createTrackingStatus } from "./tracking-panel";

export function createSettingsView(services: Services): View {
  const root = el("div", "page");
  const header = el("header", "topbar");
  header.append(link("\u2190 Dashboard", formatRoute({ name: "dashboard" }), "nav-link"));

  const status = createTrackingStatus(services.tracking, services.settings);
  const trackingSettings = createTrackingSettings(services.settings);

  const main = el("main");
  main.append(
    el("h1", "page-title", "Settings"),
    el("h2", "section-title", "Hand tracking"),
    status.element,
    trackingSettings.element,
  );
  root.append(header, main);
  return {
    element: root,
    dispose: () => {
      status.dispose();
      trackingSettings.dispose();
    },
  };
}