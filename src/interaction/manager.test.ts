import { describe, it, expect, vi } from "vitest";
import { InteractionManager, type InteractionEvent } from "./manager";

function setup() {
  let clock = 0;
  const manager = new InteractionManager(() => ++clock);
  const events: InteractionEvent[] = [];
  manager.subscribe((e) => events.push(e));
  return { manager, events };
}

const types = (events: InteractionEvent[]): string[] => events.map((e) => e.type);

describe("InteractionManager lifecycle", () => {
  it("emits enter, move, down, up, leave in order", () => {
    const { manager, events } = setup();
    manager.enter("p", "mouse", 0.1, 0.1);
    manager.move("p", 0.2, 0.2);
    manager.down("p");
    manager.up("p", "released");
    manager.leave("p", "idle");
    expect(types(events)).toEqual(["enter", "move", "down", "up", "leave"]);
    expect(events[2]?.pointer).toMatchObject({ x: 0.2, y: 0.2, down: true });
    expect(events[3]).toMatchObject({ type: "up", reason: "released" });
    expect(events[3]?.pointer.down).toBe(false);
  });

  it("timestamps events with the injected clock", () => {
    const { manager, events } = setup();
    manager.enter("p", "mouse", 0, 0);
    manager.move("p", 1, 1);
    expect(events.map((e) => e.timestamp)).toEqual([1, 2]);
  });

  it("treats a second enter as a move", () => {
    const { manager, events } = setup();
    manager.enter("p", "hand", 0.1, 0.1);
    manager.enter("p", "hand", 0.3, 0.3);
    expect(types(events)).toEqual(["enter", "move"]);
    expect(manager.getPointer("p")).toMatchObject({ x: 0.3, y: 0.3 });
  });

  it("ignores calls that do not fit the current state", () => {
    const { manager, events } = setup();
    manager.move("ghost", 0.5, 0.5);
    manager.down("ghost");
    manager.up("ghost", "released");
    manager.cancel("ghost");
    manager.leave("ghost", "idle");
    manager.enter("p", "mouse", 0, 0);
    manager.up("p", "released"); // not down
    manager.cancel("p"); // not down
    manager.down("p");
    manager.down("p"); // already down
    expect(types(events)).toEqual(["enter", "down"]);
  });

  it("does not emit move when the position is unchanged", () => {
    const { manager, events } = setup();
    manager.enter("p", "mouse", 0.5, 0.5);
    manager.move("p", 0.5, 0.5);
    expect(types(events)).toEqual(["enter"]);
  });

  it("ignores non-finite coordinates", () => {
    const { manager, events } = setup();
    manager.enter("p", "mouse", Number.NaN, 0);
    expect(events).toHaveLength(0);
    manager.enter("p", "mouse", 0, 0);
    manager.move("p", Number.NaN, 1);
    expect(types(events)).toEqual(["enter"]);
    expect(manager.getPointer("p")).toMatchObject({ x: 0, y: 0 });
  });

  it("cancel ends a grab without an up event", () => {
    const { manager, events } = setup();
    manager.enter("p", "hand", 0, 0);
    manager.down("p");
    manager.cancel("p");
    expect(types(events)).toEqual(["enter", "down", "cancel"]);
    expect(manager.getPointer("p")?.down).toBe(false);
  });

  it("releases a grab with reason 'lost' when the pointer leaves while down", () => {
    const { manager, events } = setup();
    manager.enter("p", "hand", 0.4, 0.4);
    manager.down("p");
    manager.leave("p", "lost");
    expect(types(events)).toEqual(["enter", "down", "up", "leave"]);
    expect(events[2]).toMatchObject({ type: "up", reason: "lost" });
    expect(events[3]).toMatchObject({ type: "leave", reason: "lost" });
    expect(manager.getPointer("p")).toBeUndefined();
  });

  it("tracks several pointers independently", () => {
    const { manager } = setup();
    manager.enter("a", "hand", 0.1, 0.1);
    manager.enter("b", "hand", 0.9, 0.9);
    manager.down("a");
    expect(manager.getPointer("a")?.down).toBe(true);
    expect(manager.getPointer("b")?.down).toBe(false);
    expect(manager.getPointers().map((p) => p.id).sort()).toEqual(["a", "b"]);
  });

  it("hands out copies, not internal state", () => {
    const { manager, events } = setup();
    manager.enter("p", "mouse", 0.1, 0.1);
    const snapshot = manager.getPointer("p");
    if (snapshot) snapshot.x = 99;
    (events[0]?.pointer as { x: number }).x = 77;
    expect(manager.getPointer("p")?.x).toBe(0.1);
  });
});

describe("InteractionManager wheel", () => {
  it("emits wheel events for an active pointer", () => {
    const { manager, events } = setup();
    manager.enter("p", "mouse", 0.3, 0.4);
    manager.wheel("p", -1);
    expect(events[1]).toMatchObject({ type: "wheel", delta: -1 });
    expect(events[1]?.pointer).toMatchObject({ x: 0.3, y: 0.4 });
  });

  it("ignores wheel events for unknown pointers, zero and non-finite deltas", () => {
    const { manager, events } = setup();
    manager.wheel("ghost", 1);
    manager.enter("p", "mouse", 0, 0);
    manager.wheel("p", 0);
    manager.wheel("p", Number.NaN);
    expect(types(events)).toEqual(["enter"]);
  });
});

describe("InteractionManager listeners", () => {
  it("supports unsubscribe, including during dispatch", () => {
    const manager = new InteractionManager();
    const calls: string[] = [];
    const offA = manager.subscribe(() => {
      calls.push("a");
      offA();
    });
    manager.subscribe(() => calls.push("b"));
    manager.enter("p", "mouse", 0, 0);
    manager.move("p", 1, 1);
    expect(calls).toEqual(["a", "b", "b"]);
  });

  it("isolates a throwing listener from the others and from pointer state", () => {
    const manager = new InteractionManager();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const seen: string[] = [];
    manager.subscribe(() => {
      throw new Error("boom");
    });
    manager.subscribe((e) => seen.push(e.type));
    manager.enter("p", "mouse", 0, 0);
    manager.down("p");
    expect(seen).toEqual(["enter", "down"]);
    expect(manager.getPointer("p")?.down).toBe(true);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});