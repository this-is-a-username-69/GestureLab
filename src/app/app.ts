import type { ExperimentRegistry } from "../core/registry";
import { parseRoute, type Route } from "../core/router";
import { createDashboard } from "../ui/dashboard";
import { el, link, type View } from "../ui/dom";
import { createLabView } from "../ui/lab-view";
import { createSettingsView } from "../ui/settings-view";
import { createWorkspace } from "../ui/workspace";
import { createRegistry } from "./experiments";
import { createServices, type Services } from "./services";

function messageView(text: string): View {
  const root = el("div", "page");
  const main = el("main");
  main.append(el("p", "empty", text), link("\u2190 Dashboard", "#/", "nav-link"));
  root.append(main);
  return { element: root, dispose: () => {} };
}

function buildView(route: Route, services: Services, registry: ExperimentRegistry): View {
  switch (route.name) {
    case "dashboard":
      return createDashboard(services, registry);
    case "settings":
      return createSettingsView(services);
    case "lab":
      return createLabView(route.subject, registry);
    case "experiment": {
      const experiment = registry.create(route.id);
      return experiment ? createWorkspace(experiment, services) : messageView(`Unknown experiment: ${route.id}`);
    }
  }
}

export function startApp(root: HTMLElement): void {
  const services = createServices();
  const registry = createRegistry();
  let current: View | null = null;

  const show = (): void => {
    current?.dispose();
    current = null;
    try {
      current = buildView(parseRoute(window.location.hash), services, registry);
    } catch (error) {
      console.error("Failed to build view", error);
      current = messageView("Something went wrong while opening this page.");
    }
    root.replaceChildren(current.element);
    current.afterMount?.();
  };

  window.addEventListener("hashchange", show);
  show();
}