/**
 * The game's own signs. The large one is an arch in the eight street colours, in board order, over a
 * small scene of the places on the board: on the board itself, in the board picker and on the start screen.
 */
import type { ReactNode } from 'react';
import { GROUPS, type BoardId } from '@meridian/game';
import { inkOfGroup } from './colors.ts';

const point = (r: number, a: number): string => `${(120 + r * Math.cos(a)).toFixed(1)} ${(120 - r * Math.sin(a)).toFixed(1)}`;
const OUT = 116;
const IN = 80;
/** One block of the arch, from the left, with a sliver of paper between it and the next. */
const block = (k: number): string => {
  const a = Math.PI * (1 - k / 8) - (k > 0 ? 0.014 : 0);
  const b = Math.PI * (1 - (k + 1) / 8) + (k < 7 ? 0.014 : 0);
  return `M${point(IN, a)}L${point(OUT, a)}A${OUT} ${OUT} 0 0 1 ${point(OUT, b)}L${point(IN, b)}A${IN} ${IN} 0 0 0 ${point(IN, a)}z`;
};
const ARCH = GROUPS.map((g, k) => ({ g, d: block(k) }));

const cabins = Array.from({ length: 10 }, (_, k) => {
  const a = (k * Math.PI) / 5 + 0.3;
  return [(120 + 25 * Math.cos(a)).toFixed(1), (82 + 25 * Math.sin(a)).toFixed(1)] as const;
});
const line = { fill: 'none', stroke: 'currentColor' } as const;

const SCENES: Record<BoardId, ReactNode> = {
  // A pier with a big wheel, a lighthouse and beach houses: these streets belong to a town by the sea.
  us: (
    <>
      <circle cx="120" cy="82" r="25" {...line} strokeWidth="2.2" />
      <circle cx="120" cy="82" r="17" {...line} />
      <path d={cabins.map(([x, y]) => `M120 82L${x} ${y}`).join('')} {...line} />
      {cabins.map(([x, y]) => <circle key={x + y} cx={x} cy={y} r="3.3" />)}
      <circle cx="120" cy="82" r="3.5" />
      <path d="M119 84l-13 28M121 84l13 28" {...line} strokeWidth="2.6" />
      <path d="M66 112l2.6-27h7.8L79 112zM67.2 83h10.6v-2.4H67.2zM69 79.5h7v-5.6h-7zM68 73l4.5-5 4.5 5zM82 112V99l7-5.8 7 5.8v13zM52 112h136v3.6H52z" />
      <path fillRule="evenodd" d="M152 112V95l9-7.5 9 7.5v17zm7-9v5h4v-5zM171.5 112v-11l6.5-5.5 6.5 5.5v11z" />
      <path d="M61 115v5M77 115v5M93 115v5M109 115v5M131 115v5M147 115v5M163 115v5M179 115v5" {...line} strokeWidth="2.4" />
    </>
  ),
  // A bridge with two towers over a river.
  london: (
    <>
      <path fillRule="evenodd" d="M95.5 112V74l3-4.5 1.5-7 1.5 7 3-2.5 3 2.5 1.5-7 1.5 7 3 4.5v38zm6-26v6h6v-6zM126.5 112V74l3-4.5 1.5-7 1.5 7 3-2.5 3 2.5 1.5-7 1.5 7 3 4.5v38zm6-26v6h6v-6z" />
      <path d="M112 78h16v3.2h-16zM112 84h16v2.4h-16zM50 111h140v4H50z" />
      <path d="M50 111q28-3 46-30M190 111q-28-3-46.5-30" {...line} strokeWidth="2.2" />
      <path d="M62 109v4M70 106v6M78 101v11M86 94v18M178 109v4M170 106v6M162 101v11M154 94v18" {...line} />
      <path d="M52 119q5-3 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 8-1" {...line} strokeWidth="1.8" />
    </>
  ),
  // The globe, with a plane on its way round.
  world: (
    <>
      <path d="M76 116a44 44 0 0 1 88 0" {...line} strokeWidth="2.2" />
      <path d="M120 72v44M103 116c0-20 6-36 17-44 11 8 17 24 17 44M88 116c0-22 11-38 32-44 21 6 32 22 32 44M79 101h82M89 85h62" {...line} strokeWidth="1.1" />
      <path d="M60 104q8-34 40-45" {...line} strokeWidth="1.5" strokeDasharray="1 4" strokeLinecap="round" />
      <path d="M54 115.4h132v3H54z" />
      <path transform="translate(98 45) rotate(62 12 12) scale(.52)" d="M24 3c1.9 0 3.2 2.7 3.2 5.6V18L45 28.5V33l-17.8-5.3V37l5.3 4v3.2L24 42l-8.5 2.2V41l5.3-4v-9.3L3 33v-4.5L20.8 18V8.6C20.8 5.7 22.1 3 24 3z" />
    </>
  ),
};

/** `waiting` runs a light along the arch. */
export function Emblem({ board, className, waiting }: { board: BoardId; className?: string; waiting?: boolean }) {
  return (
    <svg viewBox="0 0 240 122" className={className} fill="currentColor" aria-hidden>
      {ARCH.map(({ g, d }, k) => <path key={g} d={d} fill={inkOfGroup(g)} style={waiting ? { animation: `blip 1.8s ${k * 0.14}s infinite both` } : undefined} />)}
      {SCENES[board]}
    </svg>
  );
}

/** The small one: a globe crossed by its prime meridian. */
export function Mark({ size = '1.75rem', className = '' }: { size?: string; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" style={{ width: size, height: size }} className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <g transform="rotate(-18 16 16)">
        <circle cx="16" cy="16" r="10.5" />
        <ellipse cx="16" cy="16" rx="5" ry="10.5" strokeWidth="1.1" />
        <path d="M5.5 16h21" strokeWidth="1.1" />
        <path d="M16 1.5v29" strokeWidth="2.4" />
      </g>
    </svg>
  );
}
