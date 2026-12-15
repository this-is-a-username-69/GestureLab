import { describe, it, expect } from "vitest";
import { discriminantLatex, formatNumber, standardFormLatex, vertexFormLatex } from "./format";

describe("formatNumber", () => {
  it("rounds and trims trailing zeros", () => {
    expect(formatNumber(2)).toBe("2");
    expect(formatNumber(2.5)).toBe("2.5");
    expect(formatNumber(1 / 3)).toBe("0.33");
    expect(formatNumber(0.30000000000000004)).toBe("0.3");
  });

  it("never shows negative zero", () => {
    expect(formatNumber(-0)).toBe("0");
    expect(formatNumber(-0.001)).toBe("0");
  });

  it("keeps the sign of other values", () => {
    expect(formatNumber(-2.25)).toBe("-2.25");
  });
});

describe("standardFormLatex", () => {
  it("omits unit coefficients and zero terms", () => {
    expect(standardFormLatex({ a: 1, b: 0, c: 0 })).toBe("f(x) = x^2");
    expect(standardFormLatex({ a: -1, b: 0, c: 0 })).toBe("f(x) = -x^2");
    expect(standardFormLatex({ a: 1, b: 1, c: 0 })).toBe("f(x) = x^2 + x");
    expect(standardFormLatex({ a: 1, b: -1, c: 0 })).toBe("f(x) = x^2 - x");
  });

  it("writes signs and decimals", () => {
    expect(standardFormLatex({ a: 1, b: -5, c: 6 })).toBe("f(x) = x^2 - 5x + 6");
    expect(standardFormLatex({ a: 2.5, b: 0, c: -3 })).toBe("f(x) = 2.5x^2 - 3");
    expect(standardFormLatex({ a: -0.5, b: 1.25, c: 0.5 })).toBe("f(x) = -0.5x^2 + 1.25x + 0.5");
  });

  it("treats values that round to zero as zero", () => {
    expect(standardFormLatex({ a: 1, b: 0.004, c: -0.002 })).toBe("f(x) = x^2");
  });
});

describe("vertexFormLatex", () => {
  it("writes a(x - h)^2 + k", () => {
    expect(vertexFormLatex({ a: 1, b: -5, c: 6 })).toBe("f(x) = (x - 2.5)^2 - 0.25");
    expect(vertexFormLatex({ a: 2, b: -12, c: 19 })).toBe("f(x) = 2(x - 3)^2 + 1");
  });

  it("uses + for a negative h and drops zero terms", () => {
    expect(vertexFormLatex({ a: 1, b: 4, c: 4 })).toBe("f(x) = (x + 2)^2");
    expect(vertexFormLatex({ a: 1, b: 0, c: 0 })).toBe("f(x) = x^2");
    expect(vertexFormLatex({ a: 3, b: 0, c: 0 })).toBe("f(x) = 3x^2");
  });

  it("handles a negative leading coefficient", () => {
    expect(vertexFormLatex({ a: -1, b: 0, c: 4 })).toBe("f(x) = -x^2 + 4");
    expect(vertexFormLatex({ a: -0.5, b: 2, c: 0 })).toBe("f(x) = -0.5(x - 2)^2 + 2");
  });
});

describe("discriminantLatex", () => {
  it("shows the discriminant value", () => {
    expect(discriminantLatex({ a: 1, b: -5, c: 6 })).toBe("\\Delta = b^2 - 4ac = 1");
    expect(discriminantLatex({ a: 1, b: 0, c: 1 })).toBe("\\Delta = b^2 - 4ac = -4");
  });
});