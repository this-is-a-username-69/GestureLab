import { describe, it, expect } from "vitest";
import { hitHudButton, layoutHudButtons } from "./hud";

const items = [
  { id: "in", label: "+" },
  { id: "out", label: "-" },
  { id: "reset", label: "R" },
];

describe("layoutHudButtons", () => {
  it("right-aligns the buttons in order with the given gaps", () => {
    const b = layoutHudButtons(800, items, 40, 8, 12);
    expect(b.map((x) => x.id)).toEqual(["in", "out", "reset"]);
    expect(b.map((x) => x.x)).toEqual([652, 700, 748]);
    expect(b.every((x) => x.y === 12 && x.size === 40)).toBe(true);
    expect(748 + 40 + 12).toBe(800);
  });

  it("never starts left of the margin on a tiny canvas", () => {
    expect(layoutHudButtons(50, items, 40, 8, 12)[0]?.x).toBe(12);
  });

  it("handles no items", () => {
    expect(layoutHudButtons(800, [])).toEqual([]);
  });
});

describe("hitHudButton", () => {
  const b = layoutHudButtons(800, items, 40, 8, 12);

  it("finds the button under a point, edges included", () => {
    expect(hitHudButton(b, 672, 32)).toBe("in");
    expect(hitHudButton(b, 700, 12)).toBe("out");
    expect(hitHudButton(b, 788, 52)).toBe("reset");
  });

  it("misses between buttons and outside", () => {
    expect(hitHudButton(b, 696, 32)).toBeNull(); // in the gap
    expect(hitHudButton(b, 672, 100)).toBeNull();
  });

  it("pad makes buttons easier to hit", () => {
    expect(hitHudButton(b, 672, 60)).toBeNull();
    expect(hitHudButton(b, 672, 60, 10)).toBe("in");
  });
});