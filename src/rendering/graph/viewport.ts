/**
 * Maps between graph coordinates and canvas pixels. (centerX, centerY) is the
 * graph point shown in the middle of the canvas, and both axes use the same
 * scale, so a parabola is never stretched.
 */
export class Viewport {
  /** Pixels per graph unit. */
  readonly scale: number;

  constructor(
    readonly width: number,
    readonly height: number,
    /** Graph units visible to the left and to the right of the center. */
    readonly halfWidthUnits = 10,
    readonly centerX = 0,
    readonly centerY = 0,
  ) {
    if (!(width > 0 && height > 0)) throw new RangeError("width and height must be positive");
    if (!(halfWidthUnits > 0)) throw new RangeError("halfWidthUnits must be positive");
    this.scale = width / (2 * halfWidthUnits);
  }

  worldToPixel(x: number, y: number): { px: number; py: number } {
    return {
      px: this.width / 2 + (x - this.centerX) * this.scale,
      py: this.height / 2 - (y - this.centerY) * this.scale,
    };
  }

  pixelToWorld(px: number, py: number): { x: number; y: number } {
    return {
      x: this.centerX + (px - this.width / 2) / this.scale,
      y: this.centerY + (this.height / 2 - py) / this.scale,
    };
  }

  /** From view coordinates (0..1 across the canvas, y downwards). */
  normalizedToWorld(nx: number, ny: number): { x: number; y: number } {
    return this.pixelToWorld(nx * this.width, ny * this.height);
  }

  get bounds(): { xMin: number; xMax: number; yMin: number; yMax: number } {
    const halfHeightUnits = this.height / 2 / this.scale;
    return {
      xMin: this.centerX - this.halfWidthUnits,
      xMax: this.centerX + this.halfWidthUnits,
      yMin: this.centerY - halfHeightUnits,
      yMax: this.centerY + halfHeightUnits,
    };
  }
}