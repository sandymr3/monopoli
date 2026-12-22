/**
 * Reaching players who can't connect to each other. About one connection in ten is refused by a
 * strict network, but in a room of friends somebody can usually reach both ends. Every peer tells
 * its neighbours who it is connected to; a message for someone out of reach goes through a
 * neighbour who has them. One hop is enough: any room where the host can be reached that way works.
 */
import { Listeners, type Transport } from './transport.ts';

type Frame =
  | { k: 'd'; m: string } // direct
  | { k: 'n'; p: string[] } // my neighbours
  | { k: 'r'; to: string; m: string } // please pass this on
  | { k: 'f'; from: string; m: string }; // passed on

const enc = new TextEncoder();
const dec = new TextDecoder();
/** Larger than any real message (a whole match is about 20 KB); stops a peer flooding others. */
const MAX_BYTES = 512 * 1024;

export class RelayTransport implements Transport {
  private readonly inner: Transport;
  private readonly near = new Map<string, Set<string>>();
  private readonly known = new Set<string>();
  private readonly messages = new Listeners<[string, Uint8Array]>();
  private readonly joins = new Listeners<[string]>();
  private readonly leaves = new Listeners<[string]>();

  constructor(inner: Transport) {
    this.inner = inner;
    inner.onMessage((from, data) => this.receive(from, data));
    inner.onPeerJoin((p) => this.meet(p));
    inner.onPeerLeave((p) => {
      this.near.delete(p);
      this.gossip();
      this.refresh();
    });
    for (const p of inner.peers()) this.meet(p);
  }

  get selfId(): string {
    return this.inner.selfId;
  }
  peers(): readonly string[] {
    return [...this.known];
  }
  isDirect(peer: string): boolean {
    return this.near.has(peer);
  }

  send(to: string, data: Uint8Array): void {
    const m = dec.decode(data);
    if (this.near.has(to)) return this.post(to, { k: 'd', m });
    for (const [via, theirs] of this.near) if (theirs.has(to)) return this.post(via, { k: 'r', to, m });
  }
  onMessage(h: (from: string, data: Uint8Array) => void): void {
    this.messages.add(h);
  }
  onPeerJoin(h: (peer: string) => void): void {
    this.joins.add(h);
  }
  onPeerLeave(h: (peer: string) => void): void {
    this.leaves.add(h);
  }
  close(): void {
    this.inner.close();
  }

  private meet(p: string): void {
    if (!this.near.has(p)) this.near.set(p, new Set());
    this.gossip();
    this.refresh();
  }
  private gossip(): void {
    const p = [...this.near.keys()];
    for (const to of p) this.post(to, { k: 'n', p });
  }
  private refresh(): void {
    const now = new Set(this.near.keys());
    for (const theirs of this.near.values()) for (const p of theirs) if (p !== this.selfId) now.add(p);
    for (const p of [...this.known]) if (!now.has(p)) { this.known.delete(p); this.leaves.emit(p); }
    for (const p of now) if (!this.known.has(p)) { this.known.add(p); this.joins.emit(p); }
  }
  private post(to: string, f: Frame): void {
    this.inner.send(to, enc.encode(JSON.stringify(f)));
  }
  private receive(from: string, data: Uint8Array): void {
    if (data.byteLength > MAX_BYTES) return;
    let f: Frame;
    try {
      f = JSON.parse(dec.decode(data)) as Frame;
    } catch {
      return;
    }
    // A message can beat the news that its sender connected.
    if (!this.near.has(from)) this.meet(from);
    if (f?.k === 'd' && typeof f.m === 'string') this.messages.emit(from, enc.encode(f.m));
    else if (f?.k === 'n' && Array.isArray(f.p)) {
      this.near.set(from, new Set(f.p.filter((x) => typeof x === 'string').slice(0, 64)));
      this.refresh();
    } else if (f?.k === 'r' && typeof f.m === 'string' && this.near.has(f.to)) this.post(f.to, { k: 'f', from, m: f.m });
    else if (f?.k === 'f' && typeof f.m === 'string' && typeof f.from === 'string' && f.from !== this.selfId) this.messages.emit(f.from, enc.encode(f.m));
  }
}
