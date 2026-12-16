import { describe, it, expect } from "vitest";
import { FlightSim } from "./flight";
import { positionAt, solve } from "./projectile";

const params = { speed: 20, angle: 45, gravity: 9.81 };
const DT = 1 / 60;

function flyUntilLanded(sim: FlightSim): number {
  let steps = 0;
  while (sim.state && !sim.state.landed && steps < 100000) {
    sim.step(DT);
    steps++;
  }
  return steps;
}

describe("FlightSim", () => {
  it("has no flight before the first launch", () => {
    expect(new FlightSim().state).toBeNull();
    new FlightSim().step(DT); // harmless
  });

  it("starts on the ground at t = 0 with the launch velocity", () => {
    const sim = new FlightSim();
    sim.launch(params);
    const s = sim.state;
    expect(s).toMatchObject({ t: 0, x: 0, y: 0, landed: false });
    expect(s?.vx).toBeCloseTo(solve(params).vx, 12);
    expect(s?.vy).toBeCloseTo(solve(params).vy, 12);
  });

  it("follows the exact trajectory while in flight", () => {
    const sim = new FlightSim();
    sim.launch(params);
    for (let i = 0; i < 60; i++) sim.step(DT); // one second
    const s = sim.state!;
    const expected = positionAt(params, s.t);
    expect(s.t).toBeCloseTo(1, 9);
    expect(s.x).toBeCloseTo(expected.x, 12);
    expect(s.y).toBeCloseTo(expected.y, 12);
    expect(s.landed).toBe(false);
  });

  it("lands exactly at the range, on the ground, at the flight time", () => {
    const sim = new FlightSim();
    sim.launch(params);
    flyUntilLanded(sim);
    const s = sim.state!;
    const r = solve(params);
    expect(s.landed).toBe(true);
    expect(s.t).toBe(r.timeOfFlight);
    expect(s.x).toBe(r.range);
    expect(s.y).toBe(0);
    expect(s.vy).toBeCloseTo(-r.vy, 9);
  });

  it("takes the right number of fixed steps to land", () => {
    const sim = new FlightSim();
    sim.launch(params);
    const steps = flyUntilLanded(sim);
    expect(steps).toBe(Math.ceil(solve(params).timeOfFlight / DT));
  });

  it("never goes below the ground", () => {
    const sim = new FlightSim();
    sim.launch({ speed: 12, angle: 33, gravity: 3.7 });
    while (!sim.state!.landed) {
      sim.step(DT);
      expect(sim.state!.y).toBeGreaterThanOrEqual(0);
    }
  });

  it("does not move after landing", () => {
    const sim = new FlightSim();
    sim.launch(params);
    flyUntilLanded(sim);
    const before = sim.state;
    sim.step(1);
    expect(sim.state).toEqual(before);
  });

  it("a flight is not affected by later parameter changes", () => {
    const sim = new FlightSim();
    const launchParams = { ...params };
    sim.launch(launchParams);
    launchParams.speed = 50; // changing the object the caller kept
    sim.step(DT);
    expect(sim.state?.params.speed).toBe(20);
  });

  it("a horizontal launch from the ground lands immediately", () => {
    const sim = new FlightSim();
    sim.launch({ speed: 20, angle: 0, gravity: 9.81 });
    sim.step(DT);
    expect(sim.state).toMatchObject({ landed: true, x: 0, y: 0 });
  });

  it("ignores invalid time steps", () => {
    const sim = new FlightSim();
    sim.launch(params);
    sim.step(-1);
    sim.step(Number.NaN);
    sim.step(0);
    expect(sim.state?.t).toBe(0);
  });

  it("keeps earlier flights as trails, up to the limit", () => {
    const sim = new FlightSim(2);
    sim.launch({ ...params, angle: 30 });
    sim.launch({ ...params, angle: 40 });
    sim.launch({ ...params, angle: 50 });
    sim.launch({ ...params, angle: 60 });
    expect(sim.previous.map((f) => f.params.angle)).toEqual([40, 50]);
    expect(sim.state?.params.angle).toBe(60);
  });

  it("clear() forgets everything", () => {
    const sim = new FlightSim();
    sim.launch(params);
    sim.launch(params);
    sim.clear();
    expect(sim.state).toBeNull();
    expect(sim.previous).toHaveLength(0);
  });
});