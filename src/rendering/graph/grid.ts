import { formatNumber } from "../../core/numbers";
import { COLORS } from "../colors";
import { niceTicks } from "./ticks";
import type { Viewport } from "./viewport";

export interface GridOptions {
  /** Axis titles drawn at the end of each axis, for example "x (m)". */
  xTitle?: string;
  yTitle?: string;
}

/** Grid lines, the two axes and numeric tick labels for the visible region. */
export function drawGrid(ctx: CanvasRenderingContext2D, view: Viewport, options: GridOptions = {}): void {
  const { xMin, xMax, yMin, yMax } = view.bounds;
  const xTicks = niceTicks(xMin, xMax, 10);
  const yTicks = niceTicks(yMin, yMax, 6);
  const origin = view.worldToPixel(0, 0);

  ctx.lineWidth = 1;
  ctx.strokeStyle = COLORS.grid;
  ctx.beginPath();
  for (const x of xTicks) {
    const { px } = view.worldToPixel(x, 0);
    ctx.moveTo(px, 0);
    ctx.lineTo(px, view.height);
  }
  for (const y of yTicks) {
    const { py } = view.worldToPixel(0, y);
    ctx.moveTo(0, py);
    ctx.lineTo(view.width, py);
  }
  ctx.stroke();

  ctx.strokeStyle = COLORS.axis;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, origin.py);
  ctx.lineTo(view.width, origin.py);
  ctx.moveTo(origin.px, 0);
  ctx.lineTo(origin.px, view.height);
  ctx.stroke();

  ctx.fillStyle = COLORS.label;
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const labelY = Math.min(Math.max(origin.py + 4, 2), view.height - 14);
  for (const x of xTicks) {
    if (x === 0) continue;
    ctx.fillText(formatNumber(x), view.worldToPixel(x, 0).px, labelY);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const labelX = Math.min(Math.max(origin.px - 4, 24), view.width - 4);
  for (const y of yTicks) {
    if (y === 0) continue;
    ctx.fillText(formatNumber(y), labelX, view.worldToPixel(0, y).py);
  }

  if (options.xTitle) {
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(options.xTitle, view.width - 8, Math.min(Math.max(origin.py - 4, 16), view.height - 4));
  }
  if (options.yTitle) {
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(options.yTitle, Math.min(Math.max(origin.px + 6, 4), view.width - 60), 6);
  }
}