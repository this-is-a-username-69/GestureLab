import { describe, it, expect } from "vitest";
import { createFunctionExplorer, FUNCTION_EXPLORER_INFO } from "./function-explorer";
import { InteractionManager } from "../../interaction/manager";
import { vertex } from "./quadratic";
import type { Experiment } from "../../core/experiment";

function fakeContext() {
  const calls: Array<{ name: string; args: unknown[] }> = [];
  const ctx = new Proxy(
    {},
    {
      get: (_target, name) => (...args: unknown[]) => {
        calls.push({ name: String(name), args });
      },
      set: () => true,
    },
  );
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

function setup(width = 800, height = 400) {
  const manager = new InteractionManager(() => 0);
  const { ctx, calls } = fakeContext();
  const experiment = createFunctionExplorer();
  experiment.initialize({ canvas: {} as HTMLCanvasElement, ctx, interaction: manager });
  experiment.resize?.(width, height);
  return { experiment, manager, calls };
}

const readout = (e: Experiment, label: string): string | undefined =>
  e.readouts?.().find((r) => r.label === label)?.value;

const get = (e: Experiment, id: string): number => e.getParameter?.(id) ?? Number.NaN;

describe("FunctionExplorer facts", () => {
  it("is a math experiment with the expected id", () => {
    expect(FUNCTION_EXPLORER_INFO).toMatchObject({ id: "function-explorer", subject: "math" });
    expect(setup().experiment.id).toBe("function-explorer");
  });

  it("starts as x^2 - 2x - 3 and reports the correct values", () => {
    const { experiment } = setup();
    expect([get(experiment, "a"), get(experiment, "b"), get(experiment, "c")]).toEqual([1, -2, -3]);
    expect(readout(experiment, "Vertex")).toBe("(1, -4)");
    expect(readout(experiment, "Axis of symmetry")).toBe("x = 1");
    expect(readout(experiment, "Opens")).toBe("upward");
    expect(readout(experiment, "y-intercept")).toBe("-3");
    expect(readout(experiment, "Real roots")).toBe("x = -1, 3");
    expect(readout(experiment, "Discriminant")).toBe("16");
  });

  it("reports no real roots and a downward opening when appropriate", () => {
    const { experiment } = setup();
    experiment.setParameter?.("a", -1);
    experiment.setParameter?.("b", 0);
    experiment.setParameter?.("c", -2);
    expect(readout(experiment, "Real roots")).toBe("none (no real roots)");
    expect(readout(experiment, "Opens")).toBe("downward");
  });

  it("reports a single root for a zero discriminant", () => {
    const { experiment } = setup();
    experiment.setParameter?.("a", 1);
    experiment.setParameter?.("b", -2);
    experiment.setParameter?.("c", 1);
    expect(readout(experiment, "Real roots")).toBe("x = 1");
  });

  it("produces LaTeX for the standard form, vertex form and discriminant", () => {
    expect(setup().experiment.equations?.()).toEqual([
      "f(x) = x^2 - 2x - 3",
      "f(x) = (x - 1)^2 - 4",
      "\\Delta = b^2 - 4ac = 16",
    ]);
  });
});

describe("FunctionExplorer parameters", () => {
  it("clamps coefficients and never allows a = 0", () => {
    const { experiment } = setup();
    experiment.setParameter?.("a", 0);
    experiment.setParameter?.("b", 99);
    experiment.setParameter?.("c", -99);
    expect(get(experiment, "a")).toBe(0.1);
    expect(get(experiment, "b")).toBe(30);
    expect(get(experiment, "c")).toBe(-30);
  });

  it("ignores unknown ids and non-finite values", () => {
    const { experiment } = setup();
    experiment.setParameter?.("zzz", 5);
    experiment.setParameter?.("b", Number.NaN);
    expect(get(experiment, "b")).toBe(-2);
    expect(get(experiment, "zzz")).toBe(0);
  });

  it("declares sliders whose ranges match the clamping limits", () => {
    const defs = setup().experiment.parameters ?? [];
    expect(defs.map((d) => d.id)).toEqual(["a", "b", "c"]);
    expect(defs.map((d) => [d.min, d.max])).toEqual([
      [-5, 5],
      [-30, 30],
      [-30, 30],
    ]);
  });
});

describe("FunctionExplorer interaction", () => {
  it("dragging the vertex moves the parabola and keeps a", () => {
    const { experiment, manager } = setup();
    // 800x400 view, 40 px per unit: the vertex (1, -4) is at pixel (440, 360) = (0.55, 0.9).
    manager.enter("m", "mouse", 0.55, 0.9);
    manager.down("m");
    manager.move("m", 0.6, 0.8); // pixel (480, 320) = graph (2, -3)
    manager.up("m", "released");
    const q = { a: get(experiment, "a"), b: get(experiment, "b"), c: get(experiment, "c") };
    expect(q.a).toBe(1);
    expect(vertex(q).x).toBeCloseTo(2, 9);
    expect(vertex(q).y).toBeCloseTo(-3, 9);
  });

  it("dragging the shape handle changes a", () => {
    const { experiment, manager } = setup();
    // Shape handle: (h + 1, k + a) = (2, -3) = pixel (480, 320) = (0.6, 0.8).
    manager.enter("m", "mouse", 0.6, 0.8);
    manager.down("m");
    manager.move("m", 0.6, 0.7); // up one unit: a = 2
    expect(get(experiment, "a")).toBeCloseTo(2, 9);
  });

  it("cancel restores the function", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.55, 0.9);
    manager.down("m");
    manager.move("m", 0.7, 0.5);
    manager.cancel("m");
    expect([get(experiment, "a"), get(experiment, "b"), get(experiment, "c")]).toEqual([1, -2, -3]);
  });

  it("stops reacting after dispose", () => {
    const { experiment, manager } = setup();
    experiment.dispose();
    manager.enter("m", "mouse", 0.55, 0.9);
    manager.down("m");
    manager.move("m", 0.7, 0.5);
    expect(get(experiment, "b")).toBe(-2);
  });
});

