import { LIMITS, type ProjectileParams } from "./projectile";

/** On-screen length of the aim arrow per m/s of launch speed, in pixels. It is
 *  fixed (it does not depend on the zoom), so dragging feels the same at any scale. */
export const PX_PER_MPS = 3;

export interface Pixel {
  px: number;
  py: number;
}

/** Where the arrow tip is on screen for a given launch, relative to the launcher. */
export function aimTip(origin: Pixel, params: Pick<ProjectileParams, "speed" | "angle">): Pixel {
  const radians = (params.angle * Math.PI) / 180;
  const length = params.speed * PX_PER_MPS;
  return { px: origin.px + length * Math.cos(radians), py: origin.py - length * Math.sin(radians) };
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * Launch speed and angle for an arrow that points from the launcher to a pixel.
 * The angle is limited to 0..90 degrees (up and to the right) and the speed to
 * its allowed range; screen y points down, so "up" is a smaller py.
 */
export function aimFromPixel(origin: Pixel, pointer: Pixel): Pick<ProjectileParams, "speed" | "angle"> {
  const dx = pointer.px - origin.px;
  const dy = origin.py - pointer.py;
  const degrees = (Math.atan2(dy, dx) * 180) / Math.PI;
  return {
    speed: clamp(Math.hypot(dx, dy) / PX_PER_MPS, LIMITS.speed.min, LIMITS.speed.max),
    angle: clamp(degrees, LIMITS.angle.min, LIMITS.angle.max),
  };
}