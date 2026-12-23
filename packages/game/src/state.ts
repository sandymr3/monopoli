/** The whole match, as plain data: sent to players who join, hashed to compare, saved to resume. */
import type { Group } from './board.ts';
import type { Deck } from './cards.ts';
import type { Rules } from './rules.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export interface PlayerStats {
  turns: number;
  rentIn: number;
  rentOut: number;
  spent: number;
  bought: number;
  auctionsWon: number;
  built: number;
  jailed: number;
  doubles: number;
  trades: number;
  bestRent: number;
}

export interface Player {
  /** Their index in `players`, and the seat number everywhere in the engine. */
  id: number;
  /** The stable random id of the person (see the net package). */
  pid: string;
  name: string;
  avatar: number;
  token: number;
  bot: boolean;
  cash: number;
  pos: number;
  laps: number;
  jailed: boolean;
  tries: number;
  /** The Get Out of Jail Free cards in their hand, by the deck each goes back to. */
  freeCards: Deck[];
  /** The same for Rent Pardon cards. */
  pardons: Deck[];
  /** Out of the match: who took them out (null: the Bank or their own choice), and their final place. */
  out: { by: number | null; why: 'bankrupt' | 'forfeit'; place: number } | null;
  /** Match time at which they lost their connection; null while here. */
  awaySince: number | null;
  /** Tax paid since the last Tax Refund event. */
  taxed: number;
  stats: PlayerStats;
}

export interface Own {
  owner: number;
  /** 0-4 houses; 5 is a hotel. */
  houses: number;
  mortgaged: boolean;
  /** Rent this property has earned its owners. */
  earned: number;
}

export interface Auction {
  space: number;
  bid: number;
  bidder: number | null;
  passed: number[];
  deadline: number;
}

export interface Debt {
  from: number;
  to: number | null;
  amount: number;
  why: PayReason;
  space?: number;
  /** A failed last try in Jail: once the fee is paid, move by this roll. */
  thenMove?: number;
}

/** Rent that is due from a visitor who could use a Rent Pardon: they choose first. */
export interface RentDue {
  from: number;
  to: number;
  amount: number;
  space: number;
}

export interface Side {
  cash: number;
  spaces: number[];
  /** Get Out of Jail Free cards. */
  cards: number;
  /** Rent Pardon cards. */
  pardons: number;
}

export interface Trade {
  id: number;
  from: number;
  to: number;
  give: Side;
  want: Side;
  at: number;
  /** The offer this one answers. */
  counterTo?: number;
}

export type EventKind = 'doubleRent' | 'discount' | 'taxRefund' | 'bonusRound' | 'luckyRoll';
export type OverReason = 'last' | 'networth' | 'sets' | 'firstout' | 'turns' | 'time';

export interface GameState {
  v: 1;
  rules: Rules;
  players: Player[];
  /** Turn order, as seat numbers. */
  order: number[];
  begun: boolean;
  own: (Own | null)[];
  /** Cards not seen since the last shuffle, then the used ones in the order they come back. */
  decks: Record<Deck, { fresh: number[]; used: number[] }>;
  turn: { p: number; n: number; canRoll: boolean; doubles: number; dice: [number, number] | null; forced: number | null };
  round: number;
  rent: RentDue | null;
  buy: number | null;
  auction: Auction | null;
  /** Properties waiting to be auctioned after a bankruptcy. */
  queue: number[];
  debts: Debt[];
  trades: Trade[];
  nextTrade: number;
  event: { kind: EventKind; until: number } | null;
  pot: number;
  /** Everything the Bank has paid out, less what it took in. Only for checking the books. */
  bankOut: number;
  /** Match time in ms, as of the last action. */
  now: number;
  promptKey: string;
  promptSince: number;
  over: { winner: number; why: OverReason } | null;
  /** Net worth of every player at the start of each round (for the summary's chart). */
  track: number[][];
}

export type PayReason =
  | 'salary' | 'buy' | 'auction' | 'rent' | 'tax' | 'card' | 'jail' | 'build' | 'sell' | 'mortgage' | 'unmortgage' | 'interest'
  | 'trade' | 'estate' | 'parking' | 'bonus' | 'refund' | 'doubles' | 'seat' | 'deal' | 'reward' | 'pot';

