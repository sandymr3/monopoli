/** Small shared pieces. */
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { BOARD, groupSpaces, GROUPS, GROUP_NAMES, STATIONS, UTILITIES, type GameState } from '@meridian/game';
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
export const SETS: { key: string; name: string; spaces: readonly number[] }[] = [
  ...GROUPS.map((g) => ({ key: g as string, name: GROUP_NAMES[g], spaces: groupSpaces(g) })),
  { key: 'station', name: 'Stations', spaces: STATIONS },
  { key: 'utility', name: 'Utilities', spaces: UTILITIES },
];
/** A tick for every property on the board, filled when this player owns it. */
export function SetTicks({ s, p, className = '' }: { s: GameState; p: number; className?: string }) {
  return (
    <span className={cx('flex items-end gap-[3px]', className)} aria-hidden>
      {SETS.map((g) => {
        const full = g.spaces.every((i) => s.own[i]?.owner === p);
        return (
          <span key={g.key} className={cx('flex gap-px rounded-[2px]', full && 'outline outline-1 outline-offset-1 outline-gold')}>
            {g.spaces.map((i) => (
              <span key={i} className="h-[10px] w-[3.5px] rounded-[1px]" style={{ background: s.own[i]?.owner === p ? inkOf(i) : '#94a3b82e', boxShadow: s.own[i]?.owner === p ? 'inset 0 0 0 .5px #ffffff66' : undefined }} />
            ))}
          </span>
        );
      })}
    </span>
  );
}
export function Swatch({ i, className = 'h-4 w-2.5' }: { i: number; className?: string }) {
  return <span className={cx('inline-block flex-none rounded-[3px] ring-1 ring-white/30', className)} style={{ background: inkOf(i) }} aria-hidden />;
}
export function PlayerDot({ s, p, size = 8 }: { s: GameState; p: number; size?: number }) {
  return <span className="inline-block flex-none rounded-full" style={{ width: size, height: size, background: inkOfToken(s.players[p]!.token) }} aria-hidden />;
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
    <path d="M8 1.5L15 7.5V15H1V7.5z" fill="#12a874" stroke="#054d36" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M8 1.5L15 7.5H1z" fill="#5fe0b4" stroke="#054d36" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);
export const Hotel = ({ className = 'h-3.5 w-5' }: { className?: string }) => (
  <svg viewBox="0 0 23 16" className={`hotel ${className}`} aria-hidden>
    <path d="M1.5 5.5h20V15h-20z" fill="#d4af37" stroke="#4f3d08" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M4 1h15l2.5 4.5h-20z" fill="#f4dd92" stroke="#4f3d08" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M5 8.5v3M9.3 8.5v3M13.7 8.5v3M18 8.5v3" stroke="#4f3d08" strokeWidth="1.5" />
  </svg>
);
/** The time left, as a ring with the seconds inside. */
export function Ring({ share, left, size = 44 }: { share: number; left: number; size?: number }) {
  const hot = left <= 5;
  return (
    <span className={cx('relative inline-grid flex-none place-items-center', hot && 'text-rust')} style={{ width: size, height: size }} role="timer" aria-label={`${left} seconds left`}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3.5" aria-hidden>
        <circle cx="20" cy="20" r="17" stroke="currentColor" opacity=".18" />
        <circle cx="20" cy="20" r="17" stroke={hot ? 'currentColor' : '#10b981'} strokeDasharray={`${share * 106.8} 107`} strokeLinecap="round" style={{ transition: 'stroke-dasharray .5s linear' }} />
      </svg>
      <span className="num text-[13px] font-semibold">{left}</span>
    </span>
  );
}
export const priceLine = (i: number, s: GameState): string => (BOARD[i]!.price ? money(BOARD[i]!.price, s.rules) : '');
