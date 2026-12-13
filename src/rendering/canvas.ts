export interface CanvasSize {
  cssWidth: number;
  cssHeight: number;
  /** Backing store size in device pixels. */
  pixelWidth: number;
  pixelHeight: number;
  /** Device pixels per CSS pixel actually used. */
  scale: number;
}

/**
 * Backing-store size for a canvas shown at cssWidth x cssHeight.
 * The scale is capped (default 2) so high-density displays do not make a weak
 * GPU draw four times the pixels. Non-positive sizes give an empty canvas.
 */
export function computeCanvasSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  maxScale = 2,
): CanvasSize {
  const valid = Number.isFinite(cssWidth) && Number.isFinite(cssHeight) && cssWidth > 0 && cssHeight > 0;
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const scale = Math.min(Math.max(ratio, 1), maxScale);
  if (!valid) return { cssWidth: 0, cssHeight: 0, pixelWidth: 0, pixelHeight: 0, scale };
  return {
    cssWidth,
    cssHeight,
    pixelWidth: Math.max(1, Math.round(cssWidth * scale)),
    pixelHeight: Math.max(1, Math.round(cssHeight * scale)),
    scale,
  };
}
