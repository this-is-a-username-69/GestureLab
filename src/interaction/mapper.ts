import type { Point } from "../tracking/measure";

/** A rectangle inside the camera image, in normalized camera coordinates. */
export interface Region {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MapperConfig {
  /** Mirror horizontally so the cursor moves the way the user's hand moves.
   *  The raw camera image is not mirrored: a hand moving to the user's right
   *  moves left in the image. */
  mirror: boolean;
  /** The part of the camera image that maps to the whole view. Hands cannot
   *  comfortably reach the image edges, so a smaller central region is used. */
  region: Region;
}

// First estimate; to be tuned by use.
export const DEFAULT_MAPPER_CONFIG: MapperConfig = {
  mirror: true,
  region: { left: 0.15, top: 0.15, right: 0.85, bottom: 0.85 },
};

function validateRegion(r: Region): void {
  const ok =
    r.left >= 0 && r.top >= 0 && r.right <= 1 && r.bottom <= 1 && r.left < r.right && r.top < r.bottom;
  if (!ok) throw new RangeError("region must satisfy 0 <= left < right <= 1 and 0 <= top < bottom <= 1");
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

/** Maps camera-image coordinates to view coordinates (both 0..1, y downwards). */
export class CoordinateMapper {
  private config: MapperConfig;

  constructor(config: Partial<MapperConfig> = {}) {
    this.config = { ...DEFAULT_MAPPER_CONFIG, ...config };
    validateRegion(this.config.region);
  }

  setConfig(config: Partial<MapperConfig>): void {
    const next = { ...this.config, ...config };
    validateRegion(next.region);
    this.config = next;
  }

  map(point: Point): Point {
    const { mirror, region } = this.config;
    const u = (point.x - region.left) / (region.right - region.left);
    const v = (point.y - region.top) / (region.bottom - region.top);
    return { x: clamp01(mirror ? 1 - u : u), y: clamp01(v) };
  }
}