import type { GestureFrame, PoseChange } from "../tracking/gestures";
import { CoordinateMapper } from "./mapper";
import type { InteractionManager } from "./manager";

const pointerId = (handKey: string): string => `hand:${handKey}`;

/**
 * Translates recognized hand gestures into pointer interactions:
 *   pointing    -> pointer moves
 *   pinch       -> down (select / grab); leaving pinch -> up (release)
 *   open palm   -> pointer leaves (paused); a grab in progress is released
 *   fist        -> cancel a grab in progress, pointer leaves
 *   hand lost   -> a grab is released with reason "lost"
 * A hand that is briefly missing (inside the recognizer's grace period) keeps
 * its pointer and grab at the last position.
 */
export class HandInteractionAdapter {
  constructor(
    private readonly manager: InteractionManager,
    private readonly mapper: CoordinateMapper,
  ) {}

  handle(frame: GestureFrame): void {
    for (const event of frame.events) this.applyPoseChange(event);

    for (const hand of frame.hands) {
      if ((hand.pose === "pointing" || hand.pose === "pinch") && hand.cursor) {
        const p = this.mapper.map(hand.cursor);
        this.manager.move(pointerId(hand.key), p.x, p.y);
      }
    }
  }

  private applyPoseChange(event: PoseChange): void {
    const id = pointerId(event.key);
    const active = event.to === "pointing" || event.to === "pinch";

    if (active) {
      if (!event.cursor) return;
      const p = this.mapper.map(event.cursor);
      this.manager.enter(id, "hand", p.x, p.y);
      if (event.to === "pinch") this.manager.down(id);
      else this.manager.up(id, "released"); // ignored unless a grab was in progress
      return;
    }

    if (event.to === "fist") this.manager.cancel(id);
    else this.manager.up(id, event.reason === "lost" ? "lost" : "released");

    const reason = event.to === "open-palm" ? "paused" : event.reason === "lost" ? "lost" : "idle";
    this.manager.leave(id, reason);
  }
}