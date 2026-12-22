/**
 * Transports that need no network at all.
 *
 * - `BroadcastTransport`: peers are tabs of the same browser, talking over a BroadcastChannel
 *   named after the room. Used by `?net=local` and the two-tab e2e test, so the whole online
 *   flow (create, join by code, play, migrate) is testable without signalling relays.
 * - `SoloTransport`: no peers, ever. Solo play is a room of one with bots.
 */
import { Listeners, type Transport } from './transport.ts';

type Frame =
  | { k: 'hi' | 'hi-back' | 'beat' | 'bye'; from: string; to?: string }
  | { k: 'm'; from: string; to: string; d: Uint8Array };

/**
 * A peer that has said nothing for this long is gone (a tab that crashed without a bye; a closed
 * tab says bye). Generous, because a busy tab (software rendering on CI, a hidden tab's 1 Hz
 * timers) can stall its main thread for seconds without having left.
 */
const PEER_TIMEOUT_MS = 20_000;
const BEAT_MS = 1000;

export function randomPeerId(): string {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class BroadcastTransport implements Transport {
  readonly selfId: string;
  private readonly bc: InstanceType<typeof BroadcastChannel>;
  private readonly seen = new Map<string, number>();
  private readonly messages = new Listeners<[string, Uint8Array]>();
  private readonly joins = new Listeners<[string]>();
  private readonly leaves = new Listeners<[string]>();
  private readonly beat: ReturnType<typeof setInterval>;
  private closed = false;
  private lastSweep = Date.now();

  constructor(room: string, selfId = randomPeerId()) {
    this.selfId = selfId;
    this.bc = new BroadcastChannel(`meridian:${room}`);
    this.bc.onmessage = (e: { data: unknown }) => this.receive(e.data as Frame);
    this.post({ k: 'hi', from: selfId });
    this.beat = setInterval(() => {
      this.post({ k: 'beat', from: this.selfId });
      this.sweep();
    }, BEAT_MS);
  }

  /**
   * Drops peers silent for PEER_TIMEOUT_MS of the time this tab was running. A gap between our
   * own beats is a stall of ours (a long frame, a throttled hidden tab), not their silence: the
   * peers' beats are still queued behind it, and this timer can fire before they are read. So
   * that gap is not counted, or a tab would drop a peer that never left after any long stall
   * (and a host that drops a guest stops sending to it for good).
   */
  sweep(now = Date.now()): void {
    const stalled = now - this.lastSweep - BEAT_MS;
    this.lastSweep = now;
    if (stalled > BEAT_MS) for (const [id, t] of this.seen) this.seen.set(id, t + stalled);
    for (const [id, t] of this.seen) if (now - t > PEER_TIMEOUT_MS) this.drop(id);
  }

  peers(): readonly string[] {
    return [...this.seen.keys()];
  }

  send(to: string, data: Uint8Array): void {
    if (this.seen.has(to)) this.post({ k: 'm', from: this.selfId, to, d: data });
  }

  onMessage(handler: (from: string, data: Uint8Array) => void): void {
    this.messages.add(handler);
  }
  onPeerJoin(handler: (peer: string) => void): void {
    this.joins.add(handler);
  }
  onPeerLeave(handler: (peer: string) => void): void {
    this.leaves.add(handler);
  }

  close(): void {
    if (this.closed) return;
    this.post({ k: 'bye', from: this.selfId });
    this.closed = true;
    clearInterval(this.beat);
    this.bc.close();
  }

  private post(f: Frame): void {
    if (!this.closed) this.bc.postMessage(f);
  }

  private receive(f: Frame): void {
    if (this.closed || f.from === this.selfId || (f.to !== undefined && f.to !== this.selfId)) return;
    if (f.k === 'bye') return this.drop(f.from);
    const known = this.seen.has(f.from);
    this.seen.set(f.from, Date.now());
    if (f.k === 'hi') this.post({ k: 'hi-back', from: this.selfId, to: f.from });
    if (!known) this.joins.emit(f.from);
    if (f.k === 'm') this.messages.emit(f.from, f.d);
  }

  private drop(id: string): void {
    if (this.seen.delete(id)) this.leaves.emit(id);
  }
}

export class SoloTransport implements Transport {
  readonly selfId = 'solo';
  peers(): readonly string[] {
    return [];
  }
  send(): void {}
  onMessage(): void {}
  onPeerJoin(): void {}
  onPeerLeave(): void {}
  close(): void {}
}
