import { describe, it, expect } from "vitest";
import { DEFAULT_VIEW, GraphView, PanController, ZOOM_LIMITS } from "./graph-view";

function view(width = 800, height = 400): GraphView {
  const g = new GraphView();
  g.resize(width, height);
  return g;
}

describe("GraphView", () => {
  it("has no viewport until it is sized", () => {
    expect(new GraphView().viewport()).toBeNull();
    expect(view().viewport()).not.toBeNull();
  });

  it("starts at the default view with zoom 1", () => {
    const g = view();
    expect(g.snapshot()).toEqual(DEFAULT_VIEW);
    expect(g.zoom).toBe(1);
  });

  it("pans so the content follows the pointer", () => {
    const g = view();
    const before = g.viewport()!.pixelToWorld(300, 100);
    g.panByPixels(40, 20); // drag right and down by 40 and 20 pixels
    const at = g.viewport()!.worldToPixel(before.x, before.y);
    expect(at.px).toBeCloseTo(340, 9);
    expect(at.py).toBeCloseTo(120, 9);
  });

  it("zooms around a pixel, keeping the graph point under it fixed", () => {
    const g = view();
    const anchor = g.viewport()!.pixelToWorld(650, 80);
    g.zoomAt(2, 650, 80);
    expect(g.zoom).toBeCloseTo(2, 12);
    const at = g.viewport()!.worldToPixel(anchor.x, anchor.y);
    expect(at.px).toBeCloseTo(650, 9);
    expect(at.py).toBeCloseTo(80, 9);
  });

  it("zooming at the center keeps the center", () => {
    const g = view();
    g.zoomAt(4, 400, 200);
    expect(g.snapshot().centerX).toBeCloseTo(0, 12);
    expect(g.snapshot().centerY).toBeCloseTo(0, 12);
  });

  it("clamps the zoom range", () => {
    const g = view();
    g.zoomAt(1e6, 400, 200);
    expect(g.snapshot().halfWidthUnits).toBe(ZOOM_LIMITS.minHalfWidth);
    g.zoomAt(1e-6, 400, 200);
    expect(g.snapshot().halfWidthUnits).toBe(ZOOM_LIMITS.maxHalfWidth);
  });

  it("zooming in then out by the same factor returns to the same view", () => {
    const g = view();
    g.zoomAt(1.5, 123, 77);
    g.zoomAt(1 / 1.5, 123, 77);
    expect(g.snapshot().halfWidthUnits).toBeCloseTo(10, 9);
    expect(g.snapshot().centerX).toBeCloseTo(0, 9);
    expect(g.snapshot().centerY).toBeCloseTo(0, 9);
  });

  it("ignores invalid input", () => {
    const g = view();
    g.zoomAt(0, 1, 1);
    g.zoomAt(-2, 1, 1);
    g.zoomAt(Number.NaN, 1, 1);
    g.panByPixels(Number.NaN, 5);
    expect(g.snapshot()).toEqual(DEFAULT_VIEW);
  });

  it("resets and restores", () => {
    const g = view();
    g.zoomAt(3, 10, 10);
    g.panByPixels(50, 50);
    const saved = g.snapshot();
    g.reset();
    expect(g.snapshot()).toEqual(DEFAULT_VIEW);
    g.restore(saved);
    expect(g.snapshot()).toEqual(saved);
  });

  it("keeps the same horizontal range when the canvas is resized", () => {
    const g = view(800, 400);
    g.zoomAt(2, 400, 200);
    g.resize(400, 400);
    expect(g.snapshot().halfWidthUnits).toBeCloseTo(5, 12);
    expect(g.viewport()!.bounds.xMax).toBeCloseTo(5, 12);
  });
});

