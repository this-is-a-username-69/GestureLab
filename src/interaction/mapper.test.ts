import { describe, it, expect } from "vitest";
import { CoordinateMapper } from "./mapper";

const FULL = { left: 0, top: 0, right: 1, bottom: 1 };

describe("CoordinateMapper", () => {
  it("mirrors horizontally by default so the cursor follows the hand", () => {
    const mapper = new CoordinateMapper({ region: FULL });
    // A hand at the left of the raw image is at the user's right.
    expect(mapper.map({ x: 0.1, y: 0.4 })).toEqual({ x: 0.9, y: 0.4 });
  });

  it("does not flip when mirroring is off", () => {
    const mapper = new CoordinateMapper({ mirror: false, region: FULL });
    expect(mapper.map({ x: 0.1, y: 0.4 })).toEqual({ x: 0.1, y: 0.4 });
  });

  it("stretches the active region over the whole view", () => {
    const mapper = new CoordinateMapper({
      mirror: false,
      region: { left: 0.2, top: 0.1, right: 0.8, bottom: 0.9 },
    });
    expect(mapper.map({ x: 0.2, y: 0.1 })).toEqual({ x: 0, y: 0 });
    expect(mapper.map({ x: 0.8, y: 0.9 })).toEqual({ x: 1, y: 1 });
    const middle = mapper.map({ x: 0.5, y: 0.5 });
    expect(middle.x).toBeCloseTo(0.5, 12);
    expect(middle.y).toBeCloseTo(0.5, 12);
  });

  it("clamps points outside the region", () => {
    const mapper = new CoordinateMapper({
      mirror: false,
      region: { left: 0.2, top: 0.2, right: 0.8, bottom: 0.8 },
    });
    expect(mapper.map({ x: 0.0, y: 1.0 })).toEqual({ x: 0, y: 1 });
    expect(mapper.map({ x: 5, y: -5 })).toEqual({ x: 1, y: 0 });
  });

  it("mirrors inside the region, not around the image center", () => {
    const mapper = new CoordinateMapper({
      mirror: true,
      region: { left: 0.2, top: 0, right: 0.6, bottom: 1 },
    });
    // Left edge of the region becomes the right edge of the view.
    expect(mapper.map({ x: 0.2, y: 0.5 }).x).toBe(1);
    expect(mapper.map({ x: 0.6, y: 0.5 }).x).toBe(0);
  });

  it("returns a safe center for non-finite input", () => {
    const mapper = new CoordinateMapper();
    expect(mapper.map({ x: Number.NaN, y: Number.POSITIVE_INFINITY })).toEqual({ x: 0.5, y: 0.5 });
  });

  it("can be reconfigured", () => {
    const mapper = new CoordinateMapper({ region: FULL });
    mapper.setConfig({ mirror: false });
    expect(mapper.map({ x: 0.25, y: 0.25 })).toEqual({ x: 0.25, y: 0.25 });
  });

  it("rejects invalid regions", () => {
    expect(() => new CoordinateMapper({ region: { left: 0.5, top: 0, right: 0.5, bottom: 1 } })).toThrow(RangeError);
    expect(() => new CoordinateMapper({ region: { left: -0.1, top: 0, right: 1, bottom: 1 } })).toThrow(RangeError);
    expect(() => new CoordinateMapper({ region: { left: 0, top: 0, right: 1, bottom: 1.2 } })).toThrow(RangeError);
    const mapper = new CoordinateMapper();
    expect(() => mapper.setConfig({ region: { left: 0.9, top: 0, right: 0.1, bottom: 1 } })).toThrow(RangeError);
  });
});