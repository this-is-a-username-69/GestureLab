import { describe, it, expect } from "vitest";
import { createProjectileSimulator, FIT_MARGINS, PROJECTILE_INFO } from "./projectile-simulator";
import { InteractionManager } from "../../interaction/manager";
import { aimFromPixel, aimTip } from "./aim";
import { fitView, trajectoryBounds } from "./fit";
import { DEFAULT_PARAMS, LIMITS, solve } from "./projectile";
import { Viewport } from "../../rendering/graph/viewport";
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

const W = 800;
const H = 400;

function setup() {
  const manager = new InteractionManager(() => 0);
  const { ctx, calls } = fakeContext();
  const experiment = createProjectileSimulator();
  experiment.initialize({ canvas: {} as HTMLCanvasElement, ctx, interaction: manager });
  experiment.resize?.(W, H);
  return { experiment, manager, calls };
}

const readout = (e: Experiment, label: string): string | undefined =>
  e.readouts?.().find((r) => r.label === label)?.value;
const get = (e: Experiment, id: string): number => e.getParameter?.(id) ?? Number.NaN;

/** The pixel -> normalized view coordinate helper for the initial auto-fit view. */
function initialView(): Viewport {
  const state = fitView(trajectoryBounds(solve(DEFAULT_PARAMS)), W, H, FIT_MARGINS)!;
  return new Viewport(W, H, state.halfWidthUnits, state.centerX, state.centerY);
}
const norm = (px: number, py: number) => ({ nx: px / W, ny: py / H });

// HUD buttons for 800 px: x = 556, 604, 652, 700, 748 (size 40), y = 12.
const BUTTON = {
  launch: norm(576, 32),
  zoomIn: norm(624, 32),
  zoomOut: norm(672, 32),
  fit: norm(720, 32),
  clear: norm(768, 32),
};

function press(manager: InteractionManager, id: string, at: { nx: number; ny: number }): void {
  manager.enter(id, "mouse", at.nx, at.ny);
  manager.down(id);
}

function run(experiment: Experiment, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) experiment.update(1 / 60);
}

describe("ProjectileSimulator facts", () => {
  it("is a physics experiment", () => {
    expect(PROJECTILE_INFO).toMatchObject({ id: "projectile-simulator", subject: "physics" });
    expect(setup().experiment.id).toBe("projectile-simulator");
  });

  it("starts ready with the default launch and the correct predictions", () => {
    const { experiment } = setup();
    expect([get(experiment, "speed"), get(experiment, "angle"), get(experiment, "gravity")]).toEqual([25, 45, 9.81]);
    expect(readout(experiment, "Status")).toBe("Ready");
    // v0 = 25, 45 degrees, g = 9.81: H = 15.93 m, R = 63.71 m, T = 3.6 s
    expect(readout(experiment, "Max height H")).toBe("15.93 m");
    expect(readout(experiment, "Range R")).toBe("63.71 m");
    expect(readout(experiment, "Flight time T")).toBe("3.6 s");
    expect(readout(experiment, "Time to apex")).toBe("1.8 s");
    expect(readout(experiment, "Velocity components")).toBe("vx = 17.68, vy = 17.68 m/s");
  });

  it("states its assumptions in the theory text", () => {
    const theory = setup().experiment.theory?.summary ?? "";
    expect(theory).toContain("no air resistance");
    expect(theory).toContain("flat ground");
  });

  it("declares sliders that match the limits, with units", () => {
    const defs = setup().experiment.parameters ?? [];
    expect(defs.map((d) => [d.id, d.min, d.max, d.unit])).toEqual([
      ["speed", LIMITS.speed.min, LIMITS.speed.max, "m/s"],
      ["angle", LIMITS.angle.min, LIMITS.angle.max, "\u00B0"],
      ["gravity", LIMITS.gravity.min, LIMITS.gravity.max, "m/s\u00B2"],
    ]);
  });

  it("produces six equations", () => {
    expect(setup().experiment.equations?.()).toHaveLength(6);
  });
});

