/**
 * Ideal projectile motion: a point mass launched from the ground, moving under
 * constant gravity with no air resistance, over flat ground.
 * Units: meters, seconds, degrees for the launch angle.
 */
export interface ProjectileParams {
  /** Launch speed v0 in m/s. */
  speed: number;
  /** Launch angle above the horizontal in degrees. */
  angle: number;
  /** Gravitational acceleration g in m/s^2 (positive, pointing down). */
  gravity: number;
}

export const LIMITS = {
  speed: { min: 1, max: 50 },
  angle: { min: 0, max: 90 },
  gravity: { min: 1, max: 25 },
} as const;

export const DEFAULT_PARAMS: ProjectileParams = { speed: 25, angle: 45, gravity: 9.81 };

export interface ProjectileResults {
  /** Horizontal velocity component, m/s. */
  vx: number;
  /** Initial vertical velocity component, m/s. */
  vy: number;
  /** Time until it lands again, s. */
  timeOfFlight: number;
  /** Time at the highest point, s. */
  timeToApex: number;
  /** Highest point above the ground, m. */
  maxHeight: number;
  /** Horizontal distance travelled, m. */
  range: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Clamps each value into its allowed range; missing or non-finite values become the defaults. */
export function sanitize(params: Partial<ProjectileParams>): ProjectileParams {
  const pick = (value: number | undefined, fallback: number, min: number, max: number): number =>
    clamp(value !== undefined && Number.isFinite(value) ? value : fallback, min, max);
  return {
    speed: pick(params.speed, DEFAULT_PARAMS.speed, LIMITS.speed.min, LIMITS.speed.max),
    angle: pick(params.angle, DEFAULT_PARAMS.angle, LIMITS.angle.min, LIMITS.angle.max),
    gravity: pick(params.gravity, DEFAULT_PARAMS.gravity, LIMITS.gravity.min, LIMITS.gravity.max),
  };
}

/** cos and sin of an angle in degrees, with values that are zero to rounding error set to 0. */
function trig(degrees: number): { cos: number; sin: number } {
  const radians = (degrees * Math.PI) / 180;
  const snap = (v: number): number => (Math.abs(v) < 1e-12 ? 0 : v);
  return { cos: snap(Math.cos(radians)), sin: snap(Math.sin(radians)) };
}

/** Closed-form results (exact for the ideal model). */
export function solve(params: ProjectileParams): ProjectileResults {
  const { cos, sin } = trig(params.angle);
  const vx = params.speed * cos;
  const vy = params.speed * sin;
  const g = params.gravity;
  const timeOfFlight = (2 * vy) / g;
  return {
    vx,
    vy,
    timeOfFlight,
    timeToApex: vy / g,
    maxHeight: (vy * vy) / (2 * g),
    range: vx * timeOfFlight,
  };
}

/** Position at time t: x = vx t, y = vy t - g t^2 / 2. */
export function positionAt(params: ProjectileParams, t: number): { x: number; y: number } {
  const { vx, vy } = solve(params);
  return { x: vx * t, y: vy * t - 0.5 * params.gravity * t * t };
}

/** Velocity at time t: vx constant, vy - g t. */
export function velocityAt(params: ProjectileParams, t: number): { vx: number; vy: number } {
  const { vx, vy } = solve(params);
  return { vx, vy: vy - params.gravity * t };
}

/** Points along the whole flight, from launch to landing, for drawing. */
export function samplePath(params: ProjectileParams, count = 64): Array<{ x: number; y: number }> {
  const { timeOfFlight, range } = solve(params);
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= count; i++) {
    const t = (timeOfFlight * i) / count;
    const p = positionAt(params, t);
    points.push(i === count ? { x: range, y: 0 } : { x: p.x, y: Math.max(0, p.y) });
  }
  return points;
}