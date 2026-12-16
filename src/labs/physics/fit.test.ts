import { describe, it, expect } from "vitest";
import { fitView, trajectoryBounds } from "./fit";
import { Viewport } from "../../rendering/graph/viewport";
import { solve } from "./projectile";

const margins = { left: 60, right: 40, top: 70, bottom: 50 };

function viewFor(width: number, height: number, state: NonNullable<ReturnType<typeof fitView>>): Viewport {
  return new Viewport(width, height, state.halfWidthUnits, state.centerX, state.centerY);
}

describe("trajectoryBounds", () => {
  it("covers the launch point, the apex and the landing point", () => {
    const r = solve({ speed: 30, angle: 50, gravity: 9.81 });
    const b = trajectoryBounds(r);
    expect(b).toEqual({ xMin: 0, xMax: r.range, yMin: 0, yMax: r.maxHeight });
  });

  it("has a minimum size so tiny flights do not zoom in absurdly", () => {
    expect(trajectoryBounds({ range: 0, maxHeight: 0 })).toEqual({ xMin: 0, xMax: 20, yMin: 0, yMax: 10 });
  });
});

describe("fitView", () => {
  it("keeps all corners of the bounds inside the margins", () => {
    for (const [w, h] of [
      [800, 400],
      [500, 700],
      [1200, 300],
    ] as const) {
      const bounds = trajectoryBounds(solve({ speed: 40, angle: 60, gravity: 3.7 }));
      const state = fitView(bounds, w, h, margins)!;
      const view = viewFor(w, h, state);
      for (const [x, y] of [
        [bounds.xMin, bounds.yMin],
        [bounds.xMax, bounds.yMin],
        [bounds.xMin, bounds.yMax],
        [bounds.xMax, bounds.yMax],
      ] as const) {
        const { px, py } = view.worldToPixel(x, y);
        expect(px).toBeGreaterThanOrEqual(margins.left - 1e-6);
        expect(px).toBeLessThanOrEqual(w - margins.right + 1e-6);
        expect(py).toBeGreaterThanOrEqual(margins.top - 1e-6);
        expect(py).toBeLessThanOrEqual(h - margins.bottom + 1e-6);
      }
    }
  });

  it("touches the margin on the limiting side (the fit is tight)", () => {
    const bounds = { xMin: 0, xMax: 100, yMin: 0, yMax: 10 }; // wide: limited by width
    const state = fitView(bounds, 800, 600, margins)!;
    const view = viewFor(800, 600, state);
    expect(view.worldToPixel(0, 0).px).toBeCloseTo(margins.left, 6);
    expect(view.worldToPixel(100, 0).px).toBeCloseTo(800 - margins.right, 6);
  });

  it("uses the same scale on both axes", () => {
    const state = fitView({ xMin: 0, xMax: 50, yMin: 0, yMax: 40 }, 800, 400, margins)!;
    const view = viewFor(800, 400, state);
    const a = view.worldToPixel(0, 0);
    const dx = view.worldToPixel(1, 0).px - a.px;
    const dy = a.py - view.worldToPixel(0, 1).py;
    expect(dx).toBeCloseTo(dy, 9);
  });

  it("returns null when there is no room", () => {
    expect(fitView({ xMin: 0, xMax: 10, yMin: 0, yMax: 10 }, 80, 400, margins)).toBeNull();
    expect(fitView({ xMin: 0, xMax: 0, yMin: 0, yMax: 10 }, 800, 400, margins)).toBeNull();
  });
});
