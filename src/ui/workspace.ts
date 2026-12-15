import type { Experiment, ParameterDef } from "../core/experiment";
import { formatRoute } from "../core/router";
import { ExperimentHost } from "../app/host";
import type { Services } from "../app/services";
import { attachKeyboard } from "../interaction/keyboard-adapter";
import { attachMouse } from "../interaction/mouse-adapter";
import { el, link, type View } from "./dom";
import { createEquationRenderer } from "./equations";
import { createTrackingStatus } from "./tracking-panel";

function decimals(step: number): number {
  const text = String(step);
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

function parameterRow(experiment: Experiment, def: ParameterDef): HTMLElement {
  const row = el("label", "param");
  const label = el("span", "param-label", def.label);
  const value = el("span", "param-value");
  const input = el("input");
  input.type = "range";
  input.min = String(def.min);
  input.max = String(def.max);
  input.step = String(def.step);
  const show = (): void => {
    const current = experiment.getParameter?.(def.id) ?? def.min;
    input.value = String(current);
    value.textContent = `${current.toFixed(decimals(def.step))}${def.unit ? ` ${def.unit}` : ""}`;
  };
  input.addEventListener("input", () => {
    experiment.setParameter?.(def.id, Number(input.value));
    show();
  });
  show();
  const top = el("div", "param-top");
  top.append(label, value);
  row.append(top, input);
  return row;
}

function inputHelp(): HTMLElement {
  const box = el("div", "help");
  const sections: Array<[string, string[]]> = [
    ["Mouse", ["Click and drag"]],
    ["Hand", ["Point: move", "Pinch: grab", "Open fingers: release", "Fist: cancel", "Open palm: pause"]],
    ["Keyboard", ["Arrows: move", "Space: grab / release", "Esc: cancel"]],
  ];
  for (const [title, lines] of sections) {
    const list = el("ul");
    for (const line of lines) list.append(el("li", undefined, line));
    box.append(el("h3", undefined, title), list);
  }
  return box;
}

/** The experiment workspace: title bar, tools, canvas, parameters and theory. */
export function createWorkspace(experiment: Experiment, services: Services): View {
  const root = el("div", "workspace");

  const back =
    experiment.subject === "tools"
      ? link("\u2190 Dashboard", formatRoute({ name: "dashboard" }), "nav-link")
      : link("\u2190 Back", formatRoute({ name: "lab", subject: experiment.subject }), "nav-link");
  const status = createTrackingStatus(services.tracking, services.settings);
  const toggles = el("div", "ws-toggles");
  const top = el("header", "ws-top");
  top.append(back, el("h1", undefined, experiment.name), status.element, toggles);

  const left = el("aside", "ws-left");
  left.append(el("h2", undefined, "Input"), inputHelp());

  const canvas = el("canvas", "ws-canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", `${experiment.name} canvas. Use the arrow keys and Space to interact.`);
  const errorBox = el("p", "ws-error");
  errorBox.hidden = true;
  const center = el("main", "ws-center");
  center.append(canvas, errorBox);

  const right = el("aside", "ws-right");
  right.append(el("h2", undefined, "Parameters"));
  for (const def of experiment.parameters ?? []) right.append(parameterRow(experiment, def));
  const readoutBox = el("dl", "readouts");
  right.append(el("h2", undefined, "Values"), readoutBox);

  const bottom = el("section", "ws-bottom");
  bottom.append(el("h2", undefined, "Theory and instructions"));
  const equationsBox = el("div", "equations");
  equationsBox.hidden = true;
  const equations = createEquationRenderer(equationsBox);
  bottom.append(equationsBox);
  if (experiment.theory) {
    bottom.append(el("p", undefined, experiment.theory.summary));
    const list = el("ul");
    for (const line of experiment.theory.instructions) list.append(el("li", undefined, line));
    bottom.append(list);
  } else {
    bottom.append(el("p", "empty", "No notes for this experiment yet."));
  }

  for (const [label, cls] of [
    ["Tools", "hide-left"],
    ["Parameters", "hide-right"],
    ["Theory", "hide-bottom"],
  ] as const) {
    const button = el("button", "toggle", label);
    button.type = "button";
    button.addEventListener("click", () => root.classList.toggle(cls));
    toggles.append(button);
  }

  root.append(top, left, center, right, bottom);

  const detachMouse = attachMouse(services.manager, canvas);
  const detachKeyboard = attachKeyboard(services.manager, canvas);
  const host = new ExperimentHost({
    experiment,
    canvas,
    interaction: services.manager,
    onError: (error) => {
      errorBox.hidden = false;
      errorBox.textContent = `This experiment stopped because of an error: ${error instanceof Error ? error.message : String(error)}`;
    },
  });

  const refreshReadouts = (): void => {
    equations.update(experiment.equations?.() ?? []);
    const items = experiment.readouts?.() ?? [];
    readoutBox.replaceChildren(
      ...items.flatMap((item) => [el("dt", undefined, item.label), el("dd", undefined, item.value)]),
    );
  };
  let readoutTimer: number | null = null;

  return {
    element: root,
    afterMount: () => {
      host.start();
      refreshReadouts();
      readoutTimer = window.setInterval(refreshReadouts, 150);
    },
    dispose: () => {
      if (readoutTimer !== null) window.clearInterval(readoutTimer);
      host.dispose();
      detachMouse();
      detachKeyboard();
      // Release anything still held so it does not leak into the next screen.
      services.manager.leave("mouse", "idle");
      services.manager.leave("keyboard", "idle");
      status.dispose();
    },
  };
}