import { positionAt, solve, velocityAt, type ProjectileParams, type ProjectileResults } from "./projectile";

export interface FlightState {
  /** The launch settings of this flight; later slider changes do not affect it. */
  params: ProjectileParams;
  results: ProjectileResults;
  /** Seconds since launch (stops at the flight time). */
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  landed: boolean;
}

export interface FinishedFlight {
  params: ProjectileParams;
  results: ProjectileResults;
}

/**
 * One projectile in flight, plus the earlier flights kept as faint trails for
 * comparison. Positions come from the exact solution, so there is no
 * integration error, and the projectile lands exactly at (range, 0).
 */
export class FlightSim {
  private current: FlightState | null = null;
  private trails: FinishedFlight[] = [];

  constructor(private readonly maxTrails = 5) {}

  get state(): FlightState | null {
    return this.current ? { ...this.current } : null;
  }

  get previous(): readonly FinishedFlight[] {
    return this.trails;
  }

  launch(params: ProjectileParams): void {
    if (this.current) {
      this.trails.push({ params: this.current.params, results: this.current.results });
      if (this.trails.length > this.maxTrails) this.trails.shift();
    }
    const results = solve(params);
    this.current = {
      params: { ...params },
      results,
      t: 0,
      x: 0,
      y: 0,
      vx: results.vx,
      vy: results.vy,
      landed: false,
    };
  }

  /** Advances the simulation by dt seconds. */
  step(dt: number): void {
    const flight = this.current;
    if (!flight || flight.landed || !(dt > 0) || !Number.isFinite(dt)) return;
    flight.t += dt;
    if (flight.t >= flight.results.timeOfFlight) {
      flight.t = flight.results.timeOfFlight;
      flight.landed = true;
      flight.x = flight.results.range;
      flight.y = 0;
    } else {
      const p = positionAt(flight.params, flight.t);
      flight.x = p.x;
      flight.y = p.y;
    }
    const v = velocityAt(flight.params, flight.t);
    flight.vx = v.vx;
    flight.vy = v.vy;
  }

  /** Forgets the current flight and all trails. */
  clear(): void {
    this.current = null;
    this.trails = [];
  }
}