describe("ProjectileSimulator parameters", () => {
  it("clamps invalid values and ignores unknown ids", () => {
    const { experiment } = setup();
    experiment.setParameter?.("speed", 999);
    experiment.setParameter?.("angle", -5);
    experiment.setParameter?.("gravity", 0);
    experiment.setParameter?.("zzz", 3);
    expect([get(experiment, "speed"), get(experiment, "angle"), get(experiment, "gravity")]).toEqual([
      LIMITS.speed.max,
      LIMITS.angle.min,
      LIMITS.gravity.min,
    ]);
    experiment.setParameter?.("speed", Number.NaN);
    expect(get(experiment, "speed")).toBe(DEFAULT_PARAMS.speed);
  });

  it("updates the predictions when a slider changes", () => {
    const { experiment } = setup();
    experiment.setParameter?.("gravity", 1.62); // the Moon
    expect(readout(experiment, "Range R")).toBe("385.8 m"); // 625 / 1.62
  });
});

describe("ProjectileSimulator flight", () => {
  it("launches with the button and lands exactly at the predicted range and time", () => {
    const { experiment, manager } = setup();
    press(manager, "m", BUTTON.launch);
    expect(readout(experiment, "Status")).toBe("In flight");
    run(experiment, 2);
    expect(readout(experiment, "Status")).toBe("In flight");
    run(experiment, 3);
    expect(readout(experiment, "Status")).toBe("Landed");
    expect(readout(experiment, "Position")).toBe("(63.71, 0) m");
    expect(readout(experiment, "Time t")).toBe("3.6 s");
  });

  it("is at the apex at half the flight time with the predicted height", () => {
    const { experiment, manager } = setup();
    press(manager, "m", BUTTON.launch);
    run(experiment, 1.8);
    const position = readout(experiment, "Position") ?? "";
    expect(position).toContain("31.");
    expect(position).toContain("15.9");
    // At the top the vertical speed is zero: the speed equals vx.
    expect(Number.parseFloat(readout(experiment, "Speed") ?? "")).toBeCloseTo(17.68, 0);
  });

  it("is not changed by moving the sliders during the flight", () => {
    const { experiment, manager } = setup();
    press(manager, "m", BUTTON.launch);
    run(experiment, 1);
    experiment.setParameter?.("gravity", 2);
    experiment.setParameter?.("speed", 50);
    run(experiment, 5);
    expect(readout(experiment, "Position")).toBe("(63.71, 0) m");
  });

  it("clear removes the flight", () => {
    const { experiment, manager } = setup();
    press(manager, "m", BUTTON.launch);
    run(experiment, 1);
    manager.move("m", BUTTON.clear.nx, BUTTON.clear.ny);
    manager.down("m"); // already down: ignored, so release first
    manager.up("m", "released");
    manager.down("m");
    expect(readout(experiment, "Status")).toBe("Ready");
  });

  it("a launch straight up lands back with no range", () => {
    const { experiment, manager } = setup();
    experiment.setParameter?.("angle", 90);
    press(manager, "m", BUTTON.launch);
    run(experiment, 6);
    expect(readout(experiment, "Status")).toBe("Landed");
    expect(readout(experiment, "Position")).toBe("(0, 0) m");
  });
});

