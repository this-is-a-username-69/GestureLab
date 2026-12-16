import type { InteractionEvent } from "../../interaction/manager";
import { fromVertexForm, toVertexForm, vertex, type Quadratic } from "./quadratic";
import type { Viewport } from "../../rendering/graph/viewport";

export const LIMITS = {
  a: { min: -5, max: 5, minMagnitude: 0.1 },
  b: { min: -30, max: 30 },
  c: { min: -30, max: 30 },
} as const;

export type HandleId = "vertex" | "shape";

interface Grab {
  handle: HandleId;
  /** Handle position minus pointer position, in graph units, at grab time. */
  offsetX: number;
  offsetY: number;
  start: Quadratic;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Keeps a within its range and away from zero (a = 0 is not a parabola). */
export function clampA(value: number): number {
  const { min, max, minMagnitude } = LIMITS.a;
  const clamped = clamp(Number.isFinite(value) ? value : minMagnitude, min, max);
  if (Math.abs(clamped) >= minMagnitude) return clamped;
  return clamped < 0 ? -minMagnitude : minMagnitude;
}

export function withinLimits(q: Quadratic): boolean {
  return (
    q.b >= LIMITS.b.min && q.b <= LIMITS.b.max && q.c >= LIMITS.c.min && q.c <= LIMITS.c.max
  );
}

/**
 * The parabola and its two draggable handles:
 *   vertex: drag to move the parabola (a stays the same);
 *   shape:  the point one unit right of the vertex; drag it up or down to
 *           change a (it sits at (h + 1, k + a)).
 * Pure logic driven by pointer events, tested without a canvas.
 */
export class QuadraticEditor {
  private q: Quadratic;
  private readonly grabs = new Map<string, Grab>();

  constructor(initial: Quadratic) {
    this.q = { a: clampA(initial.a), b: initial.b, c: initial.c };
  }

  get quadratic(): Quadratic {
    return { ...this.q };
  }

  setCoefficient(key: "a" | "b" | "c", value: number): void {
    if (!Number.isFinite(value)) return;
    if (key === "a") this.q = { ...this.q, a: clampA(value) };
    else this.q = { ...this.q, [key]: clamp(value, LIMITS[key].min, LIMITS[key].max) };
  }

  handles(): Record<HandleId, { x: number; y: number }> {
    const v = vertex(this.q);
    return { vertex: v, shape: { x: v.x + 1, y: v.y + this.q.a } };
  }

  isGrabbed(handle: HandleId): boolean {
    for (const grab of this.grabs.values()) if (grab.handle === handle) return true;
    return false;
  }

  /** True while this pointer is dragging a handle. */
  holds(pointerId: string): boolean {
    return this.grabs.has(pointerId);
  }

  /** The nearest handle within `radiusPx` of the pixel (px, py), if any.
   *  Handles that are already held are skipped unless includeHeld is set. */
  hitTest(px: number, py: number, view: Viewport, radiusPx: number, includeHeld = false): HandleId | null {
    const handles = this.handles();
    let best: HandleId | null = null;
    let bestDistance = radiusPx;
    for (const key of ["vertex", "shape"] as const) {
      if (!includeHeld && this.isGrabbed(key)) continue;
      const at = view.worldToPixel(handles[key].x, handles[key].y);
      const distance = Math.hypot(at.px - px, at.py - py);
      if (distance <= bestDistance) {
        best = key;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** Applies a pointer event. Returns true if the function changed. */
  handle(event: InteractionEvent, view: Viewport, hitRadiusPx = 22): boolean {
    const p = event.pointer;
    switch (event.type) {
      case "down":
        this.grab(p.id, p.x, p.y, view, hitRadiusPx);
        return false;
      case "move": {
        const grab = this.grabs.get(p.id);
        return grab && p.down ? this.drag(grab, p.x, p.y, view) : false;
      }
      case "cancel": {
        const grab = this.grabs.get(p.id);
        this.grabs.delete(p.id);
        if (!grab) return false;
        this.q = { ...grab.start };
        return true;
      }
      case "up":
      case "leave":
        this.grabs.delete(p.id);
        return false;
      case "enter":
      case "wheel":
        return false;
    }
  }

  private grab(id: string, nx: number, ny: number, view: Viewport, hitRadiusPx: number): void {
    const px = nx * view.width;
    const py = ny * view.height;
    const best = this.hitTest(px, py, view, hitRadiusPx);
    if (!best) return;
    const handles = this.handles();
    const world = view.pixelToWorld(px, py);
    this.grabs.set(id, {
      handle: best,
      offsetX: handles[best].x - world.x,
      offsetY: handles[best].y - world.y,
      start: { ...this.q },
    });
  }

  private drag(grab: Grab, nx: number, ny: number, view: Viewport): boolean {
    const world = view.normalizedToWorld(nx, ny);
    const targetX = world.x + grab.offsetX;
    const targetY = world.y + grab.offsetY;
    const current = toVertexForm(this.q);

    let next: Quadratic;
    if (grab.handle === "vertex") {
      next = fromVertexForm({ a: current.a, h: targetX, k: targetY });
      if (!withinLimits(next)) return false; // refuse moves that leave the allowed range
    } else {
      const a = clampA(targetY - current.k);
      next = fromVertexForm({ a, h: current.h, k: current.k });
      if (!withinLimits(next)) return false;
    }
    if (next.a === this.q.a && next.b === this.q.b && next.c === this.q.c) return false;
    this.q = next;
    return true;
  }
}