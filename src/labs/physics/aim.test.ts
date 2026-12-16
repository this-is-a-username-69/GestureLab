import { describe, it, expect } from "vitest";
import { aimFromPixel, aimTip, PX_PER_MPS } from "./aim";
import { LIMITS } from "./projectile";

const origin = { px: 100, py: 300 };

describe("aimTip", () => {
  it("points right for 0 degrees and up for 90", () => {
    expect(aimTip(origin, { speed: 10, angle: 0 })).toEqual({ px: 100 + 10 * PX_PER_MPS, py: 300 });
    const up = aimTip(origin, { speed: 10, angle: 90 });
    expect(up.px).toBeCloseTo(100, 9);
    expect(up.py).toBeCloseTo(300 - 10 * PX_PER_MPS, 9);
  });

  it("is up and to the right for 45 degrees", () => {
    const tip = aimTip(origin, { speed: 20, angle: 45 });
    expect(tip.px).toBeGreaterThan(100);
    expect(tip.py).toBeLessThan(300);
    expect(tip.px - 100).toBeCloseTo(300 - tip.py, 9);
  });
});

describe("aimFromPixel", () => {
  it("inverts aimTip inside the allowed range", () => {
    for (const [speed, angle] of [
      [10, 30],
      [25, 45],
      [40, 80],
      [5, 5],
    ] as const) {
      const back = aimFromPixel(origin, aimTip(origin, { speed, angle }));
      expect(back.speed).toBeCloseTo(speed, 9);
      expect(back.angle).toBeCloseTo(angle, 9);
    }
  });

  it("clamps the angle to 0..90 degrees", () => {
    expect(aimFromPixel(origin, { px: 300, py: 400 }).angle).toBe(0); // below the ground
    expect(aimFromPixel(origin, { px: 0, py: 200 }).angle).toBe(90); // left of the launcher, above it
    expect(aimFromPixel(origin, { px: 100, py: 100 }).angle).toBe(90); // straight up
  });

  it("clamps the speed to its range", () => {
    expect(aimFromPixel(origin, { px: 100.5, py: 300 }).speed).toBe(LIMITS.speed.min);
    expect(aimFromPixel(origin, { px: 5000, py: 300 }).speed).toBe(LIMITS.speed.max);
  });

  it("is a 45 degree aim for a pointer up and to the right at equal distances", () => {
    const aim = aimFromPixel(origin, { px: 200, py: 200 });
    expect(aim.angle).toBeCloseTo(45, 9);
    expect(aim.speed).toBeCloseTo(Math.hypot(100, 100) / PX_PER_MPS, 9);
  });
});