/** What happened, for the activity feed, the animations and the sounds. Every cash change is a `pay`. */
export type GameEvent =
  | { t: 'begin'; order: number[] }
  | { t: 'deal'; p: number; spaces: number[] }
  | { t: 'turn'; p: number; round: number; again?: boolean }
  | { t: 'roll'; p: number; dice: [number, number]; doubles: number; why: 'turn' | 'jail' | 'utility' }
  | { t: 'move'; p: number; from: number; to: number; how: 'walk' | 'back' | 'jail' }
  | { t: 'pay'; from: number | null; to: number | null; amount: number; why: PayReason; space?: number }
  | { t: 'card'; p: number; deck: Deck; text: string; kept: boolean }
  | { t: 'buy'; p: number; space: number; price: number }
  | { t: 'auction'; space: number; by: number | null }
  | { t: 'bid'; p: number; amount: number; space: number }
  | { t: 'pass'; p: number; space: number }
  | { t: 'sold'; space: number; p: number | null; price: number }
  | { t: 'set'; p: number; group: Group }
  | { t: 'build'; p: number; space: number; houses: number }
  | { t: 'sell'; p: number; space: number; houses: number }
  | { t: 'mortgage'; p: number; space: number; on: boolean }
  | { t: 'jail'; p: number; why: 'space' | 'card' | 'doubles' }
  | { t: 'free'; p: number; how: 'fee' | 'card' | 'doubles' }
  | { t: 'stay'; p: number; left: number }
  | { t: 'pardon'; p: number; to: number; space: number; amount: number }
  | { t: 'trade'; what: 'offer' | 'counter' | 'done' | 'reject' | 'cancel'; trade: Trade }
  | { t: 'debt'; p: number; to: number | null; amount: number; why: PayReason }
  | { t: 'out'; p: number; by: number | null; why: 'bankrupt' | 'forfeit' }
  | { t: 'event'; kind: EventKind }
  | { t: 'away'; p: number; away: boolean }
  | { t: 'timeout'; p: number }
  | { t: 'over'; winner: number; why: OverReason };

export type Action =
  | { t: 'begin' }
  | { t: 'roll' }
  | { t: 'buy' }
  | { t: 'decline' }
  | { t: 'bid'; amount: number }
  | { t: 'pass' }
  | { t: 'end' }
  | { t: 'payJail' }
  | { t: 'useCard' }
  | { t: 'payRent' }
  | { t: 'pardon' }
  | { t: 'build'; space: number }
  | { t: 'sell'; space: number }
  | { t: 'sellGroup'; space: number }
  | { t: 'mortgage'; space: number }
  | { t: 'unmortgage'; space: number }
  | { t: 'offer'; to: number; give: Side; want: Side; counterTo?: number }
  | { t: 'accept'; id: number }
  | { t: 'reject'; id: number }
  | { t: 'cancel'; id: number }
  | { t: 'bankrupt' }
  | { t: 'resign' }
  // From the referee (the host's clock), never a player:
  | { t: 'timeout' }
  | { t: 'away'; who: number; away: boolean }
  | { t: 'forfeit'; who: number };

/** The seat number that referee actions carry. */
export const REFEREE = -1;

export type Prompt = { k: 'begin' | 'over'; p: null } | { k: 'auction'; p: null } | { k: 'roll' | 'rent' | 'buy' | 'end' | 'debt'; p: number };

/** What the match is waiting for, and from whom. */
export function prompt(s: GameState): Prompt {
  if (s.over) return { k: 'over', p: null };
  if (!s.begun) return { k: 'begin', p: null };
  if (s.debts[0]) return { k: 'debt', p: s.debts[0].from };
  if (s.auction) return { k: 'auction', p: null };
  if (s.rent) return { k: 'rent', p: s.rent.from };
  if (s.buy !== null) return { k: 'buy', p: s.turn.p };
  return { k: s.turn.canRoll ? 'roll' : 'end', p: s.turn.p };
}

/** When the current decision times out, in match time; null for never. */
export function deadline(s: GameState): number | null {
  const q = prompt(s);
  if (q.k === 'auction') return s.auction!.deadline;
  if (q.p === null || s.rules.turnSeconds === 0) return null;
  return s.promptSince + s.rules.turnSeconds * 1000;
}

export const active = (s: GameState): Player[] => s.players.filter((p) => !p.out);

/** A canonical digest: two browsers with the same match get the same string. */
export function hashState(s: GameState): string {
  const text = canonical(s);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0');
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${k}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}
