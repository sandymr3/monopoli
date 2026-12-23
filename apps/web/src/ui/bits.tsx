/** Small shared pieces. */
import { Check, Copy, KeyRound, Ticket } from 'lucide-react';
import { useState } from 'react';
import { BOARD, BOARDS, groupName, groupSpaces, GROUPS, spaceName, STATIONS, UTILITIES, type GameState, type Group, type Rules } from '@meridian/game';
import { inkOf, inkOfToken } from '../art/colors.ts';
import { photoOf } from '../art/photos.ts';
import { SpaceIcon } from '../art/SpaceIcon.tsx';
import { count, cx, money } from '../lib/format.ts';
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
export const setName = (r: Rules, key: SetKey): string => (key === 'station' ? BOARDS[r.board].stations : key === 'utility' ? 'Utilities' : groupName(r, key));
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
/** A property at a glance: the sight it is known for, on its colour. Without a photo, just its colour or its sign. */
export function Thumb({ i, rules, className = '' }: { i: number; rules: Rules; className?: string }) {
  const photo = photoOf(spaceName(rules, i));
  if (photo) return <span className={cx('thumb', className)} data-flying={!photo.sight} style={{ '--tone': inkOf(i), '--photo': `url("${photo.small}")` } as React.CSSProperties} aria-hidden />;
  return BOARD[i]!.group ? <Swatch i={i} className={cx('h-9 w-4', className)} /> : <SpaceIcon i={i} board={rules.board} className={cx('size-8 flex-none text-soft', className)} />;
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
      <span className="sr-only">{n === 5 ? 'Hotel' : count(n, 'house')}</span>
    </span>
  );
}
export const House = ({ className = 'size-3.5' }: { className?: string }) => (
  <svg viewBox="0 0 20 20" className={className} aria-hidden>
    <path d="M10 1.5L19 9.3V18.7H1V9.3z" fill="var(--house)" stroke="var(--roof-line)" strokeWidth="1.9" strokeLinejoin="round" />
    <path d="M10 2.7L18.2 9.8L16.5 11.9L10 6.3L3.5 11.9L1.8 9.8z" fill="var(--house-roof)" />
    <path className="door" d="M7.9 17.8V12.9H12.1V17.8z" fill="var(--roof-line)" />
  </svg>
);
/** Where the next house can go. */
export const Plot = () => (
  <svg viewBox="0 0 20 20" className="plot" aria-hidden>
    <path d="M10 1.5L19 9.3V18.7H1V9.3z" fill="var(--roof-line)" stroke="var(--house)" strokeWidth="1.9" strokeLinejoin="round" />
    <path d="M10 8V16M6 12H14" stroke="var(--house)" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);
export const Hotel = ({ className = 'h-3.5 w-5' }: { className?: string }) => (
  <svg viewBox="0 0 28 21" className={`hotel ${className}`} aria-hidden>
    <path d="M5.5 1.2H22.5L27 7.8V19.8H1V7.8z" fill="var(--hotel)" stroke="var(--roof-line)" strokeWidth="1.9" strokeLinejoin="round" />
    <path d="M6 2.1H22L26 8.2H2z" fill="var(--hotel-roof)" />
    <path d="M4.6 10.8H8.2V14.2H4.6zM19.8 10.8H23.4V14.2H19.8zM11.5 10.8H16.5V18.9H11.5z" fill="var(--roof-line)" />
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
