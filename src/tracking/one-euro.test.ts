import { describe, it, expect } from "vitest";
import { OneEuroFilter, DEFAULT_ONE_EURO } from "./one-euro";

/** Small deterministic random generator so the tests never flake. */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function std(values: number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
}

const STEP_MS = 50; // 20 Hz

describe("OneEuroFilter", () => {
  it("returns the first sample unchanged", () => {
    expect(new OneEuroFilter().filter(0.42, 0)).toBe(0.42);
  });

  it("keeps a constant signal constant", () => {
    const filter = new OneEuroFilter();
    for (let i = 0; i < 50; i++) {
      expect(filter.filter(0.7, i * STEP_MS)).toBeCloseTo(0.7, 12);
    }
  });

  it("removes jitter from a still signal", () => {
    const random = lcg(42);
    const filter = new OneEuroFilter();
    const input: number[] = [];
    const output: number[] = [];
    for (let i = 0; i < 300; i++) {
      const value = 0.5 + (random() - 0.5) * 0.02;
      input.push(value);
      output.push(filter.filter(value, i * STEP_MS));
    }
    // Skip the warm-up; the measured ratio is about 0.39.
    expect(std(output.slice(50)) / std(input.slice(50))).toBeLessThan(0.5);
  });

  it("follows a large jump quickly without overshooting", () => {
    const filter = new OneEuroFilter();
    for (let i = 0; i < 10; i++) filter.filter(0, i * STEP_MS);
    let previous = 0;
    const outputs: number[] = [];
    for (let i = 10; i < 20; i++) {
      const out = filter.filter(1, i * STEP_MS);
      expect(out).toBeGreaterThanOrEqual(previous);
      expect(out).toBeLessThanOrEqual(1);
      outputs.push(out);
      previous = out;
    }
    expect(outputs[0]).toBeGreaterThan(0.5); // reacts within one sample
    expect(outputs[3]).toBeGreaterThan(0.95); // settles within a few samples
  });

  it("lags far less than a fixed low-pass filter on fast motion", () => {
    const lagAfterRamp = (beta: number): number => {
      const filter = new OneEuroFilter({ minCutoff: 1, beta, dCutoff: 1 });
      let input = 0;
      let output = 0;
      for (let i = 0; i < 60; i++) {
        input = i * 0.05; // 1 unit per second
        output = filter.filter(input, i * STEP_MS);
      }
      return input - output;
    };
    const fixed = lagAfterRamp(0); // about 0.16 (a 160 ms delay)
    const adaptive = lagAfterRamp(DEFAULT_ONE_EURO.beta); // about 0.02
    expect(adaptive).toBeLessThan(fixed / 4);
  });

  it("ignores duplicate and out-of-order timestamps", () => {
    const filter = new OneEuroFilter();
    filter.filter(0, 0);
    const a = filter.filter(1, 100);
    expect(filter.filter(5, 100)).toBe(a);
    expect(filter.filter(5, 50)).toBe(a);
    // Still works afterwards.
    expect(filter.filter(1, 200)).toBeGreaterThanOrEqual(a);
  });

  it("is not poisoned by non-finite values", () => {
    const filter = new OneEuroFilter();
    filter.filter(0.5, 0);
    const kept = filter.filter(Number.NaN, 50);
    expect(kept).toBe(0.5);
    expect(Number.isFinite(filter.filter(0.6, 100))).toBe(true);
  });

  it("starts fresh after reset()", () => {
    const filter = new OneEuroFilter();
    filter.filter(0, 0);
    filter.filter(1, 50);
    filter.reset();
    expect(filter.filter(0.3, 100)).toBe(0.3);
  });

  it("rejects invalid configs", () => {
    expect(() => new OneEuroFilter({ minCutoff: 0, beta: 1, dCutoff: 1 })).toThrow(RangeError);
    expect(() => new OneEuroFilter({ minCutoff: 1, beta: -1, dCutoff: 1 })).toThrow(RangeError);
    expect(() => new OneEuroFilter({ minCutoff: 1, beta: 1, dCutoff: 0 })).toThrow(RangeError);
  });
});