import { describe, it, expect } from "vitest";
import { DiscBoard, type Disc } from "./disc-board";
import type { InteractionEvent, PointerState } from "../../interaction/manager";

const pointer = (x: number, y: number, down: boolean, id = "p"): PointerState => ({ id, kind: "mouse", x, y, down });
const ev = (type: InteractionEvent["type"], p: PointerState): InteractionEvent =>
  (type === "up"
    ? { type, pointer: p, reason: "released", timestamp: 0 }
    : type === "leave"
      ? { type, pointer: p, reason: "idle", timestamp: 0 }
      : { type, pointer: p, timestamp: 0 }) as InteractionEvent;

function board(): { board: DiscBoard; a: Disc; b: Disc } {
  const a: Disc = { x: 0.3, y: 0.5, r: 0.1, color: "a" };
  const b: Disc = { x: 0.7, y: 0.5, r: 0.1, color: "b" };
  const board = new DiscBoard([a, b]);
  board.setAspect(1);
  return { board, a, b };
}

describe("DiscBoard", () => {
  it("grabs a disc under the pointer and drags it with the original offset", () => {
    const { board: bd, a } = board();
    bd.handle(ev("down", pointer(0.32, 0.5, true)));
    expect(bd.isGrabbed(a)).toBe(true);
    bd.handle(ev("move", pointer(0.52, 0.6, true)));
    expect(a.x).toBeCloseTo(0.5, 12); // 0.3 + (0.52 - 0.32)
    expect(a.y).toBeCloseTo(0.6, 12);
  });

  it("ignores a press outside every disc", () => {
    const { board: bd } = board();
    bd.handle(ev("down", pointer(0.5, 0.1, true)));
    expect(bd.grabCount()).toBe(0);
  });

  it("does not move discs when the pointer moves without being down", () => {
    const { board: bd, a } = board();
    bd.handle(ev("move", pointer(0.3, 0.5, false)));
    expect(a.x).toBe(0.3);
  });

  it("keeps the disc where it was dropped on release", () => {
    const { board: bd, a } = board();
    bd.handle(ev("down", pointer(0.3, 0.5, true)));
    bd.handle(ev("move", pointer(0.4, 0.5, true)));
    bd.handle(ev("up", pointer(0.4, 0.5, false)));
    expect(bd.isGrabbed(a)).toBe(false);
    bd.handle(ev("move", pointer(0.9, 0.9, false)));
    expect(a.x).toBeCloseTo(0.4, 12);
  });

  it("restores the start position on cancel", () => {
    const { board: bd, a } = board();
    bd.handle(ev("down", pointer(0.3, 0.5, true)));
    bd.handle(ev("move", pointer(0.6, 0.2, true)));
    bd.handle(ev("cancel", pointer(0.6, 0.2, false)));
    expect([a.x, a.y]).toEqual([0.3, 0.5]);
    expect(bd.grabCount()).toBe(0);
  });

  it("releases a grab when the pointer leaves", () => {
    const { board: bd } = board();
    bd.handle(ev("down", pointer(0.3, 0.5, true)));
    bd.handle(ev("leave", pointer(0.3, 0.5, false)));
    expect(bd.grabCount()).toBe(0);
  });

  it("two pointers cannot grab the same disc", () => {
    const { board: bd } = board();
    bd.handle(ev("down", pointer(0.3, 0.5, true, "one")));
    bd.handle(ev("down", pointer(0.31, 0.5, true, "two")));
    expect(bd.grabCount()).toBe(1);
  });

  it("two pointers can drag two discs", () => {
    const { board: bd, a, b } = board();
    bd.handle(ev("down", pointer(0.3, 0.5, true, "one")));
    bd.handle(ev("down", pointer(0.7, 0.5, true, "two")));
    bd.handle(ev("move", pointer(0.2, 0.5, true, "one")));
    bd.handle(ev("move", pointer(0.8, 0.5, true, "two")));
    expect([a.x, b.x]).toEqual([0.2, 0.8]);
  });

  it("picks the nearest of overlapping discs", () => {
    const near: Disc = { x: 0.5, y: 0.5, r: 0.2, color: "near" };
    const far: Disc = { x: 0.6, y: 0.5, r: 0.2, color: "far" };
    const bd = new DiscBoard([far, near]);
    bd.setAspect(1);
    bd.handle(ev("down", pointer(0.52, 0.5, true)));
    expect(bd.isGrabbed(near)).toBe(true);
    expect(bd.isGrabbed(far)).toBe(false);
  });

  it("clamps dragged discs to the view", () => {
    const { board: bd, a } = board();
    bd.handle(ev("down", pointer(0.3, 0.5, true)));
    bd.handle(ev("move", pointer(5, -5, true)));
    expect([a.x, a.y]).toEqual([1, 0]);
  });

  it("hit-tests in screen space, so discs stay round on a wide view", () => {
    const disc: Disc = { x: 0.5, y: 0.5, r: 0.1, color: "d" };
    const bd = new DiscBoard([disc]);
    bd.setAspect(2); // view is twice as wide as tall: radius 0.1 width = 0.2 height
    bd.handle(ev("down", pointer(0.5, 0.65, true))); // 0.15 of the height away: inside
    expect(bd.grabCount()).toBe(1);
    bd.handle(ev("up", pointer(0.5, 0.65, false)));
    bd.handle(ev("down", pointer(0.5, 0.75, true))); // 0.25 of the height away: outside
    expect(bd.grabCount()).toBe(0);
  });
});
