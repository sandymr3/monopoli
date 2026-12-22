/** A line engraving for every address, in a 48 x 48 frame standing on y = 42. */
import { BOARD } from '@meridian/game';

// [outline, solid]: the outline is stroked, the solid lightly tinted.
const ART: Record<number, [string, string?]> = {
  1: ['M8 42V20h32v22M14 42V28q0-3 3-3t3 3v14M28 42V28q0-3 3-3t3 3v14M6 20h36M10 16h28v4H10zM24 6l1.5 3.2 3.5.4-2.6 2.4.7 3.5L24 13.8l-3.1 1.7.7-3.5L19 9.6l3.5-.4z', 'M8 20h32v22H8z'], // Accra: Independence Arch
  3: ['M16 42l3-24h10l3 24M12 42h24M17.5 30h13M24 7a5.5 5.5 0 1 1-.1 0M18.5 12.5h11M24 7v11', 'M16 42l3-24h10l3 24z'], // Quito: Middle of the World
  6: ['M10 42V32h28v10M14 32v-8h20v8M18 24v-6h12v6M7 32q4-1 5-4h24q1 3 5 4M11 24q4-1 5-4h16q1 3 5 4M15 18q5-2 9-8 4 6 9 8M21 42v-6h6v6', 'M10 32h28v10H10zM14 24h20v8H14z'], // Hanoi: Turtle Tower
  8: ['M9 42V16h8v26M31 42V16h8v26M17 42V24h14v18M9 16l4-7 4 7M31 16l4-7 4 7M13 9V6M35 9V6M17 24l7-6 7 6M21 42v-7q0-3 3-3t3 3v7M13 22v4M35 22v4', 'M9 16h8v26H9zM31 16h8v26h-8z'], // Lima: Cathedral
  9: ['M19 42V12h10v30M17 12h14M19 12l5-7 5 7M8 42V32h9M31 32q9 0 9 10M22 17h4M22 22h4M22 27h4M22 32h4M6 42h36', 'M19 12h10v30H19z'], // Nairobi: KICC tower
  11: ['M4 42L20 14l16 28zM26 24.5L31 18l13 24h-8M20 14l5 28', 'M20 14l16 28H25z'], // Cairo: Pyramids
  13: ['M4 42q8-14 20-14t20 14M18 29V19h12v10M21 19v-6l3-5 3 5v6M24 8V4M22.5 5.5h3M22 29v-4h4v4M8 38l4-1M36 37l4 2', 'M4 42q8-14 20-14t20 14z'], // Bogotá: Monserrate
  14: ['M10 42V20h28v22M8 20h32M14 20v-5h20v5M18 15q6-9 12 0M20 42V31q4-5 8 0v11M14 26h3v5h-3zM31 26h3v5h-3zM24 10V6', 'M10 20h28v22H10z'], // Manila: Fort gate
  16: ['M8 42V26l5-5 3 3 3-8 5-8 5 8 3 8 3-3 5 5v16zM8 33h32M16 24v18M32 24v18M12 37v5M20 29q1.5-3 3 0v4M25 29q1.5-3 3 0v4M22 42v-5q2-3 4 0v5', 'M8 42V26l5-5 3 3 3-8 5-8 5 8 3 8 3-3 5 5v16z'], // Jaipur: Hawa Mahal
  18: ['M9 42V17h9v25M30 42V22h9v20M18 42V28h12v14M9 17l1.5-6 3-7 3 7 1.5 6M30 22q0-6 4.5-8 4.5 2 4.5 8M34.5 14v-4M18 28l6-6 6 6M12 22v5M15 22v5M34.5 27v4M22 42v-6h4v6', 'M9 17h9v25H9z'], // Kraków: St Mary's
  19: ['M15 42V20h18v22M12 42h24M13 20h22v-4H13zM18 16v-5h12v5M20 11V7h8v4M24 7V4M21 42v-7q3-4 6 0v7M19 25h3v4h-3zM26 25h3v4h-3zM6 42q3-2 6 0M36 42q3-2 6 0', 'M15 20h18v22H15z'], // Lisbon: Belém Tower
  21: ['M12 42V31h24v11M14 31q0-12 10-14 10 2 10 14M24 17v-4M6 42V14M9 42V14M6 14l1.5-6L9 14M39 42V14M42 42V14M39 14l1.5-6 1.5 6M5 22h5M38 22h5M20 42v-5q4-5 8 0v5', 'M14 31q0-12 10-14 10 2 10 14z'], // Istanbul: Hagia Sophia
  23: ['M21 42V18h6v24M14 42h20M17 38h14M19.5 18h9M24 18v-5M24 13q-7-1-9-7 6 0 9 5 3-5 9-5-2 6-9 7M24 9V6', 'M21 18h6v24h-6z'], // Mexico City: Angel of Independence
  24: ['M3 42l7-14 3-9h23l4 9 5 14zM13 19l2 7 3-3 3 6 4-5 3 4 4-6 4-3M8 12q3-3 6 0 3-3 6 0M30 10q3-3 6 0', 'M3 42l7-14 3-9h23l4 9 5 14z'], // Cape Town: Table Mountain
  26: ['M7 42V22h34v20M5 22h38v-4H5zM13 42V22M19 42V22M29 42V22M35 42V22M15 18v-4h18v4M18 14q0-4 3-4h6q3 0 3 4M24 10V6M21 7.5h6', 'M5 18h38v4H5z'], // Berlin: Brandenburg Gate
  27: ['M3 42q5-13 13-15 6 1 9 8 4-6 9-6 7 3 11 13zM16 27V13M9 16.5h14M16 13a2 2 0 1 1 .1 0M14.5 27l.5-10M17.5 27l-.5-10', 'M3 42q5-13 13-15 6 1 9 8 4-6 9-6 7 3 11 13z'], // Rio
  29: ['M9 42V30h30v12M5 30q5-1 6-5h26q1 4 6 5zM14 25v-5h20v5M9 20q6-1 7-6h16q1 5 7 6zM20 42v-6q4-4 8 0v6M14 34h3M31 34h3', 'M5 30q5-1 6-5h26q1 4 6 5zM9 20q6-1 7-6h16q1 5 7 6z'], // Seoul: Palace gate
  31: ['M3 42h42M6 42q0-14 12-20 3 9-1 20M16 42q0-19 13-27 5 13-1 27M28 42q1-13 13-18 2 10-3 18M10 42q2-7 7-11M21 42q1-10 8-17', 'M6 42q0-14 12-20 3 9-1 20zM16 42q0-19 13-27 5 13-1 27zM28 42q1-13 13-18 2 10-3 18z'], // Sydney: Opera House
  32: ['M24 3v8M22 42V11h4v31M19 42V20h3M26 17h3v25M15 42V28h4M29 25h4v17M11 42v-7h4M33 33h4v9M8 42h32', 'M22 11h4v31h-4zM15 28h4v14h-4zM29 25h4v17h-4z'], // Dubai: tallest tower
  34: ['M22.5 8h3M24 4v4M22.5 8q0 20-11.5 34h7q2-6 6-6t6 6h7Q25.5 28 25.5 8M20 24h8M17 32h14M21.5 17h5', 'M22.5 8q0 20-11.5 34h7q2-6 6-6t6 6h7Q25.5 28 25.5 8z'], // Paris: Eiffel Tower
  37: ['M18 42V16h12v26M16 16h16M18 16l1-5h10l1 5M19 11l5-8 5 8M24 18.5a4 4 0 1 1-.1 0M24 20.5v2.2l1.5 1M21 30v8M24 30v8M27 30v8M30 42V32h12v10M34 36v3M38 36v3', 'M18 16h12v26H18z'], // London: Clock tower
  39: ['M4 14q20 5 40 0M7 21h34M13 16.5V42M35 16.5V42M24 16.5V21M10 42h6M32 42h6M4 14l1-3q19 4 38 0l1 3', 'M5 11q19 4 38 0l1 3q-20 5-40 0z'], // Tokyo: Torii
};
const STATION: [string, string] = ['M13 36V15q0-6 11-6t11 6v21zM17 15h14v8H17zM18 30h.1M30 30h.1M21 12h6M16 36l-5 6M32 36l5 6M13 39h22', 'M13 36V15q0-6 11-6t11 6v21z'];
const UTIL: Record<number, [string, string]> = {
  12: ['M7 38l5-18h24l5 18zM10 29h28M20 20l-2 18M28 20l2 18M24 38v4M17 42h14M24 5a4 4 0 1 1-.1 0M24 1.5V3M16 9h-2M34 9h-2M18 3.5l-1.5-1.5M30 3.5L31.5 2', 'M7 38l5-18h24l5 18z'],
  28: ['M4 34q5-5 10 0t10 0 10 0 10 0M4 41q5-5 10 0t10 0 10 0 10 0M24 30V17M24 17L13 11M24 17l11-6M24 17V5M24 14.5a2.5 2.5 0 1 1-.1 0', 'M4 34q5-5 10 0t10 0 10 0 10 0v8H4z'],
};
const OTHER: Record<string, [string, string?]> = {
  chance: ['M16 17q0-9 8.5-9t8.5 8q0 5-5 7.5-3.5 2-3.5 6M24.5 36.5v.1', undefined],
  fund: ['M8 20h32v20H8zM8 20q0-10 16-10t16 10M21 20h6v8h-6zM8 28h13M27 28h13', 'M8 20h32v20H8zM8 20q0-10 16-10t16 10z'],
  tax4: ['M12 6h24v36l-4-3-4 3-4-3-4 3-4-3-4 3zM17 14h14M17 20h14M17 26h8', 'M12 6h24v36l-4-3-4 3-4-3-4 3-4-3-4 3z'],
  tax38: ['M15 14h18l7 8-16 18L8 22zM8 22h32M15 14l4 8 5 18 5-18 4-8M19 22l5-8 5 8', 'M15 14h18l7 8-16 18L8 22z'],
};

export function Landmark({ i, className = '', tint }: { i: number; className?: string; tint?: string }) {
  const s = BOARD[i]!;
  const art = ART[i] ?? UTIL[i] ?? (s.kind === 'station' ? STATION : OTHER[s.kind === 'tax' ? `tax${i}` : s.kind]);
  if (!art) return null;
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {art[1] && <path d={art[1]} fill={tint ?? 'currentColor'} opacity={tint ? 0.28 : 0.08} stroke="none" />}
      <path d={art[0]} />
    </svg>
  );
}
