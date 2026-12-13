import { describe, it, expect } from "vitest";
import { ExperimentRegistry } from "./registry";
import type { Experiment, ExperimentInfo } from "./experiment";

const info = (id: string, subject: Experiment["subject"]): ExperimentInfo => ({
  id,
  name: id,
  subject,
  description: "",
  learningObjectives: [],
});

const make = (id: string, subject: Experiment["subject"]): Experiment => ({
  ...info(id, subject),
  initialize() {},
  update() {},
  render() {},
  dispose() {},
});

describe("ExperimentRegistry", () => {
  it("lists registered experiments without creating them", () => {
    const r = new ExperimentRegistry();
    let created = 0;
    r.register(info("a", "math"), () => {
      created++;
      return make("a", "math");
    });
    expect(r.getInfo("a")?.id).toBe("a");
    expect(r.list()).toHaveLength(1);
    expect(created).toBe(0);
  });

  it("rejects duplicate ids", () => {
    const r = new ExperimentRegistry();
    r.register(info("a", "math"), () => make("a", "math"));
    expect(() => r.register(info("a", "math"), () => make("a", "math"))).toThrow();
  });

  it("filters by subject", () => {
    const r = new ExperimentRegistry();
    r.register(info("a", "math"), () => make("a", "math"));
    r.register(info("b", "physics"), () => make("b", "physics"));
    expect(r.list("physics").map((e) => e.id)).toEqual(["b"]);
    expect(r.list()).toHaveLength(2);
  });

  it("creates a fresh instance on every call", () => {
    const r = new ExperimentRegistry();
    r.register(info("a", "math"), () => make("a", "math"));
    expect(r.create("a")).not.toBe(r.create("a"));
  });

  it("returns undefined for unknown ids", () => {
    const r = new ExperimentRegistry();
    expect(r.create("nope")).toBeUndefined();
    expect(r.getInfo("nope")).toBeUndefined();
  });

  it("detects a factory that creates the wrong experiment", () => {
    const r = new ExperimentRegistry();
    r.register(info("a", "math"), () => make("other", "math"));
    expect(() => r.create("a")).toThrow();
  });
});