import { describe, it, expect } from "vitest";
import { QuadraticEditor, clampA, LIMITS } from "./editor";
import { vertex, evaluate } from "./quadratic";
import { Viewport } from "../../rendering/graph/viewport";
import type { InteractionEvent, PointerState } from "../../interaction/manager";

const view = new Viewport(800, 400, 10); // 40 px per unit, y from -5 to 5
const norm = (x: number, y: number) => {
  const { px, py } = view.worldToPixel(x, y);
  return { nx: px / view.width, ny: py / view.height };
};

function ptr(x: number, y: number, down: boolean, id = "p"): PointerState {
  const { nx, ny } = norm(x, y);
  return { id, kind: "mouse", x: nx, y: ny, down };
}
const ev = (type: InteractionEvent["type"], p: PointerState): InteractionEvent =>
  (type === "up"
    ? { type, pointer: p, reason: "released", timestamp: 0 }
    : type === "leave"
      ? { type, pointer: p, reason: "idle", timestamp: 0 }
      : { type, pointer: p, timestamp: 0 }) as InteractionEvent;

describe("clampA", () => {
  it("keeps a in range and away from zero", () => {
    expect(clampA(2)).toBe(2);
    expect(clampA(99)).toBe(LIMITS.a.max);
    expect(clampA(-99)).toBe(LIMITS.a.min);
    expect(clampA(0)).toBe(0.1);
    expect(clampA(0.05)).toBe(0.1);
    expect(clampA(-0.05)).toBe(-0.1);
    expect(clampA(Number.NaN)).toBe(0.1);
  });
});

describe("QuadraticEditor handles", () => {
  it("places the vertex handle on the vertex and the shape handle one unit right, a above it", () => {
    const e = new QuadraticEditor({ a: 2, b: -4, c: 1 }); // vertex (1, -1)
    const h = e.handles();
    expect(h.vertex).toEqual({ x: 1, y: -1 });
    expect(h.shape).toEqual({ x: 2, y: 1 }); // f(2) = 8 - 8 + 1 = 1 = k + a
    expect(evaluate(e.quadratic, h.shape.x)).toBe(h.shape.y);
  });
});

describe("dragging the vertex", () => {
  it("moves the vertex with the pointer and keeps a", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(0, 0, true)), view);
    expect(e.isGrabbed("vertex")).toBe(true);
    const changed = e.handle(ev("move", ptr(3, 2, true)), view);
    expect(changed).toBe(true);
    const v = vertex(e.quadratic);
    expect(v.x).toBeCloseTo(3, 9);
    expect(v.y).toBeCloseTo(2, 9);
    expect(e.quadratic.a).toBe(1);
  });

  it("keeps the grab offset so the handle does not jump", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(0.3, 0.2, true)), view); // slightly off the handle, still inside the hit radius
    e.handle(ev("move", ptr(1.3, 0.2, true)), view);
    expect(vertex(e.quadratic).x).toBeCloseTo(1, 9);
    expect(vertex(e.quadratic).y).toBeCloseTo(0, 9);
  });

  it("ignores a press far from both handles", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(6, 4, true)), view);
    expect(e.isGrabbed("vertex")).toBe(false);
    expect(e.handle(ev("move", ptr(6, 3, true)), view)).toBe(false);
  });

  it("does not move without the pointer being down", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(0, 0, true)), view);
    expect(e.handle(ev("move", ptr(2, 2, false)), view)).toBe(false);
  });

  it("refuses moves that would push b or c out of range", () => {
    const e = new QuadraticEditor({ a: 5, b: 0, c: 0 });
    e.handle(ev("down", ptr(0, 0, true)), view);
    // Vertex at x = 9 needs b = -90 (limit 30), so the move is refused.
    expect(e.handle(ev("move", ptr(9, 0, true)), view)).toBe(false);
    expect(e.quadratic).toEqual({ a: 5, b: 0, c: 0 });
    // A smaller move is accepted: x = 2 needs b = -20.
    expect(e.handle(ev("move", ptr(2, 0, true)), view)).toBe(true);
    expect(e.quadratic.b).toBeCloseTo(-20, 9);
  });
});

describe("dragging the shape handle", () => {
  it("changes only a, keeping the vertex fixed", () => {
    const e = new QuadraticEditor({ a: 1, b: -2, c: 3 }); // vertex (1, 2)
    const before = vertex(e.quadratic);
    e.handle(ev("down", ptr(2, 3, true)), view); // shape handle at (2, 3)
    expect(e.isGrabbed("shape")).toBe(true);
    e.handle(ev("move", ptr(2, 4, true)), view); // up one unit: a becomes 2
    expect(e.quadratic.a).toBeCloseTo(2, 9);
    const after = vertex(e.quadratic);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it("flips the parabola when dragged below the vertex", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(1, 1, true)), view);
    e.handle(ev("move", ptr(1, -1, true)), view);
    expect(e.quadratic.a).toBeCloseTo(-1, 9);
  });

  it("never lets a reach zero", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(1, 1, true)), view);
    e.handle(ev("move", ptr(1, 0, true)), view); // exactly on the vertex height: a would be 0
    expect(Math.abs(e.quadratic.a)).toBeGreaterThanOrEqual(0.1);
  });

  it("clamps a to its range", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(1, 1, true)), view);
    e.handle(ev("move", ptr(1, 4.9, true)), view);
    expect(e.quadratic.a).toBeLessThanOrEqual(LIMITS.a.max);
  });
});

