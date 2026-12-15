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

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** What part of the graph is visible: pan and zoom state plus the canvas size. */
export class GraphView {
  private width = 0;
  private height = 0;
  private state: ViewState = { ...DEFAULT_VIEW };

  resize(width: number, height: number): void {
    this.width = width > 0 ? width : 0;
    this.height = height > 0 ? height : 0;
  }

  get size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  /** Zoom relative to the default view: 2 means twice as close. */
  get zoom(): number {
    return DEFAULT_VIEW.halfWidthUnits / this.state.halfWidthUnits;
  }

  snapshot(): ViewState {
    return { ...this.state };
  }

  restore(state: ViewState): void {
    this.state = { ...state };
  }

  reset(): void {
    this.state = { ...DEFAULT_VIEW };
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
      centerX: clamp(this.state.centerX - dx / view.scale, -CENTER_LIMIT, CENTER_LIMIT),
      centerY: clamp(this.state.centerY + dy / view.scale, -CENTER_LIMIT, CENTER_LIMIT),
    };
  }

  /** Zooms by `factor` (above 1 zooms in), keeping the graph point under the
   *  pixel (px, py) where it is. */
  zoomAt(factor: number, px: number, py: number): void {
    const before = this.viewport();
    if (!before || !(factor > 0) || !Number.isFinite(factor)) return;
    const anchor = before.pixelToWorld(px, py);
    const halfWidthUnits = clamp(
      this.state.halfWidthUnits / factor,
      ZOOM_LIMITS.minHalfWidth,
      ZOOM_LIMITS.maxHalfWidth,
    );
    const zoomed = new Viewport(this.width, this.height, halfWidthUnits, this.state.centerX, this.state.centerY);
    const moved = zoomed.pixelToWorld(px, py);
    this.state = {
      centerX: clamp(this.state.centerX + anchor.x - moved.x, -CENTER_LIMIT, CENTER_LIMIT),
      centerY: clamp(this.state.centerY + anchor.y - moved.y, -CENTER_LIMIT, CENTER_LIMIT),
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