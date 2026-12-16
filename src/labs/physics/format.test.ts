import { describe, it, expect } from "vitest";
import katex from "katex";
import { projectileEquationsLatex } from "./format";
import { solve, LIMITS, type ProjectileParams } from "./projectile";
import { standardFormLatex, vertexFormLatex, discriminantLatex } from "../math/format";

describe("projectileEquationsLatex", () => {
  const params = { speed: 20, angle: 45, gravity: 9.81 };
  const lines = projectileEquationsLatex(params, solve(params));

  it("shows the given values and the current results", () => {
    expect(lines[0]).toBe("v_0 = 20\\ \\mathrm{m/s},\\ \\theta = 45^\\circ,\\ g = 9.81\\ \\mathrm{m/s^2}");
    expect(lines[3]).toContain("= 10.19\\ \\mathrm{m}"); // H
    expect(lines[4]).toContain("= 40.77\\ \\mathrm{m}"); // R
    expect(lines[5]).toContain("= 2.88\\ \\mathrm{s}"); // T
  });

  it("writes the trajectory with the numeric components", () => {
    expect(lines[1]).toBe("x(t) = v_0\\cos\\theta\\,t = 14.14\\,t");
    expect(lines[2]).toBe("y(t) = v_0\\sin\\theta\\,t - \\tfrac{1}{2}g\\,t^2 = 14.14\\,t - 4.91\\,t^2");
  });

  it("is valid LaTeX for the whole parameter range", () => {
    for (const speed of [LIMITS.speed.min, 17.3, LIMITS.speed.max]) {
      for (const angle of [LIMITS.angle.min, 33, LIMITS.angle.max]) {
        for (const gravity of [LIMITS.gravity.min, 9.81, LIMITS.gravity.max]) {
          const p: ProjectileParams = { speed, angle, gravity };
          for (const line of projectileEquationsLatex(p, solve(p))) {
            expect(() => katex.renderToString(line, { throwOnError: true })).not.toThrow();
          }
        }
      }
    }
  });

  it("never prints negative zero or exponent notation", () => {
    for (const angle of [0, 90]) {
      const p = { speed: 30, angle, gravity: 9.81 };
      for (const line of projectileEquationsLatex(p, solve(p))) {
        expect(line).not.toMatch(/-0(\D|$)/);
        expect(line).not.toMatch(/\de-?\d/);
      }
    }
  });
});

describe("the Mathematics Lab equations are valid LaTeX too", () => {
  it("renders for a range of quadratics", () => {
    for (const a of [-5, -1, -0.1, 0.1, 1, 2.5, 5]) {
      for (const b of [-30, -2, 0, 1, 7.25, 30]) {
        for (const c of [-30, -3, 0, 0.5, 30]) {
          for (const line of [standardFormLatex({ a, b, c }), vertexFormLatex({ a, b, c }), discriminantLatex({ a, b, c })]) {
            expect(() => katex.renderToString(line, { throwOnError: true })).not.toThrow();
          }
        }
      }
    }
  });
});