/** Opening a room: by yourself, as a host, or by code. `?net=local` joins tabs of one browser. */
import { BroadcastTransport, makeRoomCode, RelayTransport, SoloTransport, Table, type Saved, type Transport } from '@meridian/net';
import { cleanRules, DEFAULT_RULES, upgradeMatch, type Rules } from '@meridian/game';
import { pace } from '../present/timing.ts';
import { drop, keys, load, save } from '../lib/storage.ts';
import { BUILD, ticket, useTicket, type Me, type Ticket } from './identity.ts';

const params = new URLSearchParams(location.search);
export const LOCAL_NET = params.get('net') === 'local';
/** `?fast`: bots and animations without waits, for automated tests. */
export const FAST = params.has('fast');

export type Plan =
  | { kind: 'solo'; bots: number; rules?: Rules }
  | { kind: 'create'; rules?: Rules }
  | { kind: 'join'; code: string }
  | { kind: 'resume'; kept: Kept };

export interface Kept extends Ticket {
  code: string;
  saved: Saved;
  solo: boolean;
}

async function open(code: string, onBlocked: () => void): Promise<Transport> {
  if (LOCAL_NET) return new RelayTransport(new BroadcastTransport(code));
  const { TrysteroTransport } = await import('./trystero.ts');
  return new RelayTransport(await TrysteroTransport.join(code, onBlocked));
}

export interface Opened {
  table: Table;
  solo: boolean;
}

export async function openTable(plan: Plan, me: Me, onBlocked: () => void): Promise<Opened> {
  if (plan.kind === 'resume') useTicket(plan.kept);
  const code = plan.kind === 'join' ? plan.code : plan.kind === 'resume' ? plan.kept.code : makeRoomCode();
  const t = ticket();
  const kept = plan.kind === 'resume' ? plan.kept : plan.kind === 'join' ? keptMatch(code, t.pid) : null;
  const solo = plan.kind === 'solo' || (plan.kind === 'resume' && plan.kept.solo);
  const made = load<{ code: string; rules: Rules }>('made', true);
  const mine = made?.code === code ? made : null;
  const table = new Table({
    transport: solo ? new SoloTransport() : await open(code, onBlocked),
    code, build: BUILD, ...t, ...me, pace: FAST ? () => 0 : pace, ...(FAST && { botDelay: 30 }),
    ...(plan.kind === 'create' || plan.kind === 'solo' ? { create: { rules: plan.rules ?? DEFAULT_RULES } } : {}),
    ...(kept && { saved: kept.saved, joinMs: solo ? 0 : 7000 }),
    ...(plan.kind === 'join' && !kept && (mine ? { orCreate: { rules: newer(mine.rules) }, joinMs: LOCAL_NET ? 1500 : 9000 } : { joinMs: 30_000 })),
  });
  if (plan.kind === 'solo') {
    for (let i = 0; i < plan.bots; i++) table.addBot();
    table.start();
  }
  return { table, solo };
}

/** Rules an older version kept. Rent Pardon cards came later, and belong to every preset that has a fair start. */
const newer = (old: Partial<Rules>): Rules => cleanRules({ pardonCards: old.fairStart, ...old });

/** Remembers, for this tab, the room it made: a reloaded empty lobby can then be made again. */
export const rememberMade = (code: string, rules: Rules): void => void save('made', { code, rules }, true);

// --- Matches kept on this device, so one that everybody left can be picked up again ---------------
const KEEP_MS = 7 * 24 * 3600_000;
const keyOf = (code: string, pid: string) => `match.${code}.${pid}`;

export function keepMatch(table: Table, solo: boolean): void {
  const saved = table.snapshot();
  if (!saved || table.seat === null) return;
  const key = keyOf(saved.room.code, table.pid);
  if (saved.sync.state.over) drop(key);
  else save(key, { ...ticket(), code: saved.room.code, saved, solo } satisfies Kept);
}
export const forgetMatch = (code: string, pid: string): void => drop(keyOf(code, pid));
/** A kept match as this version of the game needs it, or null if it can't be used. */
function readKept(key: string): Kept | null {
  const k = load<Kept>(key);
  if (!k?.saved?.sync?.state?.players) return null;
  const { room, sync } = k.saved;
  return { ...k, saved: { ...k.saved, room: { ...room, rules: newer(room.rules) }, sync: { ...sync, state: upgradeMatch(sync.state) } } };
}
const keptMatch = (code: string, pid: string): Kept | null => readKept(keyOf(code, pid));
export function keptMatches(): Kept[] {
  const out: Kept[] = [];
  for (const k of keys('match.')) {
    const m = readKept(k);
    if (m && Date.now() - m.saved.savedAt < KEEP_MS) out.push(m);
    else drop(k);
  }
  return out.sort((a, b) => b.saved.savedAt - a.saved.savedAt).slice(0, 3);
}

/** The link that joins a room. */
export function roomLink(code: string): string {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  if (LOCAL_NET) url.searchParams.set('net', 'local');
  if (FAST) url.searchParams.set('fast', '');
  return url.toString();
}
/** Puts the room in the address bar, so a reload comes back to it. */
export function showRoom(code: string | null): void {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}
