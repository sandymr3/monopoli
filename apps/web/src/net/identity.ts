/**
 * Who this player is: a random id and secret for each tab (so a reload gets the seat back, and
 * two tabs are two players), and a name and avatar for the device. Never personal data.
 */
import { AVATARS, cleanName, randomName } from '@meridian/net';
import { load, save } from '../lib/storage.ts';

export interface Ticket {
  pid: string;
  secret: string;
}
export interface Me {
  name: string;
  avatar: number;
  token: number;
}

function hex(n: number): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function ticket(): Ticket {
  const kept = load<Ticket>('ticket', true);
  if (kept?.pid && /^[0-9a-f]{64}$/.test(kept.secret)) return kept;
  const t = { pid: hex(10), secret: hex(32) };
  save('ticket', t, true);
  return t;
}
/** Takes back the seat this device had in a match kept from an earlier visit. */
export const useTicket = (t: Ticket): void => void save('ticket', t, true);

export function savedMe(): Me {
  const m = load<Partial<Me>>('me');
  const int = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < max ? (v as number) : null);
  const me = { name: m?.name ? cleanName(m.name) : randomName(), avatar: int(m?.avatar, AVATARS) ?? Math.floor(Math.random() * AVATARS), token: int(m?.token, 8) ?? Math.floor(Math.random() * 8) };
  if (!m) save('me', me);
  return me;
}
export const saveMe = (me: Me): void => void save('me', me);

/** Everyone in a room must run the same build: the engines have to match exactly. */
export const BUILD: string = __BUILD__;
