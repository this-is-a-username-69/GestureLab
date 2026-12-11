/** Minimal typed event emitter. subscribe() returns an unsubscribe function. */
export class Emitter<T> {
  private readonly listeners = new Set<(value: T) => void>();

  subscribe(listener: (value: T) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(value: T): void {
    // Copy first so listeners can unsubscribe while being notified.
    for (const listener of [...this.listeners]) listener(value);
  }
}