describe("FunctionExplorer pan and zoom", () => {
  const zoom = (e: Experiment): string | undefined => readout(e, "Zoom");

  it("starts at zoom 1", () => {
    expect(zoom(setup().experiment)).toBe("1\u00d7");
  });

  it("zooms in and out with the wheel", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.5, 0.5);
    manager.wheel("m", -1);
    const zoomedIn = Number.parseFloat(zoom(experiment) ?? "");
    expect(zoomedIn).toBeGreaterThan(1);
    manager.wheel("m", 2);
    expect(Number.parseFloat(zoom(experiment) ?? "")).toBeLessThan(zoomedIn);
  });

  it("pans when dragging empty space, moving the handles on screen", () => {
    const { experiment, manager } = setup();
    // Drag empty space 40 px (one unit) to the right.
    manager.enter("m", "mouse", 0.2, 0.2);
    manager.down("m");
    manager.move("m", 0.25, 0.2);
    manager.up("m", "released");
    expect([get(experiment, "a"), get(experiment, "b"), get(experiment, "c")]).toEqual([1, -2, -3]);
    // The vertex handle is now one unit (40 px) to the right: (480, 360) = (0.6, 0.9).
    manager.enter("n", "mouse", 0.6, 0.9);
    manager.down("n");
    manager.move("n", 0.6, 0.8); // up one unit
    expect(get(experiment, "c")).toBeCloseTo(-2, 9);
  });

  it("does not grab a handle that is out of reach after panning", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.2, 0.2);
    manager.down("m");
    manager.move("m", 0.25, 0.2);
    manager.up("m", "released");
    // The old vertex position is now 40 px away from the handle: out of the mouse's 28 px reach.
    manager.enter("o", "mouse", 0.55, 0.9);
    manager.down("o");
    manager.move("o", 0.55, 0.8);
    expect(get(experiment, "c")).toBe(-3);
  });

  it("cancel puts the view back", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.2, 0.2);
    manager.down("m");
    manager.move("m", 0.4, 0.3);
    manager.cancel("m");
    manager.enter("n", "mouse", 0.55, 0.9); // the vertex is back at its original place
    manager.down("n");
    manager.move("n", 0.55, 0.8);
    expect(get(experiment, "c")).toBeCloseTo(-2, 9);
    expect(zoom(experiment)).toBe("1\u00d7");
  });

  it("zooms with two pointers on empty space", () => {
    const { experiment, manager } = setup();
    manager.enter("a", "hand", 0.3, 0.2);
    manager.enter("b", "hand", 0.4, 0.2);
    manager.down("a");
    manager.down("b");
    manager.move("b", 0.6, 0.2); // spread them apart
    expect(Number.parseFloat(zoom(experiment) ?? "")).toBeGreaterThan(1);
  });

  it("the + button zooms in, holding it keeps zooming, releasing stops", () => {
    const { experiment, manager } = setup();
    // 800 px wide: buttons at x = 652, 700, 748; the + button is centered at (672, 32) = (0.84, 0.08).
    manager.enter("m", "mouse", 0.84, 0.08);
    manager.down("m");
    expect(zoom(experiment)).toBe("1.25\u00d7");
    for (let i = 0; i < 30; i++) experiment.update(1 / 60);
    const held = Number.parseFloat(zoom(experiment) ?? "");
    expect(held).toBeGreaterThan(1.8);
    manager.up("m", "released");
    for (let i = 0; i < 30; i++) experiment.update(1 / 60);
    expect(Number.parseFloat(zoom(experiment) ?? "")).toBe(held);
  });

  it("the - button zooms out", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.9, 0.08); // (720, 32)
    manager.down("m");
    expect(Number.parseFloat(zoom(experiment) ?? "")).toBeLessThan(1);
  });

  it("the reset button restores the default view", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.5, 0.5);
    manager.wheel("m", -3);
    expect(zoom(experiment)).not.toBe("1\u00d7");
    manager.move("m", 0.96, 0.08); // (768, 32): the reset button
    manager.down("m");
    expect(zoom(experiment)).toBe("1\u00d7");
  });

  it("a press on a button does not pan or grab", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.96, 0.08);
    manager.down("m");
    manager.move("m", 0.5, 0.5);
    manager.up("m", "released");
    expect([get(experiment, "a"), get(experiment, "b"), get(experiment, "c")]).toEqual([1, -2, -3]);
  });

  it("a hand has a larger grab zone than a mouse", () => {
    // 40 px to the left of the vertex handle (440, 360): (400, 360) = (0.5, 0.9).
    const hand = setup();
    hand.manager.enter("h", "hand", 0.5, 0.9);
    hand.manager.down("h");
    hand.manager.move("h", 0.5, 0.8);
    expect(get(hand.experiment, "c")).not.toBe(-3); // grabbed the vertex

    const mouse = setup();
    mouse.manager.enter("m", "mouse", 0.5, 0.9);
    mouse.manager.down("m");
    mouse.manager.move("m", 0.5, 0.8);
    expect(get(mouse.experiment, "c")).toBe(-3); // too far: panned instead
  });

  it("releasing everything on leave", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.84, 0.08);
    manager.down("m");
    manager.leave("m", "idle");
    const zoomed = Number.parseFloat(zoom(experiment) ?? "");
    for (let i = 0; i < 30; i++) experiment.update(1 / 60);
    expect(Number.parseFloat(zoom(experiment) ?? "")).toBe(zoomed);
  });

  it("still draws only finite coordinates when zoomed in far and panned far away", () => {
    const { experiment, manager, calls } = setup();
    manager.enter("m", "mouse", 0.5, 0.5);
    manager.wheel("m", -30);
    manager.down("m");
    manager.move("m", 0.95, 0.95);
    experiment.render();
    for (const call of calls.filter((c) => c.name === "lineTo" || c.name === "moveTo")) {
      for (const arg of call.args) expect(Number.isFinite(arg)).toBe(true);
    }
  });
});

