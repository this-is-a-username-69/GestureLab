import { formatNumber } from "../../core/numbers";
import type { ProjectileParams, ProjectileResults } from "./projectile";

/** LaTeX for the model's equations, with the current numbers filled in. */
export function projectileEquationsLatex(params: ProjectileParams, results: ProjectileResults): string[] {
  const n = (value: number): string => formatNumber(value);
  return [
    `v_0 = ${n(params.speed)}\\ \\mathrm{m/s},\\ \\theta = ${n(params.angle)}^\\circ,\\ g = ${n(params.gravity)}\\ \\mathrm{m/s^2}`,
    `x(t) = v_0\\cos\\theta\\,t = ${n(results.vx)}\\,t`,
    `y(t) = v_0\\sin\\theta\\,t - \\tfrac{1}{2}g\\,t^2 = ${n(results.vy)}\\,t - ${n(params.gravity / 2)}\\,t^2`,
    `H = \\dfrac{v_0^2\\sin^2\\theta}{2g} = ${n(results.maxHeight)}\\ \\mathrm{m}`,
    `R = \\dfrac{v_0^2\\sin 2\\theta}{g} = ${n(results.range)}\\ \\mathrm{m}`,
    `T = \\dfrac{2v_0\\sin\\theta}{g} = ${n(results.timeOfFlight)}\\ \\mathrm{s}`,
  ];
}