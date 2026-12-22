/**
 * How peers reach each other (from carts). The game never touches WebRTC directly: it talks to a
 * Transport, so the same code runs over Trystero in the browser, an in-memory hub in tests, and
 * BroadcastChannel between tabs. Every message is reliable; order is kept per connection, but not
 * between a direct path and a relayed one (see relay.ts), so the game's messages are numbered.
 */
export interface Transport {
  /** This peer's id on the transport (changes per connection; players also carry a stable id). */
  readonly selfId: string;
  /** Peers currently connected to this one. */
  peers(): readonly string[];
  send(to: string, data: Uint8Array): void;
  onMessage(handler: (from: string, data: Uint8Array) => void): void;
  onPeerJoin(handler: (peer: string) => void): void;
  onPeerLeave(handler: (peer: string) => void): void;
  close(): void;
}

/** A clock the network code can schedule on: real time in the browser, virtual in tests. */
export interface Scheduler {
  now(): number;
  after(ms: number, fn: () => void): void;
}

export const realScheduler: Scheduler = {
  // Wall time, not performance.now(), which stops while a phone sleeps.
  now: () => Date.now(),
  after: (ms, fn) => void setTimeout(fn, ms),
};

/** Fan-out helper with the same semantics every transport needs. */
export class Listeners<A extends unknown[]> {
  private readonly list: ((...args: A) => void)[] = [];
  add(fn: (...args: A) => void): void {
    this.list.push(fn);
  }
  emit(...args: A): void {
    for (const fn of this.list) fn(...args);
  }
}
