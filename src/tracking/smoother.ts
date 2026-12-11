import { DEFAULT_ONE_EURO, OneEuroFilter, type OneEuroConfig } from "./one-euro";
import type { Handedness, TrackedHand } from "./types";

const COORDS_PER_LANDMARK = 3;

/**
 * Smooths every landmark coordinate of every tracked hand with its own One Euro
 * filter. A hand that disappears for one frame loses its filter state, so a
 * hand that reappears elsewhere does not slide in from its old position.
 */
export class HandSmoother {
  private readonly tracks = new Map<string, OneEuroFilter[]>();

  constructor(private readonly config: OneEuroConfig = DEFAULT_ONE_EURO) {}

  smooth(hands: readonly TrackedHand[], timestampMs: number): TrackedHand[] {
    const counts = new Map<Handedness, number>();
    for (const hand of hands) counts.set(hand.handedness, (counts.get(hand.handedness) ?? 0) + 1);

    const seen = new Set<string>();
    const output = hands.map((hand, index) => {
      // Left/Right identify a hand across frames when they are unambiguous.
      const unique = hand.handedness !== "Unknown" && counts.get(hand.handedness) === 1;
      const key = unique ? hand.handedness : `slot${index}`;
      seen.add(key);

      let filters = this.tracks.get(key);
      if (!filters) {
        filters = Array.from(
          { length: hand.landmarks.length * COORDS_PER_LANDMARK },
          () => new OneEuroFilter(this.config),
        );
        this.tracks.set(key, filters);
      }
      const bank = filters;
      return {
        handedness: hand.handedness,
        score: hand.score,
        landmarks: hand.landmarks.map((p, i) => ({
          x: bank[i * COORDS_PER_LANDMARK]?.filter(p.x, timestampMs) ?? p.x,
          y: bank[i * COORDS_PER_LANDMARK + 1]?.filter(p.y, timestampMs) ?? p.y,
          z: bank[i * COORDS_PER_LANDMARK + 2]?.filter(p.z, timestampMs) ?? p.z,
        })),
      };
    });

    for (const key of this.tracks.keys()) {
      if (!seen.has(key)) this.tracks.delete(key);
    }
    return output;
  }

  reset(): void {
    this.tracks.clear();
  }
}