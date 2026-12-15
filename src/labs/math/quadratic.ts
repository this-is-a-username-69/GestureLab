/** f(x) = a x^2 + b x + c, with a != 0. */
export interface Quadratic {
  a: number;
  b: number;
  c: number;
}

export interface VertexForm {
  a: number;
  h: number;
  k: number;
}

/** Turns -0 into 0 so results compare and print cleanly. */
const clean = (value: number): number => (value === 0 ? 0 : value);

export function evaluate(q: Quadratic, x: number): number {
  return (q.a * x + q.b) * x + q.c; // Horner's scheme
}

export function discriminant(q: Quadratic): number {
  return q.b * q.b - 4 * q.a * q.c;
}

export function vertex(q: Quadratic): { x: number; y: number } {
  const x = clean(-q.b / (2 * q.a));
  return { x, y: clean(evaluate(q, x)) };
}

export function toVertexForm(q: Quadratic): VertexForm {
  const v = vertex(q);
  return { a: q.a, h: v.x, k: v.y };
}

/** a(x - h)^2 + k expanded: b = -2ah, c = ah^2 + k. */
export function fromVertexForm(f: VertexForm): Quadratic {
  return { a: f.a, b: -2 * f.a * f.h, c: f.a * f.h * f.h + f.k };
}

// A discriminant this small relative to its terms is rounding noise: a double root.
const DOUBLE_ROOT_TOLERANCE = 1e-12;

/**
 * Real roots in ascending order: none, one (double root) or two.
 * Uses the numerically stable form q = -(b + sign(b) sqrt(D)) / 2, x1 = q / a,
 * x2 = c / q, which avoids the cancellation in (-b + sqrt(D)) / 2a when b^2 >> 4ac.
 */
export function roots(q: Quadratic): number[] {
  const d = discriminant(q);
  const scale = Math.max(q.b * q.b, Math.abs(4 * q.a * q.c), Number.MIN_VALUE);
  if (Math.abs(d) <= DOUBLE_ROOT_TOLERANCE * scale) return [clean(-q.b / (2 * q.a))];
  if (d < 0) return [];
  const sqrtD = Math.sqrt(d);
  const t = -0.5 * (q.b + (q.b >= 0 ? sqrtD : -sqrtD));
  const x1 = t / q.a;
  const x2 = t === 0 ? x1 : q.c / t;
  return x1 <= x2 ? [clean(x1), clean(x2)] : [clean(x2), clean(x1)];
}