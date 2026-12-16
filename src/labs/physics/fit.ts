import type { ViewState } from "../../rendering/graph/graph-view";
import type { ProjectileResults } from "./projectile";

export interface Bounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface Margins {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

// Very short flights still get a sensible view instead of zooming in extremely.
const MIN_SPAN_X = 20; // m
const MIN_SPAN_Y = 10; // m

/** The part of the graph a flight needs: the launch point, the apex and the landing point. */
export function trajectoryBounds(results: Pick<ProjectileResults, "range" | "maxHeight">): Bounds {
  return {
    xMin: 0,
    xMax: Math.max(results.range, MIN_SPAN_X),
    yMin: 0,
    yMax: Math.max(results.maxHeight, MIN_SPAN_Y),
  };
}

/**
 * The view that shows `bounds` inside the canvas with the given pixel margins,
 * using the same scale on both axes so the path is not distorted.
 */
export function fitView(bounds: Bounds, width: number, height: number, margins: Margins): ViewState | null {
  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  const availableX = width - margins.left - margins.right;
  const availableY = height - margins.top - margins.bottom;
  if (!(spanX > 0 && spanY > 0 && availableX > 0 && availableY > 0)) return null;

  const scale = Math.min(availableX / spanX, availableY / spanY); // pixels per meter
  // Put the middle of the bounds in the middle of the free area.
  const midX = (bounds.xMin + bounds.xMax) / 2;
  const midY = (bounds.yMin + bounds.yMax) / 2;
  return {
    centerX: midX - (margins.left - margins.right) / (2 * scale),
    centerY: midY + (margins.top - margins.bottom) / (2 * scale),
    halfWidthUnits: width / (2 * scale),
  };
}