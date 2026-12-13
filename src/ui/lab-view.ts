import type { ExperimentRegistry } from "../core/registry";
import { formatRoute, type LabSubject } from "../core/router";
import { el, link, type View } from "./dom";
import { experimentCard } from "./dashboard";
import { LABS } from "./labs";

export function createLabView(subject: LabSubject, registry: ExperimentRegistry): View {
  const lab = LABS.find((l) => l.subject === subject);
  const root = el("div", "page");

  const header = el("header", "topbar");
  header.append(link("\u2190 Dashboard", formatRoute({ name: "dashboard" }), "nav-link"));

  const main = el("main");
  main.append(el("h1", "page-title", lab?.title ?? "Laboratory"), el("p", "blurb", lab?.blurb ?? ""));
  const experiments = registry.list(subject);
  if (experiments.length === 0) {
    main.append(el("p", "empty", `No experiments yet. ${lab?.firstExperiment ?? "The first one"} is planned.`));
  } else {
    const grid = el("section", "grid");
    grid.append(...experiments.map(experimentCard));
    main.append(grid);
  }

  root.append(header, main);
  return { element: root, dispose: () => {} };
}