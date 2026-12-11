import type { TrackedHand } from "./types";

/**
 * Stable per-frame identity for each hand. Left/Right identify a hand across
 * frames when they are unambiguous (exactly one hand with that label);
 * otherwise the hand falls back to its position in the array.
 */
export function handKeys(hands: ReadonlyArray<Pick<TrackedHand, "handedness">>): string[] {
  const counts = new Map<string, number>();
  for (const hand of hands) counts.set(hand.handedness, (counts.get(hand.handedness) ?? 0) + 1);
  return hands.map((hand, index) =>
    hand.handedness !== "Unknown" && counts.get(hand.handedness) === 1
      ? hand.handedness
      : `slot${index}`,
  );
}