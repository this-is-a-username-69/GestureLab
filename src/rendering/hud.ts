import { COLORS } from "./colors";

export interface HudItem {
  id: string;
  label: string;
}

export interface HudButton extends HudItem {
  x: number;
  y: number;
  size: number;
}

/** A row of square buttons in the top-right corner, in the order given. */
export function layoutHudButtons(
  canvasWidth: number,
  items: readonly HudItem[],
  size = 40,
  gap = 8,
  margin = 12,
): HudButton[] {
  const total = items.length * size + Math.max(0, items.length - 1) * gap;
  const startX = Math.max(margin, canvasWidth - margin - total);
  return items.map((item, i) => ({ ...item, x: startX + i * (size + gap), y: margin, size }));
}

/** The button under (px, py), allowing `pad` extra pixels around each button. */
export function hitHudButton(buttons: readonly HudButton[], px: number, py: number, pad = 0): string | null {
  for (const b of buttons) {
    if (px >= b.x - pad && px <= b.x + b.size + pad && py >= b.y - pad && py <= b.y + b.size + pad) return b.id;
  }
  return null;
}

export function drawHudButtons(
  ctx: CanvasRenderingContext2D,
  buttons: readonly HudButton[],
  pressed: ReadonlySet<string>,
  hovered: ReadonlySet<string>,
): void {
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const b of buttons) {
    const isPressed = pressed.has(b.id);
    ctx.beginPath();
    ctx.rect(b.x, b.y, b.size, b.size);
    ctx.fillStyle = isPressed ? COLORS.curve : "rgba(28, 31, 37, 0.92)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = hovered.has(b.id) || isPressed ? COLORS.handle : COLORS.axis;
    ctx.stroke();
    ctx.fillStyle = isPressed ? "#0b1015" : COLORS.text;
    ctx.fillText(b.label, b.x + b.size / 2, b.y + b.size / 2 + 1);
  }
}