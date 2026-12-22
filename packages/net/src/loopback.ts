/**
 * In-memory transport for headless tests: every peer on one hub, a virtual clock, and optional
 * per-message latency, jitter and loss from a seeded RNG (the "chaos" link),
 * so an 8-player match on a bad link runs in a unit test in seconds, reproducibly.
 */
import { Listeners, type Scheduler, type Transport } from './transport.ts';

/** Mulberry32: small and repeatable, for tests only. */
class Random {
  private a: number;
  constructor(seed: number) {
    this.a = seed >>> 0;
  }
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo);
  }
}

export interface LinkConditions {
  /** One-way latency (ms). */
  latency: number;
  /** ± uniform jitter (ms). Jitter reorders unreliable packets naturally. */
  jitter: number;
  /** Probability a packet is lost and sent again (an extra round trip). Nothing is lost for good. */
  loss: number;
}

export const PERFECT: LinkConditions = { latency: 0, jitter: 0, loss: 0 };

/** Virtual time: nothing happens until the test advances it. */
export class VirtualClock implements Scheduler {
  private t = 0;
  private readonly queue: { at: number; seq: number; fn: () => void }[] = [];
  private seq = 0;
  now(): number {
    return this.t;
  }
  after(ms: number, fn: () => void): void {
    this.queue.push({ at: this.t + Math.max(0, ms), seq: this.seq++, fn });
  }
  /** Runs everything due up to now + ms, in time order (ties: scheduling order). */
  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      let best = -1;
      for (let i = 0; i < this.queue.length; i++) {
        const q = this.queue[i]!;
        if (q.at > end) continue;
        if (best < 0 || q.at < this.queue[best]!.at || (q.at === this.queue[best]!.at && q.seq < this.queue[best]!.seq)) best = i;
      }
      if (best < 0) break;
      const [q] = this.queue.splice(best, 1);
      this.t = Math.max(this.t, q!.at);
      q!.fn();
    }
    this.t = end;
  }
}

interface Node {
  transport: LoopbackTransport;
  alive: boolean;
}

export class LoopbackHub {
  readonly clock: VirtualClock;
  private readonly rng: Random;
  private readonly nodes = new Map<string, Node>();
  private next = 0;
  conditions: LinkConditions;
  /** Bytes sent per peer per channel, for bandwidth assertions. */
  readonly sent = new Map<string, number>();

  constructor(opts: { clock?: VirtualClock; seed?: number; conditions?: LinkConditions } = {}) {
    this.clock = opts.clock ?? new VirtualClock();
    this.rng = new Random(opts.seed ?? 1);
    this.conditions = opts.conditions ?? PERFECT;
  }

  /** Adds a peer; everyone already on the hub sees it join (and it sees them). */
  connect(id = `peer${this.next++}`): LoopbackTransport {
    const t = new LoopbackTransport(this, id);
    const others = [...this.nodes.values()].filter((n) => n.alive);
    this.nodes.set(id, { transport: t, alive: true });
    // Joins arrive after one latency, like a signalling round trip.
    this.clock.after(this.conditions.latency, () => {
      for (const o of others) {
        if (!o.alive || !this.nodes.get(id)?.alive || !this.canReach(id, o.transport.selfId)) continue;
        o.transport.joined.emit(id);
        t.joined.emit(o.transport.selfId);
      }
    });
    return t;
  }

  /** Drops a peer as if its tab closed: everyone else sees it leave. */
  disconnect(id: string): void {
    const n = this.nodes.get(id);
    if (!n || !n.alive) return;
    n.alive = false;
    for (const o of this.nodes.values()) if (o.alive && this.canReach(id, o.transport.selfId)) this.clock.after(this.conditions.latency, () => o.alive && o.transport.left.emit(id));
  }

  peersOf(id: string): string[] {
    return [...this.nodes.entries()].filter(([k, n]) => k !== id && n.alive && this.canReach(k, id)).map(([k]) => k);
  }

  /** Last delivery time per (from, to) reliable link, so reliable traffic stays in order. */
  private readonly reliableAt = new Map<string, number>();

  deliver(from: string, to: string, data: Uint8Array): void {
    if (!this.nodes.get(from)?.alive || !this.canReach(from, to)) return;
    this.sent.set(from, (this.sent.get(from) ?? 0) + data.byteLength);
    const c = this.conditions;
    const copy = data.slice();
    const delay = () => c.latency + (c.jitter ? this.rng.range(-c.jitter, c.jitter) : 0);
    const arrive = () => {
      const n = this.nodes.get(to);
      if (n?.alive && this.nodes.get(from)?.alive) n.transport.message.emit(from, copy);
    };
    // Lost packets are retransmitted: an extra round trip, but never out of order.
    const d = delay() + (this.rng.next() < c.loss ? 2 * c.latency : 0);
    const key = `${from}>${to}`;
    const at = Math.max(this.clock.now() + d, this.reliableAt.get(key) ?? 0);
    this.reliableAt.set(key, at);
    this.clock.after(at - this.clock.now(), arrive);
  }

  private readonly blocked = new Set<string>();
  /** Two peers that can't connect to each other directly (strict networks): call before they join. */
  block(a: string, b: string): void {
    this.blocked.add(`${a}|${b}`).add(`${b}|${a}`);
  }
  canReach(a: string, b: string): boolean {
    return !this.blocked.has(`${a}|${b}`);
  }
}

export class LoopbackTransport implements Transport {
  readonly message = new Listeners<[string, Uint8Array]>();
  readonly joined = new Listeners<[string]>();
  readonly left = new Listeners<[string]>();
  private readonly hub: LoopbackHub;
  readonly selfId: string;

  constructor(hub: LoopbackHub, selfId: string) {
    this.hub = hub;
    this.selfId = selfId;
  }
  peers(): readonly string[] {
    return this.hub.peersOf(this.selfId);
  }
  send(to: string, data: Uint8Array): void {
    this.hub.deliver(this.selfId, to, data);
  }
  onMessage(h: (from: string, data: Uint8Array) => void): void {
    this.message.add(h);
  }
  onPeerJoin(h: (peer: string) => void): void {
    this.joined.add(h);
  }
  onPeerLeave(h: (peer: string) => void): void {
    this.left.add(h);
  }
  close(): void {
    this.hub.disconnect(this.selfId);
  }
}
