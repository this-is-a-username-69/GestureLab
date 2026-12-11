import { describe, it, expect } from "vitest";
import { handKeys } from "./hand-keys";

describe("handKeys", () => {
  it("uses handedness when each label is unique", () => {
    expect(handKeys([{ handedness: "Left" }, { handedness: "Right" }])).toEqual(["Left", "Right"]);
  });

  it("is independent of array order when labels are unique", () => {
    expect(handKeys([{ handedness: "Right" }, { handedness: "Left" }])).toEqual(["Right", "Left"]);
  });

  it("falls back to slots for duplicated labels", () => {
    expect(handKeys([{ handedness: "Left" }, { handedness: "Left" }])).toEqual(["slot0", "slot1"]);
  });

  it("falls back to slots for Unknown", () => {
    expect(handKeys([{ handedness: "Unknown" }])).toEqual(["slot0"]);
  });

  it("handles no hands", () => {
    expect(handKeys([])).toEqual([]);
  });
});