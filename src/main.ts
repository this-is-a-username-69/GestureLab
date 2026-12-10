// @ts-expect-error CSS imports are handled by the bundler.
import "./styles.css";
import type { Subject } from "./core/experiment";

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

function statusPill(label: string, value: string): HTMLElement {
  const pill = el("div", "pill");
  pill.append(el("span", "dot"), el("span", "pill-label", `${label}: `), el("span", "pill-value", value));
  return pill;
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

function render(root: HTMLElement): void {
  const header = el("header", "topbar");
  const brand = el("div", "brand");
  brand.append(el("h1", undefined, "GestureLab"), el("p", "tagline", "Explore. Experiment. Understand."));
  const status = el("div", "status");
  status.append(statusPill("Camera", "not started"), statusPill("Hand tracking", "off"));
  header.append(brand, status);

  const main = el("main");
  main.append(el("h2", "section-title", "Laboratories"));
  const grid = el("section", "grid");
  grid.append(...LABS.map(labCard));
  main.append(grid);

  root.replaceChildren(header, main);
}

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app root element");
render(root);