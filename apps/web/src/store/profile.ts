/** Progress kept on this device: levels and records. Nothing here changes how a match plays. */
import { create } from 'zustand';
import type { GameState } from '@meridian/game';
import { standings, worth } from '@meridian/game';
import { load, save } from '../lib/storage.ts';

export interface PastMatch {
  id: string;
  at: number;
  won: boolean;
  place: number;
  players: string[];
  worth: number;
  rent: number;
  turns: number;
  ms: number;
  bots: boolean;
  currency: string;
}
export interface Profile {
  xp: number;
  games: number;
  wins: number;
  properties: number;
  rent: number;
  history: PastMatch[];
}
const EMPTY: Profile = { xp: 0, games: 0, wins: 0, properties: 0, rent: 0, history: [] };

const TITLES = ['Traveller', 'Shopkeeper', 'Merchant', 'Broker', 'Developer', 'Investor', 'Magnate', 'Tycoon', 'Baron', 'Legend'];
/** Each level takes 150 XP more than the one before. */
export function levelOf(xp: number): { level: number; into: number; need: number; title: string } {
  let level = 1;
  let left = xp;
  while (left >= 150 + level * 150) {
    left -= 150 + level * 150;
    level++;
  }
  return { level, into: left, need: 150 + level * 150, title: TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))]! };
}

const read = (): Profile => {
  const p = load<Partial<Profile>>('profile');
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  return p ? { xp: n(p.xp), games: n(p.games), wins: n(p.wins), properties: n(p.properties), rent: n(p.rent), history: Array.isArray(p.history) ? p.history.slice(0, 50) : [] } : EMPTY;
};
export const useProfile = create<Profile>()(() => read());

/** Adds a finished match, once. Returns the XP it earned, or null if it was already counted. */
export function recordMatch(id: string, s: GameState, seat: number): { xp: number; parts: [string, number][] } | null {
  const p = read();
  if (p.history.some((h) => h.id === id) || !s.over) return null;
  const me = s.players[seat]!;
  const won = s.over.winner === seat;
  const got = me.stats.bought + me.stats.auctionsWon;
  const bots = s.players.every((x) => x.bot || x.id === seat);
  const parts: [string, number][] = [['Match played', 60], ['Victory', won ? 140 : 0], ['Properties acquired', got * 6], ['Buildings', me.stats.built * 4], ['Trades', me.stats.trades * 10]];
  const k = bots ? 0.5 : 1; // against bots only, half
  const scaled = parts.filter(([, n]) => n > 0).map(([l, n]): [string, number] => [l, Math.round(n * k)]);
  const xp = scaled.reduce((n, [, x]) => n + x, 0);
  const next: Profile = {
    xp: p.xp + xp, games: p.games + 1, wins: p.wins + (won ? 1 : 0), properties: p.properties + got, rent: p.rent + me.stats.rentIn,
    history: [{ id, at: Date.now(), won, place: standings(s).indexOf(seat) + 1, players: s.players.map((x) => x.name), worth: me.out ? 0 : worth(s, seat).total, rent: me.stats.rentIn, turns: me.stats.turns, ms: s.now, bots, currency: s.rules.currency }, ...p.history].slice(0, 50),
  };
  save('profile', next);
  useProfile.setState(next, true);
  return { xp, parts: scaled };
}
