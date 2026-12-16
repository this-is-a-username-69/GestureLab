import { describe, it, expect } from "vitest";
import {
  DEFAULT_PARAMS,
  LIMITS,
  positionAt,
  samplePath,
  sanitize,
  solve,
  velocityAt,
  type ProjectileParams,
} from "./projectile";

/** Deterministic pseudo-random numbers so the tests never flake. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function randomParams(random: () => number): ProjectileParams {
  return {
    speed: LIMITS.speed.min + random() * (LIMITS.speed.max - LIMITS.speed.min),
    angle: 1 + random() * 88,
    gravity: LIMITS.gravity.min + random() * (LIMITS.gravity.max - LIMITS.gravity.min),
  };
}

describe("solve: reference case v0 = 20 m/s, 45 degrees, g = 9.81 m/s^2", () => {
  const r = solve({ speed: 20, angle: 45, gravity: 9.81 });

  it("components are v0 cos and v0 sin", () => {
    expect(r.vx).toBeCloseTo(14.1421356, 6);
    expect(r.vy).toBeCloseTo(14.1421356, 6);
  });

  it("range R = v0^2 sin(2 theta) / g = 40.775 m", () => {
    expect(r.range).toBeCloseTo(400 / 9.81, 9);
  });

  it("max height H = v0^2 sin^2(theta) / (2g) = 10.194 m", () => {
    expect(r.maxHeight).toBeCloseTo(200 / (2 * 9.81), 9);
  });

  it("flight time T = 2 v0 sin(theta) / g = 2.883 s, apex at T / 2", () => {
    expect(r.timeOfFlight).toBeCloseTo((2 * 14.1421356237) / 9.81, 9);
    expect(r.timeToApex).toBeCloseTo(r.timeOfFlight / 2, 12);
  });
});

describe("solve: special cases", () => {
  it("straight up: no range, H = v0^2 / 2g, T = 2 v0 / g", () => {
    const r = solve({ speed: 30, angle: 90, gravity: 10 });
    expect(r.vx).toBe(0);
    expect(r.range).toBe(0);
    expect(r.maxHeight).toBeCloseTo(45, 12);
    expect(r.timeOfFlight).toBeCloseTo(6, 12);
  });

  it("horizontal launch from the ground: it does not fly", () => {
    const r = solve({ speed: 30, angle: 0, gravity: 10 });
    expect(r.timeOfFlight).toBe(0);
    expect(r.maxHeight).toBe(0);
    expect(r.range).toBe(0);
  });

  it("moon gravity (1.62) gives a range 6.06 times the earth range at the same launch", () => {
    const earth = solve({ speed: 20, angle: 45, gravity: 9.81 });
    const moon = solve({ speed: 20, angle: 45, gravity: 1.62 });
    expect(moon.range / earth.range).toBeCloseTo(9.81 / 1.62, 9);
  });
});

describe("solve: physical properties over random launches", () => {
  const random = lcg(2024);
  const cases = Array.from({ length: 300 }, () => randomParams(random));

  it("complementary angles reach the same range", () => {
    for (const p of cases) {
      const a = solve(p).range;
      const b = solve({ ...p, angle: 90 - p.angle }).range;
      expect(Math.abs(a - b)).toBeLessThanOrEqual(1e-9 * Math.max(a, 1));
    }
  });

  it("45 degrees gives the longest range: R = v0^2 / g", () => {
    for (const p of cases) {
      const best = solve({ ...p, angle: 45 }).range;
      expect(best).toBeCloseTo((p.speed * p.speed) / p.gravity, 9);
      expect(solve(p).range).toBeLessThanOrEqual(best + 1e-9);
    }
  });

  it("height at the apex time equals the closed-form maximum height", () => {
    for (const p of cases) {
      const r = solve(p);
      expect(positionAt(p, r.timeToApex).y).toBeCloseTo(r.maxHeight, 9);
    }
  });

  it("the projectile is on the ground at launch and at the end of the flight", () => {
    for (const p of cases) {
      const r = solve(p);
      expect(positionAt(p, 0)).toEqual({ x: 0, y: 0 });
      const landing = positionAt(p, r.timeOfFlight);
      expect(Math.abs(landing.y)).toBeLessThanOrEqual(1e-9 * Math.max(r.maxHeight, 1));
      expect(landing.x).toBeCloseTo(r.range, 9);
    }
  });

  it("it stays above the ground in between", () => {
    for (const p of cases.slice(0, 60)) {
      const r = solve(p);
      for (let i = 1; i < 20; i++) {
        expect(positionAt(p, (r.timeOfFlight * i) / 20).y).toBeGreaterThan(0);
      }
    }
  });

  it("every point lies on y = x tan(theta) - g x^2 / (2 v0^2 cos^2(theta))", () => {
    for (const p of cases.slice(0, 100)) {
      const theta = (p.angle * Math.PI) / 180;
      const r = solve(p);
      for (const f of [0.1, 0.35, 0.6, 0.9]) {
        const { x, y } = positionAt(p, r.timeOfFlight * f);
        const expected = x * Math.tan(theta) - (p.gravity * x * x) / (2 * p.speed * p.speed * Math.cos(theta) ** 2);
        expect(Math.abs(y - expected)).toBeLessThanOrEqual(1e-8 * Math.max(r.maxHeight, 1));
      }
    }
  });

  it("mechanical energy per unit mass is conserved: v^2 / 2 + g y = v0^2 / 2", () => {
    for (const p of cases.slice(0, 100)) {
      const r = solve(p);
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        const t = r.timeOfFlight * f;
        const { y } = positionAt(p, t);
        const v = velocityAt(p, t);
        const energy = (v.vx * v.vx + v.vy * v.vy) / 2 + p.gravity * y;
        expect(energy).toBeCloseTo((p.speed * p.speed) / 2, 6);
      }
    }
  });

  it("vertical velocity is zero at the apex and mirrored at landing", () => {
    for (const p of cases.slice(0, 100)) {
      const r = solve(p);
      expect(Math.abs(velocityAt(p, r.timeToApex).vy)).toBeLessThan(1e-9);
      expect(velocityAt(p, r.timeOfFlight).vy).toBeCloseTo(-r.vy, 9);
    }
  });
});

describe("sanitize", () => {
  it("keeps valid values", () => {
    expect(sanitize({ speed: 30, angle: 60, gravity: 5 })).toEqual({ speed: 30, angle: 60, gravity: 5 });
  });

  it("clamps to the limits", () => {
    expect(sanitize({ speed: 999, angle: -10, gravity: 0 })).toEqual({
      speed: LIMITS.speed.max,
      angle: LIMITS.angle.min,
      gravity: LIMITS.gravity.min,
    });
    expect(sanitize({ speed: -5, angle: 200, gravity: 100 })).toEqual({
      speed: LIMITS.speed.min,
      angle: LIMITS.angle.max,
      gravity: LIMITS.gravity.max,
    });
  });

  it("replaces missing and non-finite values with the defaults", () => {
    expect(sanitize({})).toEqual(DEFAULT_PARAMS);
    expect(sanitize({ speed: Number.NaN, angle: Number.POSITIVE_INFINITY })).toEqual(DEFAULT_PARAMS);
  });
});

describe("samplePath", () => {
  it("starts at the origin and ends exactly on the ground at the range", () => {
    const p = { speed: 20, angle: 45, gravity: 9.81 };
    const path = samplePath(p, 50);
    expect(path).toHaveLength(51);
    expect(path[0]).toEqual({ x: 0, y: 0 });
    expect(path[50]).toEqual({ x: solve(p).range, y: 0 });
  });

  it("never goes below the ground and peaks at the max height", () => {
    const p = { speed: 33, angle: 62, gravity: 3.7 };
    const path = samplePath(p, 100);
    expect(Math.min(...path.map((q) => q.y))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...path.map((q) => q.y))).toBeCloseTo(solve(p).maxHeight, 1);
  });
});