import { describe, it, expect } from "vitest";
import { Viewport } from "./viewport";
import { niceStep, niceTicks } from "./ticks";

describe("Viewport", () => {
  const v = new Viewport(800, 400, 10); // 40 px per unit

  it("puts the origin in the center", () => {
    expect(v.worldToPixel(0, 0)).toEqual({ px: 400, py: 200 });
  });

  it("has y pointing up on the graph and down on the screen", () => {
    expect(v.worldToPixel(1, 1)).toEqual({ px: 440, py: 160 });
    expect(v.worldToPixel(-2, -3)).toEqual({ px: 320, py: 320 });
  });

  it("converts back and forth without loss", () => {
    for (const [x, y] of [
      [0, 0],
      [3.5, -2.25],
      [-9.9, 4.9],
    ] as const) {
      const { px, py } = v.worldToPixel(x, y);
      const back = v.pixelToWorld(px, py);
      expect(back.x).toBeCloseTo(x, 12);
      expect(back.y).toBeCloseTo(y, 12);
    }
  });

  it("uses the same scale on both axes (1:1)", () => {
    const a = v.worldToPixel(0, 0);
    const b = v.worldToPixel(1, 0);
    const c = v.worldToPixel(0, 1);
    expect(b.px - a.px).toBe(a.py - c.py);
  });

  it("reports bounds that match the canvas edges", () => {
    expect(v.bounds).toEqual({ xMin: -10, xMax: 10, yMin: -5, yMax: 5 });
  });

  it("converts normalized view coordinates", () => {
    expect(v.normalizedToWorld(0.5, 0.5)).toEqual({ x: 0, y: 0 });
    expect(v.normalizedToWorld(1, 0)).toEqual({ x: 10, y: 5 });
  });

  it("shows the given center in the middle of the canvas", () => {
    const shifted = new Viewport(800, 400, 10, 5, -2);
    expect(shifted.worldToPixel(5, -2)).toEqual({ px: 400, py: 200 });
    expect(shifted.worldToPixel(6, -2)).toEqual({ px: 440, py: 200 });
    expect(shifted.pixelToWorld(400, 200)).toEqual({ x: 5, y: -2 });
    expect(shifted.bounds).toEqual({ xMin: -5, xMax: 15, yMin: -7, yMax: 3 });
  });

  it("round-trips with a shifted center", () => {
    const shifted = new Viewport(640, 480, 7, -3.5, 12);
    const { px, py } = shifted.worldToPixel(2, 9);
    const back = shifted.pixelToWorld(px, py);
    expect(back.x).toBeCloseTo(2, 12);
    expect(back.y).toBeCloseTo(9, 12);
  });
  
  it("rejects invalid sizes", () => {
    expect(() => new Viewport(0, 100)).toThrow(RangeError);
    expect(() => new Viewport(100, -1)).toThrow(RangeError);
    expect(() => new Viewport(100, 100, 0)).toThrow(RangeError);
  });
});

describe("niceStep", () => {
  it("picks 1, 2 or 5 times a power of ten", () => {
    expect(niceStep(1)).toBe(1);
    expect(niceStep(2.5)).toBe(2);
    expect(niceStep(4)).toBe(5);
    expect(niceStep(8)).toBe(10);
    expect(niceStep(0.025)).toBeCloseTo(0.02, 12);
    expect(niceStep(240)).toBe(200);
  });

  it("falls back to 1 for invalid input", () => {
    expect(niceStep(0)).toBe(1);
    expect(niceStep(-3)).toBe(1);
    expect(niceStep(Number.NaN)).toBe(1);
  });
});

describe("niceTicks", () => {
  it("covers -10..10 in steps of 2", () => {
    expect(niceTicks(-10, 10, 8)).toEqual([-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10]);
  });

  it("stays inside the range", () => {
    for (const t of niceTicks(-3.7, 9.2, 6)) {
      expect(t).toBeGreaterThanOrEqual(-3.7);
      expect(t).toBeLessThanOrEqual(9.2);
    }
  });

  it("has no floating point dust on fractional steps", () => {
    expect(niceTicks(0, 0.5, 5)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5]);
  });

  it("never returns negative zero", () => {
    expect(niceTicks(-1, 1, 4).some((t) => Object.is(t, -0))).toBe(false);
  });

  it("returns nothing for an empty or invalid range", () => {
    expect(niceTicks(5, 5)).toEqual([]);
    expect(niceTicks(5, 1)).toEqual([]);
    expect(niceTicks(Number.NaN, 1)).toEqual([]);
  });
});