describe("ProjectileSimulator aiming", () => {
  const origin = () => initialView().worldToPixel(0, 0);

  it("dragging the arrow tip sets angle and speed", () => {
    const { experiment, manager } = setup();
    const tip = aimTip(origin(), DEFAULT_PARAMS);
    const start = norm(tip.px, tip.py);
    manager.enter("m", "mouse", start.nx, start.ny);
    manager.down("m");
    const target = norm(origin().px + 100, origin().py - 100); // up and to the right, 45 degrees
    manager.move("m", target.nx, target.ny);
    expect(get(experiment, "angle")).toBeCloseTo(45, 6);
    expect(get(experiment, "speed")).toBeCloseTo(Math.hypot(100, 100) / 3, 6);
  });

  it("keeps the grab offset so the arrow does not jump", () => {
    const { experiment, manager } = setup();
    const tip = aimTip(origin(), DEFAULT_PARAMS);
    const grab = norm(tip.px + 10, tip.py); // 10 px beside the tip
    manager.enter("m", "mouse", grab.nx, grab.ny);
    manager.down("m");
    const moved = norm(tip.px + 10, tip.py - 30);
    manager.move("m", moved.nx, moved.ny);
    const expected = aimFromPixel(origin(), { px: tip.px, py: tip.py - 30 });
    expect(get(experiment, "angle")).toBeCloseTo(expected.angle, 6);
    expect(get(experiment, "speed")).toBeCloseTo(expected.speed, 6);
  });

  it("a fist (cancel) restores the launch settings", () => {
    const { experiment, manager } = setup();
    const tip = aimTip(origin(), DEFAULT_PARAMS);
    const start = norm(tip.px, tip.py);
    manager.enter("m", "mouse", start.nx, start.ny);
    manager.down("m");
    manager.move("m", 0.4, 0.2);
    expect(get(experiment, "angle")).not.toBe(45);
    manager.cancel("m");
    expect([get(experiment, "speed"), get(experiment, "angle")]).toEqual([25, 45]);
  });

  it("keeps the aim within the allowed ranges", () => {
    const { experiment, manager } = setup();
    const tip = aimTip(origin(), DEFAULT_PARAMS);
    const start = norm(tip.px, tip.py);
    manager.enter("m", "mouse", start.nx, start.ny);
    manager.down("m");
    manager.move("m", 0.99, 0.99); // below the ground, far right
    expect(get(experiment, "angle")).toBe(LIMITS.angle.min);
    expect(get(experiment, "speed")).toBeLessThanOrEqual(LIMITS.speed.max);
  });

  it("a hand can grab the arrow tip from farther away than a mouse", () => {
    const tip = aimTip(origin(), DEFAULT_PARAMS);
    const nearHand = norm(tip.px + 40, tip.py);

    const hand = setup();
    hand.manager.enter("h", "hand", nearHand.nx, nearHand.ny);
    hand.manager.down("h");
    hand.manager.move("h", nearHand.nx, nearHand.ny - 0.1);
    expect(get(hand.experiment, "angle")).not.toBe(45); // aiming

    const mouse = setup();
    mouse.manager.enter("m", "mouse", nearHand.nx, nearHand.ny);
    mouse.manager.down("m");
    mouse.manager.move("m", nearHand.nx, nearHand.ny - 0.1);
    expect(get(mouse.experiment, "angle")).toBe(45); // too far: panned instead
  });
});

describe("ProjectileSimulator view", () => {
  it("starts in auto-fit and the whole predicted path is on screen", () => {
    const { experiment } = setup();
    expect(readout(experiment, "View")).toBe("auto-fit");
    const state = fitView(trajectoryBounds(solve(DEFAULT_PARAMS)), W, H, FIT_MARGINS)!;
    const expectedScale = W / (2 * state.halfWidthUnits);
    expect(Number.parseFloat(readout(experiment, "Scale") ?? "")).toBeCloseTo(expectedScale, 1);
  });

  it("refits smoothly when gravity changes, ending at the fitted scale", () => {
    const { experiment } = setup();
    const before = Number.parseFloat(readout(experiment, "Scale") ?? "");
    experiment.setParameter?.("gravity", 1.62);
    run(experiment, 3);
    const after = Number.parseFloat(readout(experiment, "Scale") ?? "");
    expect(after).toBeLessThan(before / 3); // the path is about 6x longer
    const target = fitView(trajectoryBounds(solve({ ...DEFAULT_PARAMS, gravity: 1.62 })), W, H, FIT_MARGINS)!;
    expect(after).toBeCloseTo(W / (2 * target.halfWidthUnits), 1);
  });

  it("does not move the view while aiming (the picture stays under the pointer)", () => {
    const { experiment, manager } = setup();
    const tip = aimTip(initialView().worldToPixel(0, 0), DEFAULT_PARAMS);
    const start = norm(tip.px, tip.py);
    manager.enter("m", "mouse", start.nx, start.ny);
    manager.down("m");
    manager.move("m", 0.5, 0.15);
    const scale = readout(experiment, "Scale");
    run(experiment, 1);
    expect(readout(experiment, "Scale")).toBe(scale);
    manager.up("m", "released");
    run(experiment, 2);
    expect(readout(experiment, "Scale")).not.toBe(scale); // refits after release
  });

  it("panning, wheel and zoom buttons switch to manual; Fit switches back", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.5, 0.5);
    manager.wheel("m", -1);
    expect(readout(experiment, "View")).toBe("manual");
    const zoomed = readout(experiment, "Scale");
    experiment.setParameter?.("gravity", 1.62);
    run(experiment, 2);
    expect(readout(experiment, "Scale")).toBe(zoomed); // manual: no refit

    manager.move("m", BUTTON.fit.nx, BUTTON.fit.ny);
    manager.down("m");
    manager.up("m", "released");
    expect(readout(experiment, "View")).toBe("auto-fit");
    run(experiment, 3);
    expect(readout(experiment, "Scale")).not.toBe(zoomed);
  });

  it("dragging empty space pans and switches to manual", () => {
    const { experiment, manager } = setup();
    manager.enter("m", "mouse", 0.8, 0.8);
    manager.down("m");
    manager.move("m", 0.7, 0.7);
    manager.up("m", "released");
    expect(readout(experiment, "View")).toBe("manual");
  });

  it("the + button zooms in while held", () => {
    const { experiment, manager } = setup();
    const before = Number.parseFloat(readout(experiment, "Scale") ?? "");
    press(manager, "m", BUTTON.zoomIn);
    run(experiment, 0.5);
    expect(Number.parseFloat(readout(experiment, "Scale") ?? "")).toBeGreaterThan(before * 1.5);
    manager.up("m", "released");
    const held = readout(experiment, "Scale");
    run(experiment, 0.5);
    expect(readout(experiment, "Scale")).toBe(held);
  });
});

