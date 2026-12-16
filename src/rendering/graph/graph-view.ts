import { Viewport } from "./viewport";

export interface ViewState {
  centerX: number;
  centerY: number;
  /** Graph units visible on each side of the center (smaller means zoomed in). */
  halfWidthUnits: number;
}

export const DEFAULT_VIEW: ViewState = { centerX: 0, centerY: 0, halfWidthUnits: 10 };
export const ZOOM_LIMITS = { minHalfWidth: 1, maxHalfWidth: 50 } as const;
const CENTER_LIMIT = 1000;

export interface GraphViewOptions {
  /** The view that reset() returns to, and the reference for `zoom`. */
  defaultView?: ViewState;
  minHalfWidth?: number;
  maxHalfWidth?: number;
  /** The center can be moved at most this far from the origin, in graph units. */
  centerLimit?: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** What part of the graph is visible: pan and zoom state plus the canvas size. */
export class GraphView {
  private width = 0;
  private height = 0;
  private readonly defaultView: ViewState;
  private readonly minHalfWidth: number;
  private readonly maxHalfWidth: number;
  private readonly centerLimit: number;
  private state: ViewState;

  constructor(options: GraphViewOptions = {}) {
    this.defaultView = { ...(options.defaultView ?? DEFAULT_VIEW) };
    this.minHalfWidth = options.minHalfWidth ?? ZOOM_LIMITS.minHalfWidth;
    this.maxHalfWidth = options.maxHalfWidth ?? ZOOM_LIMITS.maxHalfWidth;
    this.centerLimit = options.centerLimit ?? CENTER_LIMIT;
    this.state = { ...this.defaultView };
  }

  resize(width: number, height: number): void {
    this.width = width > 0 ? width : 0;
    this.height = height > 0 ? height : 0;
  }

  get size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  /** Zoom relative to the default view: 2 means twice as close. */
  get zoom(): number {
    return this.defaultView.halfWidthUnits / this.state.halfWidthUnits;
  }

  snapshot(): ViewState {
    return { ...this.state };
  }

  restore(state: ViewState): void {
    this.state = { ...state };
  }

  reset(): void {
    this.state = { ...this.defaultView };
  }

  /** Jumps to a view, keeping it inside the allowed zoom and pan range. */
  set(target: ViewState): void {
    if (![target.centerX, target.centerY, target.halfWidthUnits].every(Number.isFinite)) return;
    this.state = this.clampState(target);
  }

  /** Moves a fraction (0..1) of the way to `target`. Zoom moves geometrically,
   *  so zooming feels even at every scale. */
  approach(target: ViewState, fraction: number): void {
    if (![target.centerX, target.centerY, target.halfWidthUnits].every(Number.isFinite)) return;
    const f = Math.min(1, Math.max(0, fraction));
    const goal = this.clampState(target);
    this.state = {
      centerX: this.state.centerX + (goal.centerX - this.state.centerX) * f,
      centerY: this.state.centerY + (goal.centerY - this.state.centerY) * f,
      halfWidthUnits: this.state.halfWidthUnits * Math.pow(goal.halfWidthUnits / this.state.halfWidthUnits, f),
    };
  }

  private clampState(state: ViewState): ViewState {
    return {
      centerX: clamp(state.centerX, -this.centerLimit, this.centerLimit),
      centerY: clamp(state.centerY, -this.centerLimit, this.centerLimit),
      halfWidthUnits: clamp(state.halfWidthUnits, this.minHalfWidth, this.maxHalfWidth),
    };
  }

  viewport(): Viewport | null {
    if (!(this.width > 0 && this.height > 0)) return null;
    return new Viewport(this.width, this.height, this.state.halfWidthUnits, this.state.centerX, this.state.centerY);
  }

  /** Moves the graph with the pointer: dragging right moves the content right. */
  panByPixels(dx: number, dy: number): void {
    const view = this.viewport();
    if (!view || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    this.state = {
      ...this.state,
      centerX: clamp(this.state.centerX - dx / view.scale, -this.centerLimit, this.centerLimit),
      centerY: clamp(this.state.centerY + dy / view.scale, -this.centerLimit, this.centerLimit),
    };
  }

  /** Zooms by `factor` (above 1 zooms in), keeping the graph point under the
   *  pixel (px, py) where it is. */
  zoomAt(factor: number, px: number, py: number): void {
    const before = this.viewport();
    if (!before || !(factor > 0) || !Number.isFinite(factor)) return;
    const anchor = before.pixelToWorld(px, py);
    const halfWidthUnits = clamp(this.state.halfWidthUnits / factor, this.minHalfWidth, this.maxHalfWidth);
    const zoomed = new Viewport(this.width, this.height, halfWidthUnits, this.state.centerX, this.state.centerY);
    const moved = zoomed.pixelToWorld(px, py);
    this.state = {
      centerX: clamp(this.state.centerX + anchor.x - moved.x, -this.centerLimit, this.centerLimit),
      centerY: clamp(this.state.centerY + anchor.y - moved.y, -this.centerLimit, this.centerLimit),
      halfWidthUnits,
    };
  }
}

interface PanPointer {
  px: number;
  py: number;
}

/**
 * Pans with one pointer dragging the background, and zooms and pans with two
 * (like a touch screen). Cancelling restores the view from before the gesture.
 */
export class PanController {
  private readonly pointers = new Map<string, PanPointer>();
  private before: ViewState | null = null;

  constructor(private readonly graph: GraphView) {}

  has(id: string): boolean {
    return this.pointers.has(id);
  }

  /** True while any pointer is panning or zooming. */
  get active(): boolean {
    return this.pointers.size > 0;
  }

  start(id: string, px: number, py: number): void {
    if (this.pointers.size === 0) this.before = this.graph.snapshot();
    this.pointers.set(id, { px, py });
  }

  move(id: string, px: number, py: number): void {
    const current = this.pointers.get(id);
    if (!current) return;
    if (this.pointers.size === 1) {
      this.graph.panByPixels(px - current.px, py - current.py);
    } else if (this.pointers.size === 2) {
      const other = [...this.pointers.entries()].find(([key]) => key !== id)?.[1];
      if (other) {
        const oldDistance = Math.hypot(current.px - other.px, current.py - other.py);
        const newDistance = Math.hypot(px - other.px, py - other.py);
        const oldMid = { x: (current.px + other.px) / 2, y: (current.py + other.py) / 2 };
        const newMid = { x: (px + other.px) / 2, y: (py + other.py) / 2 };
        if (oldDistance > 1 && newDistance > 1) this.graph.zoomAt(newDistance / oldDistance, oldMid.x, oldMid.y);
        this.graph.panByPixels(newMid.x - oldMid.x, newMid.y - oldMid.y);
      }
    }
    current.px = px;
    current.py = py;
  }

  end(id: string): void {
    this.pointers.delete(id);
    if (this.pointers.size === 0) this.before = null;
  }

  /** Abort: back to the view from before the gesture started. */
  cancel(id: string): void {
    if (!this.pointers.has(id)) return;
    if (this.before) this.graph.restore(this.before);
    this.end(id);
  }
}