import type { InteractionManager } from "./manager";

const ID = "keyboard";
const STEP = 0.02; // fraction of the view per key press
const BIG_STEP = 0.1; // with Shift

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Keyboard fallback for pointer input on a focusable element:
 *   arrow keys move the pointer (Shift: larger steps), Space or Enter grab and
 *   release, Escape cancels a grab, + and - zoom. Losing focus removes the pointer.
 * Returns a function that removes the listeners.
 */
export function attachKeyboard(manager: InteractionManager, target: HTMLElement): () => void {
  const ensure = (): { x: number; y: number } => {
    const existing = manager.getPointer(ID);
    if (existing) return existing;
    manager.enter(ID, "mouse", 0.5, 0.5);
    return { x: 0.5, y: 0.5 };
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const step = e.shiftKey ? BIG_STEP : STEP;
    let dx = 0;
    let dy = 0;
    switch (e.key) {
      case "ArrowLeft":
        dx = -step;
        break;
      case "ArrowRight":
        dx = step;
        break;
      case "ArrowUp":
        dy = -step;
        break;
      case "ArrowDown":
        dy = step;
        break;
      case " ":
      case "Enter":
        e.preventDefault();
        if (!e.repeat) {
          ensure();
          manager.down(ID);
        }
        return;
      case "Escape":
        manager.cancel(ID);
        return;
      default:
        return;
      case "+":
      case "=":
        e.preventDefault();
        ensure();
        manager.wheel(ID, -1); // zoom in
        return;
      case "-":
      case "_":
        e.preventDefault();
        ensure();
        manager.wheel(ID, 1); // zoom out
        return;
    }
    e.preventDefault();
    const p = ensure();
    manager.move(ID, clamp01(p.x + dx), clamp01(p.y + dy));
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      manager.up(ID, "released");
    }
  };

  const onBlur = (): void => manager.leave(ID, "idle");

  const handlers: Array<[string, EventListener]> = [
    ["keydown", onKeyDown as EventListener],
    ["keyup", onKeyUp as EventListener],
    ["blur", onBlur],
  ];
  for (const [type, handler] of handlers) target.addEventListener(type, handler);
  return () => {
    for (const [type, handler] of handlers) target.removeEventListener(type, handler);
  };
}