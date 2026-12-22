/** Who is in the room, its settings and its host. The host owns it; everyone keeps a copy. */
import { MAX_PLAYERS, type Rules } from '@meridian/game';

export const AVATARS = 16;
export const TOKENS = 8;
/** Players and spectators together. */
export const MAX_MEMBERS = 16;

export interface Member {
  /** Random and stable for a tab, so a reload gets the same seat. Never personal data. */
  pid: string;
  name: string;
  avatar: number;
  token: number;
  /** Transport id while connected; null while away, and for bots. */
  peer: string | null;
  bot: boolean;
  spectator: boolean;
  /** Order of joining: the earliest connected person becomes host if the host leaves. */
  order: number;
  /** Hash of a secret only this player has, so nobody else can take their seat. */
  auth: string;
  /** The end of their hash chain, for verified draws. */
  commit: string;
}

export interface RoomState {
  code: string;
  /** Goes up each time the host changes, so an old host knows it has been replaced. */
  term: number;
  /** Transport id of the host. */
  host: string;
  phase: 'lobby' | 'playing';
  locked: boolean;
  members: Member[];
  nextOrder: number;
  rules: Rules;
  /** Counts the matches played in this room. */
  match: number;
  kicked: string[];
}

export const playersIn = (r: RoomState): Member[] => r.members.filter((m) => !m.spectator);
export const connected = (r: RoomState): Member[] => r.members.filter((m) => m.peer !== null);
export const seatsLeft = (r: RoomState): number => MAX_PLAYERS - playersIn(r).length;

/** Who takes over from the host, best first: people playing before spectators, then by who joined first. */
export function successors(r: RoomState): Member[] {
  return connected(r)
    .filter((m) => m.peer !== r.host)
    .sort((a, b) => Number(a.spectator) - Number(b.spectator) || a.order - b.order);
}

/** The lowest number from 0 that isn't taken. */
export function firstFree(taken: readonly number[], n: number, want?: number): number {
  if (want !== undefined && want >= 0 && want < n && !taken.includes(want)) return want;
  for (let i = 0; i < n; i++) if (!taken.includes(i)) return i;
  return 0;
}

// --- Room codes and names (from carts) ----------------------------------------------------------
/** No look-alikes: no 0/O, 1/I/L, 5/S, 2/Z, 8/B. 25 symbols: 6 characters is about 2e8 codes. */
export const CODE_ALPHABET = '34679ACDEFGHJKMNPQRTUVWXY';

export function makeRoomCode(): string {
  const out: string[] = [];
  const b = new Uint8Array(1);
  while (out.length < 6) {
    crypto.getRandomValues(b);
    if (b[0]! < 250) out.push(CODE_ALPHABET[b[0]! % 25]!);
  }
  return out.join('');
}
/** `k7q-x2m`, `K7QX2M` and ` k7q x2m ` are all `K7QX2M`; null if it can't be a code. */
export function normaliseRoomCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, '');
  return s.length === 6 && [...s].every((ch) => CODE_ALPHABET.includes(ch)) ? s : null;
}
export const formatRoomCode = (code: string): string => `${code.slice(0, 3)}-${code.slice(3)}`;

const ADJ = ['Swift', 'Golden', 'Quiet', 'Bold', 'Clever', 'Lucky', 'Velvet', 'Northern', 'Midnight', 'Silver', 'Daring', 'Coastal'];
const NOUN = ['Falcon', 'Harbour', 'Compass', 'Baron', 'Voyager', 'Lantern', 'Fox', 'Atlas', 'Heron', 'Broker', 'Comet', 'Otter'];
export const randomName = (rand: () => number = Math.random): string => `${ADJ[Math.floor(rand() * ADJ.length)]} ${NOUN[Math.floor(rand() * NOUN.length)]}`;

export function cleanName(name: unknown): string {
  return String(name ?? '').replace(/[^\p{L}\p{M}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';
}
/** Chat: one line of ordinary text, up to 240 characters. Shown as text, never as markup. */
export function cleanChat(text: unknown): string {
  return [...String(text ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu, ' ').trim()].slice(0, 240).join('');
}
export const BOT_NAMES = ['Marlowe', 'Ines', 'Okoro', 'Sable', 'Tariq', 'Yuki', 'Bram', 'Leila'];
