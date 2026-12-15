import { discriminant, toVertexForm, type Quadratic } from "./quadratic";

/** Rounds to `digits` decimals and drops trailing zeros; never returns "-0". */
export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return String(value);
  return String(Number(value.toFixed(digits)));
}

const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

/** "x^2", "-x^2", "2.5x^2" */
function leading(coefficient: number, variable: string): string {
  if (coefficient === 1) return variable;
  if (coefficient === -1) return `-${variable}`;
  return `${formatNumber(coefficient)}${variable}`;
}

/** " + 3x", " - x", " + 2" (omits the coefficient 1 next to a variable). */
function following(coefficient: number, variable: string): string {
  const sign = coefficient < 0 ? " - " : " + ";
  const magnitude = Math.abs(coefficient);
  const text = variable !== "" && magnitude === 1 ? "" : formatNumber(magnitude);
  return `${sign}${text}${variable}`;
}

/** LaTeX for f(x) = ax^2 + bx + c, with zero terms left out. */
export function standardFormLatex(q: Quadratic): string {
  const a = round(q.a);
  const b = round(q.b);
  const c = round(q.c);
  let text = `f(x) = ${leading(a, "x^2")}`;
  if (b !== 0) text += following(b, "x");
  if (c !== 0) text += following(c, "");
  return text;
}

/** LaTeX for f(x) = a(x - h)^2 + k. */
export function vertexFormLatex(q: Quadratic): string {
  const { a, h, k } = toVertexForm(q);
  const ra = round(a);
  const rh = round(h);
  const rk = round(k);
  const square = rh === 0 ? "x^2" : `(x ${rh > 0 ? "-" : "+"} ${formatNumber(Math.abs(rh))})^2`;
  const prefix = ra === 1 ? "" : ra === -1 ? "-" : formatNumber(ra);
  let text = `f(x) = ${prefix}${square}`;
  if (rk !== 0) text += following(rk, "");
  return text;
}

export function discriminantLatex(q: Quadratic): string {
  return `\\Delta = b^2 - 4ac = ${formatNumber(discriminant(q))}`;
}
