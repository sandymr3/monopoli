/** What peers say to each other: JSON, checked on arrival. Nothing here is trusted. */
import { isLink, type Action, type ChainHead, type GameEvent, type GameState, type Reveal, type Side } from '@meridian/game';
import type { RoomState } from './room.ts';

/** Bump with every breaking change: different versions can't share a room. */
export const PROTOCOL_VERSION = 2;

export interface Draw {
  n: number;
  reveals: Reveal[];
  /** People who were connected but didn't answer in time. */
  missing: string[];
}

/** One numbered step of the match, the same for everyone. */
export interface Entry {
  seq: number;
  p: number;
  a: Action;
  at: number;
  draw?: Draw;
  /** The digest of the match afterwards, so everyone can tell they agree. */
  hash: string;
}

export interface FeedItem {
  seq: number;
  at: number;
  e: GameEvent;
}

export interface ChatLine {
  id: number;
  /** Who said it; null for a notice from the room. */
  pid: string | null;
  name: string;
  avatar: number;
  text: string;
  /** Wall-clock time (ms) on the host. */
  at: number;
}

/** Everything a player needs to be up to date. */
export interface Sync {
  match: number;
  seq: number;
  state: GameState;
  draws: number;
  chains: Record<string, ChainHead>;
  feed: FeedItem[];
}

export type RejectReason = 'version' | 'locked' | 'full' | 'kicked' | 'taken';

export type Message =
  | { t: 'hello'; v: number; build: string; pid: string; auth: string; name: string; avatar: number; token: number; commit: string }
  | { t: 'reject'; reason: RejectReason }
  | { t: 'room'; room: RoomState; seq: number; backing: number }
  | { t: 'sync'; term: number; sync: Sync | null; chat: ChatLine[]; now: number }
  | { t: 'ask' } // send me a sync
  | { t: 'ahead'; sync: Sync } // to a new host: I have seen more of the match than you
  | { t: 'beat'; term: number; seq: number; hash: string; now: number }
  | { t: 'alive' }
  | { t: 'entry'; term: number; e: Entry }
  | { t: 'act'; id: number; a: Action; key: string }
  | { t: 'refuse'; id: number; why: string }
  | { t: 'draw'; term: number; n: number; host: Reveal; k: Record<string, number> }
  | { t: 'reveal'; n: number; k: number; value: string }
  | { t: 'profile'; name: string; avatar: number; token: number }
  | { t: 'seat'; play: boolean }
  | { t: 'say'; text: string }
  | { t: 'chat'; line: ChatLine }
  | { t: 'react'; r: number }
  | { t: 'reacted'; pid: string; r: number }
  | { t: 'typing'; on: boolean }
  | { t: 'typed'; pid: string; on: boolean }
  | { t: 'bye' };

const enc = new TextEncoder();
const dec = new TextDecoder();
export const encode = (m: Message): Uint8Array => enc.encode(JSON.stringify(m));
export function decode(data: Uint8Array): Message | null {
  try {
    const m = JSON.parse(dec.decode(data)) as Message | null;
    return m && typeof m === 'object' && typeof m.t === 'string' ? m : null;
  } catch {
    return null;
  }
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : -1);
const side = (v: unknown): Side => {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Side>;
  return { cash: num(o.cash), spaces: Array.isArray(o.spaces) ? o.spaces.slice(0, 40).map(num) : [], cards: num(o.cards), pardons: num(o.pardons) };
};

/** A player's action from the network, rebuilt with only the fields it should have. */
export function cleanAction(v: unknown): Action | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  switch (o.t) {
    case 'roll': case 'buy': case 'decline': case 'pass': case 'end': case 'payJail': case 'useCard': case 'payRent': case 'pardon': case 'bankrupt': case 'resign':
      return { t: o.t };
    case 'bid':
      return { t: 'bid', amount: num(o.amount) };
    case 'build': case 'sell': case 'sellGroup': case 'mortgage': case 'unmortgage':
      return { t: o.t, space: num(o.space) };
    case 'accept': case 'reject': case 'cancel':
      return { t: o.t, id: num(o.id) };
    case 'offer':
      return { t: 'offer', to: num(o.to), give: side(o.give), want: side(o.want), ...(typeof o.counterTo === 'number' && { counterTo: num(o.counterTo) }) };
    default:
      return null;
  }
}

/** Actions that answer one particular moment: refused if the match has moved on since the click. */
export const MOMENTARY: ReadonlySet<Action['t']> = new Set(['roll', 'buy', 'decline', 'end', 'payJail', 'useCard', 'payRent', 'pardon', 'bankrupt']);
export const isReveal = (r: unknown): r is Reveal => {
  const o = r as Reveal | null;
  return !!o && typeof o.pid === 'string' && Number.isInteger(o.k) && isLink(o.value);
};
