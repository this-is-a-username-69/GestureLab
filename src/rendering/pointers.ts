import type { PointerState } from "../interaction/manager";
import { COLORS } from "./colors";

/** Draws a ring for every active pointer (mouse, keyboard, hand). */
export function drawPointers(
  ctx: CanvasRenderingContext2D,
  pointers: readonly PointerState[],
  width: number,
  height: number,
): void {
  ctx.lineWidth = 3;
  for (const p of pointers) {
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, p.down ? 8 : 12, 0, Math.PI * 2);
    ctx.strokeStyle = p.id.startsWith("hand")
      ? p.down
        ? COLORS.pointerHandDown
        : COLORS.pointerHand
      : COLORS.pointerMouse;
    ctx.stroke();
  }
}