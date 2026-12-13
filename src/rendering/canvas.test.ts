import { describe, it, expect } from "vitest";
import { computeCanvasSize } from "./canvas";

describe("computeCanvasSize", () => {
  it("uses the device pixel ratio", () => {
    expect(computeCanvasSize(800, 600, 1.5)).toEqual({
      cssWidth: 800,
      cssHeight: 600,
      pixelWidth: 1200,
      pixelHeight: 900,
      scale: 1.5,
    });
  });

  it("caps the scale to protect weak GPUs", () => {
    expect(computeCanvasSize(800, 600, 3).pixelWidth).toBe(1600);
    expect(computeCanvasSize(800, 600, 3, 1).pixelWidth).toBe(800);
  });

  it("never goes below a scale of 1", () => {
    expect(computeCanvasSize(800, 600, 0.5).scale).toBe(1);
  });

  it("treats a bad ratio as 1", () => {
    expect(computeCanvasSize(100, 100, Number.NaN).scale).toBe(1);
    expect(computeCanvasSize(100, 100, -2).scale).toBe(1);
  });

  it("rounds to whole device pixels and keeps at least one", () => {
    expect(computeCanvasSize(100.4, 50.4, 1.25).pixelWidth).toBe(126);
    expect(computeCanvasSize(0.2, 0.2, 1).pixelWidth).toBe(1);
  });

  it("returns an empty canvas for non-positive or invalid sizes", () => {
    expect(computeCanvasSize(0, 100, 1).pixelWidth).toBe(0);
    expect(computeCanvasSize(-5, 100, 1).pixelHeight).toBe(0);
    expect(computeCanvasSize(Number.NaN, 100, 1).pixelWidth).toBe(0);
  });
});