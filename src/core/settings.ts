import { Emitter } from "./emitter";
import type { QualityTier } from "../tracking/pacer";

export interface Settings {
  /** Start hand tracking automatically when the app opens. */
  trackingEnabled: boolean;
  tier: QualityTier;
  /** Mirror the camera so the cursor moves the way the hand moves. */
  mirror: boolean;
  /** Swap Left/Right labels, for cameras that report them reversed. */
  swapHandedness: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  trackingEnabled: false,
  tier: "balanced",
  mirror: true,
  swapHandedness: false,
};

export type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

const TIERS: readonly QualityTier[] = ["high", "balanced", "low"];

/** Keeps only valid fields from untrusted stored data; the rest fall back to defaults. */
export function sanitizeSettings(raw: unknown): Settings {
  const result: Settings = { ...DEFAULT_SETTINGS };
  if (typeof raw !== "object" || raw === null) return result;
  const data = raw as Record<string, unknown>;
  if (typeof data["trackingEnabled"] === "boolean") result.trackingEnabled = data["trackingEnabled"];
  if (typeof data["mirror"] === "boolean") result.mirror = data["mirror"];
  if (typeof data["swapHandedness"] === "boolean") result.swapHandedness = data["swapHandedness"];
  const tier = data["tier"];
  if (typeof tier === "string" && (TIERS as readonly string[]).includes(tier)) {
    result.tier = tier as QualityTier;
  }
  return result;
}

/** Settings with local persistence. Storage failures never break the app. */
export class SettingsStore {
  private settings: Settings;
  private readonly changes = new Emitter<Settings>();

  constructor(
    private readonly storage: SettingsStorage | null,
    private readonly key = "gesturelab.settings",
  ) {
    this.settings = this.load();
  }

  get(): Settings {
    return { ...this.settings };
  }

  subscribe(listener: (settings: Settings) => void): () => void {
    return this.changes.subscribe(listener);
  }

  update(partial: Partial<Settings>): void {
    const next = sanitizeSettings({ ...this.settings, ...partial });
    const changed = (Object.keys(next) as Array<keyof Settings>).some((k) => next[k] !== this.settings[k]);
    if (!changed) return;
    this.settings = next;
    this.save();
    this.changes.emit(this.get());
  }

  private load(): Settings {
    try {
      const text = this.storage?.getItem(this.key);
      return text ? sanitizeSettings(JSON.parse(text)) : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(this.settings));
    } catch {
      // Storage can be full or disabled; settings still apply for this session.
    }
  }
}