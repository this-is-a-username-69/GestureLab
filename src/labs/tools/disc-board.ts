import type { InteractionEvent } from "../../interaction/manager";

export interface Disc {
  /** Center in view coordinates (0..1). */
  x: number;
  y: number;
  /** Radius as a fraction of the view width. */
  r: number;
  color: string;
}

interface Grab {
  disc: Disc;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Draggable discs driven by pointer events. A pointer grabs the nearest disc
 * under it; the disc follows with the original offset; cancel puts it back.
 * Pure logic, so it is tested without a canvas.
 */
export class DiscBoard {
  private readonly grabs = new Map<string, Grab>();
  private aspect = 4 / 3; // view width / height; discs are round on screen

  constructor(readonly discs: Disc[]) {}

  setAspect(aspect: number): void {
    if (aspect > 0 && Number.isFinite(aspect)) this.aspect = aspect;
  }

  isGrabbed(disc: Disc): boolean {
    for (const grab of this.grabs.values()) if (grab.disc === disc) return true;
    return false;
  }

  grabCount(): number {
    return this.grabs.size;
  }

  handle(event: InteractionEvent): void {
    const p = event.pointer;
    switch (event.type) {
      case "down":
        this.grab(p.id, p.x, p.y);
        break;
      case "move": {
        const grab = this.grabs.get(p.id);
        if (grab && p.down) {
          grab.disc.x = clamp01(p.x + grab.offsetX);
          grab.disc.y = clamp01(p.y + grab.offsetY);
        }
        break;
      }
      case "cancel": {
        const grab = this.grabs.get(p.id);
        if (grab) {
          grab.disc.x = grab.startX;
          grab.disc.y = grab.startY;
        }
        this.grabs.delete(p.id);
        break;
      }
      case "up":
      case "leave":
        this.grabs.delete(p.id);
        break;
      case "enter":
      case "wheel":
        break;
    }
  }

  private grab(id: string, x: number, y: number): void {
    let best: Disc | null = null;
    let bestDistance = Infinity;
    for (const disc of this.discs) {
      if (this.isGrabbed(disc)) continue;
      // Distances in width units: y is scaled by 1 / aspect.
      const distance = Math.hypot(disc.x - x, (disc.y - y) / this.aspect);
      if (distance <= disc.r && distance < bestDistance) {
        best = disc;
        bestDistance = distance;
      }
    }
    if (best) {
      this.grabs.set(id, {
        disc: best,
        offsetX: best.x - x,
        offsetY: best.y - y,
        startX: best.x,
        startY: best.y,
      });
    }
  }
}