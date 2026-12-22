/**
 * Online play (from carts): Trystero finds the other players through free public relays and opens
 * a direct WebRTC connection to each. Loaded only when somebody goes online.
 *
 * A TURN relay for the strictest networks can be added at build time with VITE_TURN_URLS,
 * VITE_TURN_USERNAME and VITE_TURN_CREDENTIAL. They end up in the public page, so use
 * credentials that are limited and can be replaced.
 */
import { joinRoom, type Room } from 'trystero';
import { Listeners, type Transport } from '@meridian/net';

/** Namespaces our rooms on the public relays. */
const APP_ID = 'meridian-board-game-v1';
type Bytes = Uint8Array<ArrayBuffer>;

const env = import.meta.env as Record<string, string | undefined>;
const turnConfig = env.VITE_TURN_URLS
  ? [{ urls: env.VITE_TURN_URLS.split(','), username: env.VITE_TURN_USERNAME ?? '', credential: env.VITE_TURN_CREDENTIAL ?? '' }]
  : undefined;

export class TrysteroTransport implements Transport {
  readonly selfId: string;
  private readonly room: Room;
  private readonly post: (data: Bytes, opts: { target: string }) => Promise<void>;
  private readonly messages = new Listeners<[string, Uint8Array]>();
  private readonly joins = new Listeners<[string]>();
  private readonly leaves = new Listeners<[string]>();
  private readonly here = new Set<string>();

  private constructor(room: Room, selfId: string, onBlocked: () => void) {
    this.room = room;
    this.selfId = selfId;
    const action = room.makeAction<Bytes>('m');
    this.post = action.send;
    action.onMessage((data, ctx) => this.messages.emit(ctx.peerId, bytes(data)));
    room.onPeerJoin(({ peerId }) => {
      this.here.add(peerId);
      this.joins.emit(peerId);
    });
    room.onPeerLeave(({ peerId }) => {
      if (this.here.delete(peerId)) this.leaves.emit(peerId);
    });
    room.onError((e) => {
      if (e.code === 'peer-connect-failed') onBlocked();
    });
  }

  /** `onBlocked` runs when another player was found but the network refused a direct connection. */
  static async join(code: string, onBlocked: () => void): Promise<TrysteroTransport> {
    const room = joinRoom({ appId: APP_ID, ...(turnConfig && { turnConfig }) }, code);
    const self = await room.getSelf();
    return new TrysteroTransport(room, self.peerId, onBlocked);
  }

  peers(): readonly string[] {
    return [...this.here];
  }
  send(to: string, data: Uint8Array): void {
    if (this.here.has(to)) void this.post(data as Bytes, { target: to }).catch(() => {});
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
    void this.room.leave();
  }
}

function bytes(d: unknown): Uint8Array {
  if (d instanceof Uint8Array) return d;
  if (d instanceof ArrayBuffer) return new Uint8Array(d);
  if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  return new Uint8Array(0);
}
