/**
 * What the screens read. `live` is the match itself; `shown` is the match as far as the
 * animations have got, so balances change when the money lands. The presenter moves `shown`
 * towards `live`; buttons only act once the two agree.
 */
import { create } from 'zustand';
import type { ChatLine, FeedItem, Role, RoomState, Table } from '@meridian/net';
import type { Deck, EventKind, GameState, Group, PayReason } from '@meridian/game';

export type Failure = 'version' | 'locked' | 'full' | 'kicked' | 'taken' | 'nobody' | 'network';

export type Banner =
  | { k: 'order'; order: number[] }
  | { k: 'event'; event: EventKind }
  | { k: 'set'; p: number; group: Group }
  | { k: 'jail'; p: number; why: 'space' | 'card' | 'doubles' }
  | { k: 'pardon'; p: number; to: number; space: number; amount: number }
  | { k: 'out'; p: number; by: number | null; why: 'bankrupt' | 'forfeit' }
  | { k: 'turn' };

export interface Flight {
  key: number;
  from: number | null;
  to: number | null;
  amount: number;
  why: PayReason;
}
export interface Toast {
  key: number;
  text: string;
  tone: 'info' | 'bad' | 'warn';
}
export interface Tx {
  amount: number;
  why: PayReason;
  key: number;
}

export interface Game {
  screen: 'home' | 'connecting' | 'room';
  failure: Failure | null;
  /** Another player was found, but the network refused a direct connection. */
  blocked: boolean;
  code: string;
  solo: boolean;
  table: Table | null;
  role: Role;
  room: RoomState | null;
  live: GameState | null;
  shown: GameState | null;
  busy: boolean;
  dice: { values: [number, number]; key: number; rolling: boolean; p: number } | null;
  moving: number | null;
  /** Where the moving piece will stop. */
  dest: number | null;
  landed: { space: number; key: number } | null;
  card: { deck: Deck; text: string; p: number; kept: boolean; key: number } | null;
  banner: (Banner & { key: number }) | null;
  flights: Flight[];
  tx: Record<number, Tx>;
  feed: FeedItem[];
  chat: ChatLine[];
  unread: number;
  chatOpen: boolean;
  reactions: { key: number; pid: string; r: number }[];
  suggest: { key: number; text: string; options: number[] } | null;
  typing: Record<string, number>;
  toasts: Toast[];
  /** Goes up when something the table holds changed without a new object (proofs, quiet host). */
  pulse: number;
}

export const START: Game = {
  screen: 'home', failure: null, blocked: false, code: '', solo: false, table: null, role: 'closed', room: null, live: null, shown: null, busy: false, dice: null, moving: null, dest: null, landed: null, card: null, banner: null,
  flights: [], tx: {}, feed: [], chat: [], unread: 0, chatOpen: false, reactions: [], suggest: null, typing: {}, toasts: [], pulse: 0,
};
export const useGame = create<Game>()(() => START);

let counter = 0;
export const nextKey = (): number => ++counter;
export function toast(text: string, tone: Toast['tone'] = 'info'): void {
  const key = nextKey();
  useGame.setState((g) => ({ toasts: [...g.toasts.filter((t) => t.text !== text), { key, text, tone }].slice(-4) }));
  setTimeout(() => useGame.setState((g) => ({ toasts: g.toasts.filter((t) => t.key !== key) })), tone === 'warn' ? 9000 : 4200);
}