describe("ProjectileSimulator rendering", () => {
  const finiteLines = (calls: Array<{ name: string; args: unknown[] }>) =>
    calls.filter((c) => c.name === "lineTo" || c.name === "moveTo" || c.name === "arc");

  it("draws the path, markers and aim with finite coordinates", () => {
    const { experiment, calls } = setup();
    experiment.render();
    const lines = finiteLines(calls);
    expect(lines.length).toBeGreaterThan(60);
    for (const call of lines) for (const arg of call.args) expect(Number.isFinite(arg)).toBe(true);
  });

  it("draws a flight, the landed ball and trails with finite coordinates", () => {
    const { experiment, manager, calls } = setup();
    press(manager, "m", BUTTON.launch);
    manager.up("m", "released");
    run(experiment, 5);
    manager.down("m");
    manager.up("m", "released");
    run(experiment, 1);
    experiment.render();
    for (const call of finiteLines(calls)) for (const arg of call.args) expect(Number.isFinite(arg)).toBe(true);
  });

  it("handles the extreme settings", () => {
    for (const [speed, angle, gravity] of [
      [LIMITS.speed.max, 45, LIMITS.gravity.min],
      [LIMITS.speed.min, 0, LIMITS.gravity.max],
      [30, 90, 9.81],
    ] as const) {
      const { experiment, manager, calls } = setup();
      experiment.setParameter?.("speed", speed);
      experiment.setParameter?.("angle", angle);
      experiment.setParameter?.("gravity", gravity);
      run(experiment, 2);
      press(manager, "m", BUTTON.launch);
      run(experiment, 1);
      experiment.render();
      for (const call of finiteLines(calls)) for (const arg of call.args) expect(Number.isFinite(arg)).toBe(true);
    }
  });

  it("does nothing before it is sized or after it is disposed", () => {
    const manager = new InteractionManager(() => 0);
    const { ctx, calls } = fakeContext();
    const experiment = createProjectileSimulator();
    experiment.render();
    experiment.initialize({ canvas: {} as HTMLCanvasElement, ctx, interaction: manager });
    experiment.render();
    expect(calls).toHaveLength(0);
    experiment.resize?.(W, H);
    experiment.dispose();
    experiment.render();
    expect(calls).toHaveLength(0);
  });

  it("stops reacting after dispose", () => {
    const { experiment, manager } = setup();
    experiment.dispose();
    press(manager, "m", BUTTON.launch);
    expect(readout(experiment, "Status")).toBe("Ready");
  });
});