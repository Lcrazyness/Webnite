/** One event system for everything: `events.on('playerLanded', fn)`. */
export class Events {
  #listeners = new Map();

  /** @param {string} name @param {(data: any) => void} listener @returns {() => void} unsubscribe */
  on(name, listener) {
    if (!this.#listeners.has(name)) this.#listeners.set(name, new Set());
    this.#listeners.get(name).add(listener);
    return () => this.#listeners.get(name)?.delete(listener);
  }

  emit(name, data) {
    const set = this.#listeners.get(name);
    if (set) for (const listener of set) listener(data);
  }
}
