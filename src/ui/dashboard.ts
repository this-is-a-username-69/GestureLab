import type { ExperimentInfo } from "../core/experiment";
import type { ExperimentRegistry } from "../core/registry";
import { formatRoute } from "../core/router";
import type { Services } from "../app/services";
import { el, link, type View } from "./dom";
import { LABS, type LabMeta } from "./labs";
import { createTrackingStatus } from "./tracking-panel";

function labCard(lab: LabMeta): HTMLElement {
  const body = [
    el("h2", undefined, lab.title),
    el("p", "blurb", lab.blurb),
    el("p", "first", lab.available ? `Starts with: ${lab.firstExperiment}` : "Planned for a later release"),
  ];
  if (!lab.available) {
    const card = el("article", "card card-disabled");
    card.append(...body);
    return card;
  }
  const card = link("", formatRoute({ name: "lab", subject: lab.subject }), "card");
  card.append(...body);
  return card;
}

export function experimentCard(info: ExperimentInfo): HTMLElement {
  const card = link("", formatRoute({ name: "experiment", id: info.id }), "card");
  card.append(el("h2", undefined, info.name), el("p", "blurb", info.description));
  return card;
}

export function createDashboard(services: Services, registry: ExperimentRegistry): View {
  const root = el("div", "page");

  const header = el("header", "topbar");
  const brand = el("div", "brand");
  brand.append(el("h1", undefined, "GestureLab"), el("p", "tagline", "Explore. Experiment. Understand."));
  header.append(brand, link("Settings", formatRoute({ name: "settings" }), "nav-link"));

  const status = createTrackingStatus(services.tracking, services.settings);
  const main = el("main");
  main.append(status.element, el("h2", "section-title", "Laboratories"));
  const grid = el("section", "grid");
  grid.append(...LABS.map(labCard));
  main.append(grid);

  const tools = registry.list("tools");
  if (tools.length > 0) {
    const toolGrid = el("section", "grid");
    toolGrid.append(...tools.map(experimentCard));
    main.append(el("h2", "section-title", "Tools"), toolGrid);
  }

  root.append(header, main);
  return { element: root, dispose: status.dispose };
}