describe("GraphView options, set and approach", () => {
  it("uses a custom default view for reset and zoom", () => {
    const g = new GraphView({ defaultView: { centerX: 50, centerY: 20, halfWidthUnits: 100 }, maxHalfWidth: 5000 });
    g.resize(800, 400);
    expect(g.snapshot()).toEqual({ centerX: 50, centerY: 20, halfWidthUnits: 100 });
    expect(g.zoom).toBe(1);
    g.zoomAt(2, 400, 200);
    expect(g.zoom).toBeCloseTo(2, 9);
    g.reset();
    expect(g.snapshot()).toEqual({ centerX: 50, centerY: 20, halfWidthUnits: 100 });
  });

  it("allows larger ranges when configured", () => {
    const g = new GraphView({ maxHalfWidth: 5000, centerLimit: 1e6 });
    g.resize(800, 400);
    g.set({ centerX: 5000, centerY: 100, halfWidthUnits: 3000 });
    expect(g.snapshot()).toEqual({ centerX: 5000, centerY: 100, halfWidthUnits: 3000 });
  });

  it("set() clamps to the allowed range and ignores invalid values", () => {
    const g = view();
    g.set({ centerX: 1e9, centerY: -1e9, halfWidthUnits: 1e9 });
    expect(g.snapshot()).toEqual({ centerX: 1000, centerY: -1000, halfWidthUnits: ZOOM_LIMITS.maxHalfWidth });
    g.set({ centerX: Number.NaN, centerY: 0, halfWidthUnits: 5 });
    expect(g.snapshot().halfWidthUnits).toBe(ZOOM_LIMITS.maxHalfWidth);
  });

  it("approach() moves part of the way and converges", () => {
    const g = view();
    const target = { centerX: 10, centerY: -4, halfWidthUnits: 40 };
    g.approach(target, 0.5);
    const half = g.snapshot();
    expect(half.centerX).toBeCloseTo(5, 9);
    expect(half.centerY).toBeCloseTo(-2, 9);
    expect(half.halfWidthUnits).toBeCloseTo(20, 9); // geometric: sqrt(10 * 40)
    for (let i = 0; i < 60; i++) g.approach(target, 0.3);
    expect(g.snapshot().centerX).toBeCloseTo(10, 6);
    expect(g.snapshot().halfWidthUnits).toBeCloseTo(40, 6);
  });

  it("approach() with fraction 0 stays put and 1 jumps", () => {
    const g = view();
    g.approach({ centerX: 3, centerY: 3, halfWidthUnits: 20 }, 0);
    expect(g.snapshot()).toEqual(DEFAULT_VIEW);
    g.approach({ centerX: 3, centerY: 3, halfWidthUnits: 20 }, 1);
    expect(g.snapshot()).toEqual({ centerX: 3, centerY: 3, halfWidthUnits: 20 });
  });
});

describe("PanController", () => {
  it("pans with one pointer", () => {
    const g = view();
    const pan = new PanController(g);
    pan.start("a", 100, 100);
    pan.move("a", 140, 100);
    expect(g.snapshot().centerX).toBeCloseTo(-1, 9); // 40 px = 1 unit at 40 px per unit
  });
  
  it("reports whether anything is panning", () => {
  const pan = new PanController(view());
  expect(pan.active).toBe(false);
  pan.start("a", 1, 1);
  expect(pan.active).toBe(true);
  pan.end("a");
  expect(pan.active).toBe(false);
  });

  it("does nothing for a pointer that did not start", () => {
    const g = view();
    new PanController(g).move("ghost", 10, 10);
    expect(g.snapshot()).toEqual(DEFAULT_VIEW);
  });

  it("zooms with two pointers: doubling their distance zooms in 2x", () => {
    const g = view();
    const pan = new PanController(g);
    pan.start("a", 300, 200);
    pan.start("b", 500, 200);
    pan.move("b", 700, 200); // distance 200 -> 400
    expect(g.zoom).toBeCloseTo(2, 9);
  });

  it("keeps the point between two pointers fixed while zooming", () => {
    const g = view();
    const anchor = g.viewport()!.pixelToWorld(400, 200);
    const pan = new PanController(g);
    pan.start("a", 300, 200);
    pan.start("b", 500, 200);
    pan.move("a", 200, 200);
    pan.move("b", 600, 200); // spread symmetrically around (400, 200)
    const at = g.viewport()!.worldToPixel(anchor.x, anchor.y);
    expect(at.px).toBeCloseTo(400, 6);
    expect(at.py).toBeCloseTo(200, 6);
    expect(g.zoom).toBeGreaterThan(1);
  });

  it("moves the view when two pointers translate together", () => {
    const g = view();
    const pan = new PanController(g);
    pan.start("a", 300, 200);
    pan.start("b", 500, 200);
    pan.move("a", 340, 200);
    pan.move("b", 540, 200);
    expect(g.zoom).toBeCloseTo(1, 9);
    expect(g.snapshot().centerX).toBeCloseTo(-1, 9);
  });

  it("continues panning with the remaining pointer after one is released", () => {
    const g = view();
    const pan = new PanController(g);
    pan.start("a", 300, 200);
    pan.start("b", 500, 200);
    pan.end("a");
    pan.move("b", 540, 200);
    expect(g.snapshot().centerX).toBeCloseTo(-1, 9);
  });

  it("ignores a third pointer", () => {
    const g = view();
    const pan = new PanController(g);
    pan.start("a", 100, 100);
    pan.start("b", 200, 100);
    pan.start("c", 300, 100);
    pan.move("c", 400, 100);
    expect(g.snapshot()).toEqual(DEFAULT_VIEW);
  });

  it("cancel restores the view from before the gesture", () => {
    const g = view();
    const pan = new PanController(g);
    pan.start("a", 100, 100);
    pan.move("a", 300, 250);
    expect(g.snapshot()).not.toEqual(DEFAULT_VIEW);
    pan.cancel("a");
    expect(g.snapshot()).toEqual(DEFAULT_VIEW);
    expect(pan.has("a")).toBe(false);
  });

  it("end keeps the new view", () => {
    const g = view();
    const pan = new PanController(g);
    pan.start("a", 100, 100);
    pan.move("a", 140, 100);
    pan.end("a");
    expect(g.snapshot().centerX).toBeCloseTo(-1, 9);
    pan.move("a", 500, 500); // no longer panning
    expect(g.snapshot().centerX).toBeCloseTo(-1, 9);
  });
});