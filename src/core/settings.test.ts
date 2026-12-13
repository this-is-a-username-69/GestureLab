import { describe, it, expect, vi } from "vitest";
import { DEFAULT_SETTINGS, SettingsStore, sanitizeSettings, type SettingsStorage } from "./settings";

function memoryStorage(initial: Record<string, string> = {}): SettingsStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe("sanitizeSettings", () => {
  it("returns defaults for junk", () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings("text")).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings(42)).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid fields and drops invalid ones and unknown keys", () => {
    const result = sanitizeSettings({ tier: "low", mirror: "yes", swapHandedness: true, extra: 1 });
    expect(result).toEqual({ ...DEFAULT_SETTINGS, tier: "low", swapHandedness: true });
    expect("extra" in result).toBe(false);
  });

  it("rejects unknown tiers", () => {
    expect(sanitizeSettings({ tier: "ultra" }).tier).toBe(DEFAULT_SETTINGS.tier);
  });
});

describe("SettingsStore", () => {
  it("starts with defaults when nothing is stored", () => {
    expect(new SettingsStore(memoryStorage()).get()).toEqual(DEFAULT_SETTINGS);
  });

  it("persists updates and reloads them", () => {
    const storage = memoryStorage();
    new SettingsStore(storage).update({ tier: "high", mirror: false });
    expect(new SettingsStore(storage).get()).toMatchObject({ tier: "high", mirror: false });
  });

  it("survives corrupt stored JSON", () => {
    const store = new SettingsStore(memoryStorage({ "gesturelab.settings": "{not json" }));
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
  });

  it("notifies only when something changed", () => {
    const store = new SettingsStore(memoryStorage());
    const listener = vi.fn();
    store.subscribe(listener);
    store.update({ mirror: DEFAULT_SETTINGS.mirror });
    expect(listener).not.toHaveBeenCalled();
    store.update({ tier: "low" });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ tier: "low" }));
  });

  it("ignores invalid values in update()", () => {
    const store = new SettingsStore(memoryStorage());
    store.update({ tier: "ultra" as never });
    expect(store.get().tier).toBe(DEFAULT_SETTINGS.tier);
  });

  it("keeps working when storage throws", () => {
    const throwing: SettingsStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    const store = new SettingsStore(throwing);
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
    store.update({ tier: "high" });
    expect(store.get().tier).toBe("high");
  });

  it("works without any storage", () => {
    const store = new SettingsStore(null);
    store.update({ swapHandedness: true });
    expect(store.get().swapHandedness).toBe(true);
  });

  it("returns copies, not internal state", () => {
    const store = new SettingsStore(null);
    const copy = store.get();
    copy.tier = "low";
    expect(store.get().tier).toBe(DEFAULT_SETTINGS.tier);
  });
});