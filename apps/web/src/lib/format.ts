import type { Rules } from '@meridian/game';

const n = new Intl.NumberFormat('en-US');
export const money = (v: number, r?: Pick<Rules, 'currency'>): string => `${v < 0 ? '\u2212' : ''}${r?.currency ?? '$'}${n.format(Math.abs(v))}`;
export const count = (v: number, one: string, many = `${one}s`): string => `${n.format(v)} ${v === 1 ? one : many}`;
export const clockTime = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor(s / 60) % 60);
  return `${h ? `${h}:${mm.padStart(2, '0')}` : mm}:${String(s % 60).padStart(2, '0')}`;
};
export const timeOfDay = (at: number): string => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');
