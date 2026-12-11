import { describe, it, expect, vi } from "vitest";
import { Emitter } from "./emitter";

describe("Emitter", () => {
  it("notifies subscribers and supports unsubscribe", () => {
    const emitter = new Emitter<number>();
    const listener = vi.fn();
    const unsubscribe = emitter.subscribe(listener);
    emitter.emit(1);
    unsubscribe();
    emitter.emit(2);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(1);
  });

  it("allows a listener to unsubscribe during emit", () => {
    const emitter = new Emitter<number>();
    const calls: string[] = [];
    const unsubscribeA = emitter.subscribe(() => {
      calls.push("a");
      unsubscribeA();
    });
    emitter.subscribe(() => calls.push("b"));
    emitter.emit(1);
    emitter.emit(2);
    expect(calls).toEqual(["a", "b", "b"]);
  });
});