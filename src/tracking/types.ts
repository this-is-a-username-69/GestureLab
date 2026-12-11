/** Normalized image coordinates: x and y in 0..1 of the (unmirrored) camera
 *  frame; z is relative depth (smaller means closer to the camera). */
export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export type Handedness = "Left" | "Right" | "Unknown";

export interface TrackedHand {
  handedness: Handedness; // the user's physical hand, see convert.ts
  score: number; // handedness confidence, 0..1
  landmarks: HandLandmark[]; // always 21 points
}

export interface TrackingFrame {
  timestamp: number; // ms, strictly increasing
  detectMs: number; // time spent inside the detector
  hands: TrackedHand[];
}