describe("FunctionExplorer rendering", () => {
  it("draws the curve, markers and handles with finite coordinates", () => {
    const { experiment, calls } = setup();
    experiment.render();
    const lines = calls.filter((c) => c.name === "lineTo" || c.name === "moveTo");
    expect(lines.length).toBeGreaterThan(100);
    for (const call of lines) for (const arg of call.args) expect(Number.isFinite(arg)).toBe(true);
    // Two roots, the y-intercept and two handles.
    expect(calls.filter((c) => c.name === "arc").length).toBeGreaterThanOrEqual(5);
  });

  it("survives extreme coefficients without drawing non-finite points", () => {
    const { experiment, calls } = setup();
    experiment.setParameter?.("a", 5);
    experiment.setParameter?.("b", 30);
    experiment.setParameter?.("c", -30);
    experiment.render();
    for (const call of calls.filter((c) => c.name === "lineTo" || c.name === "moveTo")) {
      for (const arg of call.args) expect(Number.isFinite(arg)).toBe(true);
    }
  });

  it("does nothing before it is sized or after it is disposed", () => {
    const manager = new InteractionManager(() => 0);
    const { ctx, calls } = fakeContext();
    const experiment = createFunctionExplorer();
    experiment.render(); // never initialized
    experiment.initialize({ canvas: {} as HTMLCanvasElement, ctx, interaction: manager });
    experiment.render(); // not sized yet
    expect(calls).toHaveLength(0);
    experiment.resize?.(800, 400);
    experiment.dispose();
    experiment.render();
    expect(calls).toHaveLength(0);
  });

  it("ignores an empty canvas size", () => {
    const { experiment, calls } = setup(0, 0);
    experiment.render();
    expect(calls).toHaveLength(0);
  });
});