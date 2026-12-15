import { describe, it, expect } from "vitest";
import { discriminant, evaluate, fromVertexForm, roots, toVertexForm, vertex, type Quadratic } from "./quadratic";

/** Deterministic pseudo-random numbers so the tests never flake. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("evaluate", () => {
  it("matches hand calculations", () => {
    expect(evaluate({ a: 1, b: -5, c: 6 }, 0)).toBe(6);
    expect(evaluate({ a: 1, b: -5, c: 6 }, 2)).toBe(0);
    expect(evaluate({ a: 2, b: 3, c: -1 }, 2)).toBe(13);
    expect(evaluate({ a: -0.5, b: 0, c: 4 }, 4)).toBe(-4);
  });
});

describe("vertex", () => {
  it("2x^2 - 4x + 1 has its vertex at (1, -1)", () => {
    expect(vertex({ a: 2, b: -4, c: 1 })).toEqual({ x: 1, y: -1 });
  });

  it("x^2 has its vertex at the origin; -x^2 + 4 at (0, 4)", () => {
    expect(vertex({ a: 1, b: 0, c: 0 })).toEqual({ x: 0, y: 0 });
    expect(vertex({ a: -1, b: 0, c: 4 })).toEqual({ x: 0, y: 4 });
  });

  it("is a minimum for a > 0 and a maximum for a < 0", () => {
    for (const a of [0.5, 2, -0.5, -2]) {
      const q = { a, b: 1.3, c: -0.7 };
      const v = vertex(q);
      for (const dx of [-0.5, 0.5]) {
        const neighbour = evaluate(q, v.x + dx);
        if (a > 0) expect(neighbour).toBeGreaterThan(v.y);
        else expect(neighbour).toBeLessThan(v.y);
      }
    }
  });
});

describe("vertex form", () => {
  it("round-trips through standard form", () => {
    const q = { a: -1.5, b: 3, c: 0.25 };
    const back = fromVertexForm(toVertexForm(q));
    expect(back.a).toBeCloseTo(q.a, 12);
    expect(back.b).toBeCloseTo(q.b, 12);
    expect(back.c).toBeCloseTo(q.c, 12);
  });

  it("expands a(x - h)^2 + k correctly", () => {
    // 2(x - 3)^2 + 1 = 2x^2 - 12x + 19
    expect(fromVertexForm({ a: 2, h: 3, k: 1 })).toEqual({ a: 2, b: -12, c: 19 });
  });
});

describe("discriminant", () => {
  it("b^2 - 4ac", () => {
    expect(discriminant({ a: 1, b: -5, c: 6 })).toBe(1);
    expect(discriminant({ a: 1, b: 0, c: 1 })).toBe(-4);
    expect(discriminant({ a: 1, b: 2, c: 1 })).toBe(0);
  });
});

describe("roots", () => {
  it("finds two roots in ascending order", () => {
    expect(roots({ a: 1, b: -5, c: 6 })).toEqual([2, 3]);
    expect(roots({ a: -1, b: 5, c: -6 })).toEqual([2, 3]);
    expect(roots({ a: 1, b: 0, c: -4 })).toEqual([-2, 2]);
  });

  it("finds none when the discriminant is negative", () => {
    expect(roots({ a: 1, b: 0, c: 1 })).toEqual([]);
    expect(roots({ a: -2, b: 1, c: -3 })).toEqual([]);
  });

  it("finds a single double root when the discriminant is zero", () => {
    expect(roots({ a: 1, b: -2, c: 1 })).toEqual([1]);
    expect(roots({ a: 4, b: 4, c: 1 })).toEqual([-0.5]);
  });

  it("treats rounding noise in the discriminant as a double root", () => {
    // 0.1 x^2 + 0.2 x + 0.1: the discriminant evaluates to a tiny nonzero value.
    expect(roots({ a: 0.1, b: 0.2, c: 0.1 })).toHaveLength(1);
  });

  it("handles a root at zero", () => {
    expect(roots({ a: 1, b: -3, c: 0 })).toEqual([0, 3]);
    expect(roots({ a: 2, b: 0, c: 0 })).toEqual([0]);
  });

  it("keeps the small root accurate when b^2 is much larger than 4ac", () => {
    // x^2 - 1e8 x + 1 = 0: roots near 1e-8 and 1e8. The naive formula loses the small one.
    const [small, large] = roots({ a: 1, b: -1e8, c: 1 });
    expect(small).toBeCloseTo(1e-8, 20);
    expect(Math.abs((small as number) - 1e-8) / 1e-8).toBeLessThan(1e-9);
    expect(large).toBeCloseTo(1e8, 0);
  });

  it("every root satisfies f(x) = 0 for random quadratics", () => {
    const random = lcg(7);
    for (let i = 0; i < 500; i++) {
      const q: Quadratic = {
        a: (random() - 0.5) * 10 || 1,
        b: (random() - 0.5) * 60,
        c: (random() - 0.5) * 60,
      };
      for (const x of roots(q)) {
        const magnitude = Math.abs(q.a) * x * x + Math.abs(q.b) * Math.abs(x) + Math.abs(q.c);
        expect(Math.abs(evaluate(q, x))).toBeLessThanOrEqual(1e-9 * Math.max(magnitude, 1));
      }
    }
  });

  it("agrees with the discriminant on how many roots exist", () => {
    const random = lcg(11);
    for (let i = 0; i < 300; i++) {
      const q = { a: (random() - 0.5) * 8 || 1, b: (random() - 0.5) * 20, c: (random() - 0.5) * 20 };
      const d = discriminant(q);
      const n = roots(q).length;
      if (d > 1e-6) expect(n).toBe(2);
      if (d < -1e-6) expect(n).toBe(0);
    }
  });
});