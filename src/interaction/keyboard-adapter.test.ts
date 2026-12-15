import { describe, it, expect } from "vitest";
import { attachKeyboard } from "./keyboard-adapter";
import { InteractionManager, type InteractionEvent } from "./manager";

type Handler = (e: unknown) => void;

function setup() {
  const handlers = new Map<string, Handler>();
  const target = {
    addEventListener: (type: string, h: Handler) => handlers.set(type, h),
    removeEventListener: (type: string) => handlers.delete(type),
  } as unknown as HTMLElement;
  const manager = new InteractionManager(() => 0);
  const events: InteractionEvent[] = [];
  manager.subscribe((e) => events.push(e));
  const detach = attachKeyboard(manager, target);
  const prevented: string[] = [];
  const press = (type: "keydown" | "keyup", key: string, extra: Record<string, unknown> = {}) =>
    handlers.get(type)?.({ key, shiftKey: false, repeat: false, preventDefault: () => prevented.push(key), ...extra });
  return { manager, events, detach, handlers, press, prevented, blur: () => handlers.get("blur")?.({}) };
}

const types = (events: InteractionEvent[]): string[] => events.map((e) => e.type);

describe("attachKeyboard", () => {
  it("enters at the center and moves with the arrow keys", () => {
    const { manager, press } = setup();
    press("keydown", "ArrowRight");
    const p = manager.getPointer("keyboard");
    expect(p?.x).toBeCloseTo(0.52, 12);
    expect(p?.y).toBeCloseTo(0.5, 12);
    press("keydown", "ArrowUp");
    expect(manager.getPointer("keyboard")?.y).toBeCloseTo(0.48, 12);
  });

  it("moves in larger steps with Shift", () => {
    const { manager, press } = setup();
    press("keydown", "ArrowLeft", { shiftKey: true });
    expect(manager.getPointer("keyboard")?.x).toBeCloseTo(0.4, 12);
  });

  it("clamps at the edges of the view", () => {
    const { manager, press } = setup();
    for (let i = 0; i < 60; i++) press("keydown", "ArrowRight", { repeat: i > 0 });
    expect(manager.getPointer("keyboard")?.x).toBe(1);
  });

  it("Space grabs on press and releases on key up; holding does not re-grab", () => {
    const { events, press } = setup();
    press("keydown", " ");
    press("keydown", " ", { repeat: true });
    press("keyup", " ");
    expect(types(events)).toEqual(["enter", "down", "up"]);
    expect(events[2]).toMatchObject({ type: "up", reason: "released" });
  });

  it("Enter works like Space", () => {
    const { events, press } = setup();
    press("keydown", "Enter");
    press("keyup", "Enter");
    expect(types(events)).toEqual(["enter", "down", "up"]);
  });

  it("Escape cancels a grab", () => {
    const { events, press } = setup();
    press("keydown", " ");
    press("keydown", "Escape");
    expect(types(events)).toEqual(["enter", "down", "cancel"]);
  });

  it("can drag: hold Space and use the arrows", () => {
    const { manager, press } = setup();
    press("keydown", " ");
    press("keydown", "ArrowRight");
    expect(manager.getPointer("keyboard")).toMatchObject({ down: true });
    expect(manager.getPointer("keyboard")?.x).toBeCloseTo(0.52, 12);
  });

  it("+ and - zoom at the keyboard pointer", () => {
    const { events, press } = setup();
    press("keydown", "+");
    press("keydown", "-");
    press("keydown", "=");
    const wheels = events.filter((e) => e.type === "wheel").map((e) => (e as { delta: number }).delta);
    expect(wheels).toEqual([-1, 1, -1]);
  });

  it("losing focus releases a grab and removes the pointer", () => {
    const { events, manager, press, blur } = setup();
    press("keydown", " ");
    blur();
    expect(types(events)).toEqual(["enter", "down", "up", "leave"]);
    expect(events[2]).toMatchObject({ type: "up", reason: "lost" });
    expect(manager.getPointer("keyboard")).toBeUndefined();
  });

  it("ignores unrelated keys and does not swallow them", () => {
    const { events, press, prevented } = setup();
    press("keydown", "a");
    press("keydown", "Tab");
    expect(events).toHaveLength(0);
    expect(prevented).toEqual([]);
  });

  it("prevents default for handled keys so the page does not scroll", () => {
    const { press, prevented } = setup();
    press("keydown", "ArrowDown");
    press("keydown", " ");
    expect(prevented).toEqual(["ArrowDown", " "]);
  });

  it("detaches all listeners", () => {
    const { detach, handlers } = setup();
    expect(handlers.size).toBe(3);
    detach();
    expect(handlers.size).toBe(0);
  });
});