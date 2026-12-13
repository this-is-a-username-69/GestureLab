import { describe, it, expect, vi } from "vitest";
import { attachMouse } from "./mouse-adapter";
import { InteractionManager, type InteractionEvent } from "./manager";

type Handler = (e: unknown) => void;

function fakeTarget() {
  const handlers = new Map<string, Handler>();
  const target = {
    addEventListener: (type: string, h: Handler) => handlers.set(type, h),
    removeEventListener: (type: string) => handlers.delete(type),
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 200, height: 100 }),
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn(),
  };
  const fire = (type: string, e: Partial<PointerEvent> = {}) =>
    handlers.get(type)?.({ pointerType: "mouse", button: 0, pointerId: 1, clientX: 100, clientY: 50, ...e });
  return { target: target as unknown as HTMLElement, raw: target, fire, handlers };
}

function setup() {
  const manager = new InteractionManager(() => 0);
  const events: InteractionEvent[] = [];
  manager.subscribe((e) => events.push(e));
  const t = fakeTarget();
  const detach = attachMouse(manager, t.target);
  return { manager, events, detach, ...t };
}

const types = (events: InteractionEvent[]): string[] => events.map((e) => e.type);

describe("attachMouse", () => {
  it("converts client coordinates to 0..1 view coordinates", () => {
    const { manager, fire } = setup();
    fire("pointermove", { clientX: 200, clientY: 100 });
    expect(manager.getPointer("mouse")).toMatchObject({ x: 0.5, y: 0.5, kind: "mouse" });
  });

  it("click and drag: enter, down, move, up", () => {
    const { events, fire } = setup();
    fire("pointerenter", { clientX: 120, clientY: 60 });
    fire("pointerdown", { clientX: 120, clientY: 60 });
    fire("pointermove", { clientX: 220, clientY: 110 });
    fire("pointerup", { clientX: 220, clientY: 110 });
    expect(types(events)).toEqual(["enter", "down", "move", "up"]);
    expect(events[2]?.pointer).toMatchObject({ x: 0.6, y: 0.6, down: true });
  });

  it("captures the pointer while dragging and releases it afterwards", () => {
    const { raw, fire } = setup();
    fire("pointerdown");
    expect(raw.setPointerCapture).toHaveBeenCalledWith(1);
    fire("pointerup");
    expect(raw.releasePointerCapture).toHaveBeenCalledWith(1);
  });

  it("does not clamp positions outside the element (captured drags)", () => {
    const { manager, fire } = setup();
    fire("pointerdown");
    fire("pointermove", { clientX: 400, clientY: -50 });
    const p = manager.getPointer("mouse");
    expect(p?.x).toBeCloseTo(1.5, 12);
    expect(p?.y).toBeCloseTo(-1, 12);
  });

  it("ignores non-primary buttons and non-mouse pointers", () => {
    const { events, fire } = setup();
    fire("pointerdown", { button: 2 });
    fire("pointermove", { pointerType: "touch" });
    fire("pointerdown", { pointerType: "pen" });
    expect(events).toHaveLength(0);
  });

  it("cancels on pointercancel", () => {
    const { events, fire } = setup();
    fire("pointerdown");
    fire("pointercancel");
    expect(types(events)).toEqual(["enter", "down", "cancel"]);
  });

  it("leaving while pressed releases with reason 'lost', then leaves", () => {
    const { events, fire } = setup();
    fire("pointerdown");
    fire("pointerleave");
    expect(types(events)).toEqual(["enter", "down", "up", "leave"]);
    expect(events[2]).toMatchObject({ type: "up", reason: "lost" });
  });

  it("still works if pointer capture throws", () => {
    const { raw, events, fire } = setup();
    raw.setPointerCapture.mockImplementation(() => {
      throw new Error("InvalidPointerId");
    });
    fire("pointerdown");
    expect(types(events)).toEqual(["enter", "down"]);
  });

  it("ignores events for a zero-sized element", () => {
    const manager = new InteractionManager(() => 0);
    const t = fakeTarget();
    t.raw.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 });
    attachMouse(manager, t.target);
    t.fire("pointermove");
    expect(manager.getPointers()).toHaveLength(0);
  });

  it("detaches all listeners", () => {
    const { detach, handlers } = setup();
    expect(handlers.size).toBeGreaterThan(0);
    detach();
    expect(handlers.size).toBe(0);
  });
});