describe("pointer lifecycle", () => {
  it("keeps the new function after release", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(0, 0, true)), view);
    e.handle(ev("move", ptr(2, 1, true)), view);
    e.handle(ev("up", ptr(2, 1, false)), view);
    expect(e.isGrabbed("vertex")).toBe(false);
    expect(vertex(e.quadratic).x).toBeCloseTo(2, 9);
  });

  it("restores the original function on cancel", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(0, 0, true)), view);
    e.handle(ev("move", ptr(3, 3, true)), view);
    expect(e.handle(ev("cancel", ptr(3, 3, false)), view)).toBe(true);
    expect(e.quadratic).toEqual({ a: 1, b: 0, c: 0 });
    expect(e.isGrabbed("vertex")).toBe(false);
  });

  it("releases on leave", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(0, 0, true)), view);
    e.handle(ev("leave", ptr(0, 0, false)), view);
    expect(e.isGrabbed("vertex")).toBe(false);
  });

  it("lets two pointers hold different handles, but not the same one", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(0, 0, true, "one")), view);
    e.handle(ev("down", ptr(0, 0, true, "two")), view); // vertex already held; shape too far
    expect(e.isGrabbed("shape")).toBe(false);
    e.handle(ev("down", ptr(1, 1, true, "two")), view);
    expect(e.isGrabbed("shape")).toBe(true);
  });

  it("picks the nearer handle when both are in reach", () => {
    const e = new QuadraticEditor({ a: 0.1, b: 0, c: 0 }); // shape handle at (1, 0.1), vertex at (0, 0)
    e.handle(ev("down", ptr(0.9, 0.1, true)), view);
    expect(e.isGrabbed("shape")).toBe(true);
    expect(e.isGrabbed("vertex")).toBe(false);
  });
});

describe("hitTest and holds", () => {
  it("finds the handle within the radius and nothing outside it", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 }); // vertex (0, 0), shape (1, 1)
    const at = (x: number, y: number) => view.worldToPixel(x, y);
    const near = at(0.5, 0);
    expect(e.hitTest(near.px, near.py, view, 30)).toBe("vertex"); // 20 px from the vertex, 22 from the shape handle
    const far = at(6, 4);
    expect(e.hitTest(far.px, far.py, view, 30)).toBeNull();
  });

  it("a bigger radius reaches farther", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    const p = view.worldToPixel(0, 1.5); // 60 px above the vertex
    expect(e.hitTest(p.px, p.py, view, 26)).toBeNull();
    expect(e.hitTest(p.px, p.py, view, 70)).not.toBeNull();
  });

  it("skips held handles unless asked", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.handle(ev("down", ptr(0, 0, true)), view);
    const p = view.worldToPixel(0, 0);
    expect(e.hitTest(p.px, p.py, view, 5)).toBeNull();
    expect(e.hitTest(p.px, p.py, view, 5, true)).toBe("vertex");
  });

  it("reports which pointer holds a handle", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    expect(e.holds("p")).toBe(false);
    e.handle(ev("down", ptr(0, 0, true)), view);
    expect(e.holds("p")).toBe(true);
    e.handle(ev("up", ptr(0, 0, false)), view);
    expect(e.holds("p")).toBe(false);
  });

  it("works with a panned and zoomed viewport", () => {
    const shifted = new Viewport(800, 400, 5, 3, 2); // 80 px per unit
    const e = new QuadraticEditor({ a: 1, b: -6, c: 11 }); // vertex (3, 2): the view center
    const mid = shifted.worldToPixel(3, 2);
    expect(mid).toEqual({ px: 400, py: 200 });
    expect(e.hitTest(mid.px, mid.py, shifted, 10)).toBe("vertex");
  });
});

describe("setCoefficient", () => {
  it("clamps values and ignores non-finite input", () => {
    const e = new QuadraticEditor({ a: 1, b: 0, c: 0 });
    e.setCoefficient("b", 99);
    e.setCoefficient("c", -99);
    e.setCoefficient("a", 0);
    expect(e.quadratic).toEqual({ a: 0.1, b: LIMITS.b.max, c: LIMITS.c.min });
    e.setCoefficient("b", Number.NaN);
    expect(e.quadratic.b).toBe(LIMITS.b.max);
  });
});
