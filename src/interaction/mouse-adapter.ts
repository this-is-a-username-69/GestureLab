import type { InteractionManager } from "./manager";

const ID = "mouse";

/** Wheel movement in notches (one notch is about 100 pixels), whatever the unit. */
function wheelNotches(e: { deltaY: number; deltaMode: number }): number {
  if (e.deltaMode === 1) return e.deltaY / 3; // lines
  if (e.deltaMode === 2) return e.deltaY; // pages
  return e.deltaY / 100; // pixels
}

/**
 * Feeds mouse input on an element into the InteractionManager, in the same
 * 0..1 view coordinates the hand adapter produces. Touch and pen are ignored
 * for now. Returns a function that removes the listeners.
 */
export function attachMouse(manager: InteractionManager, target: HTMLElement): () => void {
  const position = (e: { clientX: number; clientY: number }): { x: number; y: number } | null => {
    const rect = target.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return null;
    // Not clamped on purpose: while a button is held the pointer is captured and
    // may leave the element, and experiments can use that to drag past an edge.
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  };

  const onEnterOrMove = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse") return;
    const p = position(e);
    if (p) manager.enter(ID, "mouse", p.x, p.y);
  };

  const onDown = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const p = position(e);
    if (!p) return;
    manager.enter(ID, "mouse", p.x, p.y);
    manager.down(ID);
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a convenience; dragging still works without it.
    }
  };

  const onUp = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const p = position(e);
    if (p) manager.move(ID, p.x, p.y);
    manager.up(ID, "released");
    try {
      target.releasePointerCapture(e.pointerId);
    } catch {
      // Already released.
    }
  };

  const onCancel = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse") return;
    manager.cancel(ID);
  };

  const onLeave = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse") return;
    manager.leave(ID, "idle");
  };

  const onWheel = (e: WheelEvent): void => {
    const p = position(e);
    if (!p) return;
    e.preventDefault(); // zoom the experiment instead of scrolling the page
    manager.enter(ID, "mouse", p.x, p.y);
    manager.wheel(ID, wheelNotches(e));
  };

  const handlers: Array<[string, (e: never) => void, AddEventListenerOptions?]> = [
    ["pointerenter", onEnterOrMove],
    ["pointermove", onEnterOrMove],
    ["pointerdown", onDown],
    ["pointerup", onUp],
    ["pointercancel", onCancel],
    ["pointerleave", onLeave],
    ["wheel", onWheel, { passive: false }],
  ];
  for (const [type, handler, options] of handlers) {
    target.addEventListener(type, handler as EventListener, options);
  }
  return () => {
    for (const [type, handler] of handlers) {
      target.removeEventListener(type, handler as EventListener);
    }
  };
}