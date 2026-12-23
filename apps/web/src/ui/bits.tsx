/** Small shared pieces. */
import { Check, Copy, KeyRound, Ticket } from 'lucide-react';
import { useState } from 'react';
import { BOARDS, groupSpaces, GROUPS, GROUP_NAMES, STATIONS, UTILITIES, type GameState, type Group, type Rules } from '@meridian/game';
import { inkOf, inkOfToken } from '../art/colors.ts';
import { cx, money } from '../lib/format.ts';
import { toast } from '../store/game.ts';
import { useCount } from './hooks.ts';

export function Cash({ v, s, className = '' }: { v: number; s: Pick<GameState, 'rules'>; className?: string }) {
  return <span className={`num ${className}`}>{money(useCount(v), s.rules)}</span>;
}
export function CopyButton({ text, label, className = 'btn btn-line btn-sm' }: { text: string; label: string; className?: string }) {
  const [done, set] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => {
            set(true);
            setTimeout(() => set(false), 1600);
          },
          () => toast('Copying is blocked here. Select the text instead.', 'bad'),
        )
      }
    >
      {done ? <Check /> : <Copy />}
      <span aria-live="polite">{done ? 'Copied' : label}</span>
    </button>
  );
}
/** The ten kinds of set, in board order, for progress marks. */
export type SetKey = Group | 'station' | 'utility';
export const SETS: readonly { key: SetKey; spaces: readonly number[] }[] = [
  ...GROUPS.map((g) => ({ key: g, spaces: groupSpaces(g) })),
  { key: 'station', spaces: STATIONS },
  { key: 'utility', spaces: UTILITIES },
];
export const setName = (r: Rules, key: SetKey): string => (key === 'station' ? BOARDS[r.board].stations : key === 'utility' ? 'Utilities' : GROUP_NAMES[key]);
/** The sets someone has begun: a box for every property in them, filled when it is theirs, and a frame round what is complete. */
export function SetBars({ s, p, large, className = '' }: { s: GameState; p: number; large?: boolean; className?: string }) {
  const sets = SETS.map((g) => ({ ...g, have: g.spaces.filter((i) => s.own[i]?.owner === p).length })).filter((g) => g.have > 0);
  return (
    <span className={cx('sets', className)} data-large={large}>
      {sets.length === 0 && <span className="text-[13px] text-faint">No properties yet</span>}
      {sets.map((g) => {
        const name = `${setName(s.rules, g.key)}: ${g.have} of ${g.spaces.length}`;
        return (
          <span key={g.key} className="set" data-full={g.have === g.spaces.length} title={name} role="img" aria-label={name} style={{ '--tone': inkOf(g.spaces[0]!) } as React.CSSProperties}>
            {g.spaces.map((i) => <i key={i} data-own={s.own[i]?.owner === p} />)}
          </span>
        );
      })}
    </span>
  );
}
export function Swatch({ i, className = 'h-4 w-2.5' }: { i: number; className?: string }) {
  return <span className={cx('swatch', className)} style={{ '--tone': inkOf(i) } as React.CSSProperties} aria-hidden />;
}
export function PlayerDot({ s, p, size = 8 }: { s: GameState; p: number; size?: number }) {
  return <span className="inline-block flex-none rounded-full" style={{ width: size, height: size, background: inkOfToken(s.players[p]!.token) }} aria-hidden />;
}
/** The two cards that are kept: their side of a trade, their name, and how many of them someone has. */
export const KEPT = [
  { key: 'pardons', name: 'Rent Pardon', Icon: Ticket, of: (s: GameState, p: number) => s.players[p]!.pardons.length },
  { key: 'cards', name: 'Get Out of Jail Free', Icon: KeyRound, of: (s: GameState, p: number) => s.players[p]!.freeCards.length },
] as const;
/** The cards in someone's hand. Nothing when they have none. */
export function HeldCards({ s, p, className = '' }: { s: GameState; p: number; className?: string }) {
  const held = KEPT.filter((k) => k.of(s, p) > 0);
  if (held.length === 0) return null;
  return (
    <ul className={cx('flex flex-wrap gap-1.5', className)} aria-label="Cards kept">
      {held.map(({ key, name, Icon, of }) => <li key={key} className="chip"><Icon className="text-note" />{name}{of(s, p) > 1 && <span className="num">{'\u00d7'} {of(s, p)}</span>}</li>)}
    </ul>
  );
}
/** 0-4 houses, or a hotel, as small shapes. */
export function Buildings({ n, className = '' }: { n: number; className?: string }) {
  if (n === 0) return null;
  return (
    <span className={cx('inline-flex items-center gap-0.5', className)}>
      {n === 5 ? <Hotel /> : Array.from({ length: n }, (_, k) => <House key={k} />)}
      <span className="sr-only">{n === 5 ? 'Hotel' : `${n} houses`}</span>
    </span>
  );
}
export const House = ({ className = 'size-3.5' }: { className?: string }) => (
  <svg viewBox="0 0 16 16" className={className} aria-hidden>
    <path d="M8 1.4L15 7.6V15H1V7.6z" fill="var(--house)" stroke="var(--roof-line)" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M6.4 14.4V10h3.2v4.4z" fill="var(--roof-line)" />
  </svg>
);
export const Hotel = ({ className = 'h-3.5 w-5' }: { className?: string }) => (
  <svg viewBox="0 0 23 16" className={`hotel ${className}`} aria-hidden>
    <path d="M4 1.2h15l2.7 4.6V15H1.3V5.8z" fill="var(--hotel)" stroke="var(--roof-line)" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M5.4 8.2v3.4M9.5 8.2v3.4M13.6 8.2v3.4M17.7 8.2v3.4" stroke="var(--roof-line)" strokeWidth="1.7" />
  </svg>
);
/** The time left, as a ring with the seconds inside. */
export function Ring({ share, left, size = 44 }: { share: number; left: number; size?: number }) {
  const hot = left <= 5;
  return (
    <span className={cx('relative inline-grid flex-none place-items-center', hot && 'text-bad')} style={{ width: size, height: size }} role="timer" aria-label={`${left} seconds left`}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3.5" aria-hidden>
        <circle cx="20" cy="20" r="17" stroke="currentColor" opacity=".18" />
        <circle cx="20" cy="20" r="17" stroke={hot ? 'currentColor' : 'var(--accent)'} strokeDasharray={`${share * 106.8} 107`} strokeLinecap="round" style={{ transition: 'stroke-dasharray .5s linear' }} />
      </svg>
      <span className="num text-[13px] font-semibold">{left}</span>
    </span>
  );
}
