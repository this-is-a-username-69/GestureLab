export type PointerKind = "mouse" | "hand";

export interface PointerState {
  id: string;
  kind: PointerKind;
  /** View coordinates, 0..1 with y downwards. */
  x: number;
  y: number;
  /** True while the pointer is selecting or grabbing (mouse button down, pinch). */
  down: boolean;
}

export type UpReason = "released" | "lost";
export type LeaveReason = "paused" | "lost" | "idle";

export type InteractionEvent =
  | { type: "enter"; pointer: PointerState; timestamp: number }
  | { type: "move"; pointer: PointerState; timestamp: number }
  | { type: "down"; pointer: PointerState; timestamp: number }
  | { type: "up"; pointer: PointerState; reason: UpReason; timestamp: number }
  | { type: "cancel"; pointer: PointerState; timestamp: number }
    /** Scroll or zoom request. delta is in wheel notches: positive scrolls down
   *  (zooms out), negative scrolls up (zooms in). */
  | { type: "wheel"; pointer: PointerState; delta: number; timestamp: number }
  | { type: "leave"; pointer: PointerState; reason: LeaveReason; timestamp: number };

export type InteractionListener = (event: InteractionEvent) => void;

/**
 * The single place where input becomes standardized interaction events.
 * Adapters (mouse, hand) call these methods; experiments only subscribe.
 * The manager enforces the pointer lifecycle, so adapters can be sloppy:
 * enter, then move/down/up/cancel any number of times, then leave. Calls that
 * do not fit the current state are ignored, and leaving while down always emits
 * "up" first, so an experiment never keeps a grabbed object by accident.
 */
export class InteractionManager {
  private readonly pointers = new Map<string, PointerState>();
  private readonly listeners = new Set<InteractionListener>();

  constructor(private readonly now: () => number = () => performance.now()) {}

  subscribe(listener: InteractionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getPointer(id: string): PointerState | undefined {
    const pointer = this.pointers.get(id);
    return pointer ? { ...pointer } : undefined;
  }

  getPointers(): PointerState[] {
    return [...this.pointers.values()].map((p) => ({ ...p }));
  }

  /** Makes the pointer active at (x, y). Already active: behaves like move(). */
  enter(id: string, kind: PointerKind, x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (this.pointers.has(id)) {
      this.move(id, x, y);
      return;
    }
    const pointer: PointerState = { id, kind, x, y, down: false };
    this.pointers.set(id, pointer);
    this.emit({ type: "enter", pointer: { ...pointer }, timestamp: this.now() });
  }

  move(id: string, x: number, y: number): void {
    const pointer = this.pointers.get(id);
    if (!pointer || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (pointer.x === x && pointer.y === y) return;
    pointer.x = x;
    pointer.y = y;
    this.emit({ type: "move", pointer: { ...pointer }, timestamp: this.now() });
  }

  down(id: string): void {
    const pointer = this.pointers.get(id);
    if (!pointer || pointer.down) return;
    pointer.down = true;
    this.emit({ type: "down", pointer: { ...pointer }, timestamp: this.now() });
  }

  up(id: string, reason: UpReason): void {
    const pointer = this.pointers.get(id);
    if (!pointer || !pointer.down) return;
    pointer.down = false;
    this.emit({ type: "up", pointer: { ...pointer }, reason, timestamp: this.now() });
  }

  /** Abort the current grab without completing it (the closed-fist gesture). */
  cancel(id: string): void {
    const pointer = this.pointers.get(id);
    if (!pointer || !pointer.down) return;
    pointer.down = false;
    this.emit({ type: "cancel", pointer: { ...pointer }, timestamp: this.now() });
  }
  
  wheel(id: string, delta: number): void {
    const pointer = this.pointers.get(id);
    if (!pointer || !Number.isFinite(delta) || delta === 0) return;
    this.emit({ type: "wheel", pointer: { ...pointer }, delta, timestamp: this.now() });
  }

  leave(id: string, reason: LeaveReason): void {
    const pointer = this.pointers.get(id);
    if (!pointer) return;
    this.up(id, "lost");
    this.pointers.delete(id);
    this.emit({ type: "leave", pointer: { ...pointer, down: false }, reason, timestamp: this.now() });
  }

  private emit(event: InteractionEvent): void {
    // Copy first so listeners can unsubscribe; one failing listener must not
    // stop the others or corrupt pointer state.
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch (error) {
        console.error("Interaction listener failed", error);
      }
    }
  }
}