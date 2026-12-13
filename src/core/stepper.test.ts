import { describe, it, expect } from "vitest";
import { FixedStepper } from "./stepper";

describe("FixedStepper", () => {
  it("runs one step per step interval", () => {
    const s = new FixedStepper(10);
    expect([s.advance(10), s.advance(10), s.advance(10)]).toEqual([1, 1, 1]);
  });

  it("carries the remainder to the next frame", () => {
    const s = new FixedStepper(10);
    expect(s.advance(25)).toBe(2); // 5 left over
    expect(s.advance(5)).toBe(1);
  });

  it("runs no step for a short frame and accumulates", () => {
    const s = new FixedStepper(10);
    expect(s.advance(4)).toBe(0);
    expect(s.advance(4)).toBe(0);
    expect(s.advance(4)).toBe(1);
  });

  it("keeps total simulated time equal to real time on a slow display", () => {
    const s = new FixedStepper(10);
    let steps = 0;
    for (let i = 0; i < 100; i++) steps += s.advance(33); // 3300 ms in total
    expect(steps).toBe(330);
  });

  it("drops the backlog after a long stall instead of replaying it", () => {
    const s = new FixedStepper(10, 5);
    expect(s.advance(10_000)).toBe(5);
    expect(s.advance(10)).toBe(1); // no leftover debt
  });

  it("ignores invalid frame times", () => {
    const s = new FixedStepper(10);
    expect(s.advance(-5)).toBe(0);
    expect(s.advance(Number.NaN)).toBe(0);
    expect(s.advance(Number.POSITIVE_INFINITY)).toBe(0);
    expect(s.advance(10)).toBe(1);
  });

  it("reset() clears accumulated time", () => {
    const s = new FixedStepper(10);
    s.advance(9);
    s.reset();
    expect(s.advance(9)).toBe(0);
  });

  it("rejects invalid configuration", () => {
    expect(() => new FixedStepper(0)).toThrow(RangeError);
    expect(() => new FixedStepper(10, 0)).toThrow(RangeError);
  });
});
