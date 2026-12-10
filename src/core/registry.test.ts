import { describe, it, expect } from "vitest";
import { ExperimentRegistry } from "./registry";
import type { Experiment } from "./experiment";

const make = (id: string, subject: Experiment["subject"]): Experiment => ({
  id,
  name: id,
  subject,
  description: "",
  learningObjectives: [],
  initialize() {},
  update() {},
  render() {},
  dispose() {},
});

describe("ExperimentRegistry", () => {
  it("registers and retrieves experiments", () => {
    const r = new ExperimentRegistry();
    r.register(make("a", "math"));
    expect(r.get("a")?.id).toBe("a");
  });

  it("rejects duplicate ids", () => {
    const r = new ExperimentRegistry();
    r.register(make("a", "math"));
    expect(() => r.register(make("a", "math"))).toThrow();
  });

  it("filters by subject", () => {
    const r = new ExperimentRegistry();
    r.register(make("a", "math"));
    r.register(make("b", "physics"));
    expect(r.list("physics").map((e) => e.id)).toEqual(["b"]);
    expect(r.list()).toHaveLength(2);
  });
});