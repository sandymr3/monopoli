/** Flat pictograms for the spaces that aren't streets, in a 48 x 48 frame. Holes let the paper show through. */
import { BOARD, type BoardId } from '@meridian/game';

// The parts of a drawing, separated by bars.
const ART = {
  train: 'M10 6h9l-2.2 8h-4.6zM20.5 14v-2.6a2.9 2.9 0 0 1 5.8 0V14z|M10 15h19v15H10a4 4 0 0 1-4-4v-7a4 4 0 0 1 4-4z|M26.5 5H46v4H26.5z|M30 10.5h13V30H30zM33.2 14v7h6.6v-7z|M4 31.5h40v3H11.5L8.5 42H1.5z|M17.5 35.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM28 35.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM38.5 35.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z',
  ship: 'M2 27h44l-6 15a3 3 0 0 1-2.8 2H11.8A3 3 0 0 1 9 42z|M9 19.5h27l3 5.5H9z|M13 13h17.5l2.5 4.5H13z|M15 4h6l-1 7.5h-5zM24 4h6l-1 7.5h-5z',
  plane: 'M24 3c1.9 0 3.2 2.7 3.2 5.6V18L45 28.5V33l-17.8-5.3V37l5.3 4v3.2L24 42l-8.5 2.2V41l5.3-4v-9.3L3 33v-4.5L20.8 18V8.6C20.8 5.7 22.1 3 24 3z',
  rocket: 'M24 2c6.2 5 9.2 11.8 9.2 20v11H14.8V22C14.8 13.8 17.8 7 24 2zm0 13.2a4 4 0 1 0 0 8 4 4 0 0 0 0-8z|M12.8 21.5V35l-7.3 4v-8.5c0-4 2.7-7.3 7.3-9zM35.2 21.5V35l7.3 4v-8.5c0-4-2.7-7.3-7.3-9z|M18.5 35h11L24 46z',
  bulb: 'M24 3a14 14 0 0 1 8.3 25.3c-1.7 1.3-2.6 3-2.7 5.2H18.4c-.1-2.2-1-3.9-2.7-5.2A14 14 0 0 1 24 3zm2 6.2L17.5 20h5l-1.5 8.8L29.5 18h-5z|M18.5 35.5h11v3.3h-11z|M19.8 40.8h8.4v1a3.2 3.2 0 0 1-3.2 3.2h-2a3.2 3.2 0 0 1-3.2-3.2z',
  tap: 'M12.5 5h17v5h-6v6h-5v-6h-6z|M3 15h5v16H3z|M10 18h17.5C34 18 38 22 38 28.5V31h-8v-2c0-2-1-3-3-3H10z|M34 34.5c3 3.8 4.2 5.6 4.2 7.3a4.2 4.2 0 0 1-8.4 0c0-1.7 1.2-3.5 4.2-7.3z',
  sun: 'M24 14.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19z|M22 3h4v7.5h-4zM22 37.5h4V45h-4zM3 22h7.5v4H3zM37.5 22H45v4h-7.5zM10.6 7.7l5.3 5.3-2.9 2.9-5.3-5.3zM35 32.1l5.3 5.3-2.9 2.9-5.3-5.3zM7.7 37.4l5.3-5.3 2.9 2.9-5.3 5.3zM32.1 13l5.3-5.3 2.9 2.9-5.3 5.3z',
  wind: 'M22.5 23h3L27.7 45h-7.4z|M24 15.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z|M23.7 14.1C22.3 10.5 24.7 5.2 30.7 0.2C30.3 7 28.8 12 26.5 15zM27.5 19.7C31.3 20.3 34.7 25 36 32.7C30.4 29 26.8 25.2 25.3 21.7zM20.8 20.2C18.4 23.2 12.6 23.8 5.2 21.1C11.3 18 16.4 16.9 20.2 17.3z',
  chance: 'M24.3 4c7 0 11.9 4.4 11.9 10.8 0 4.7-2.3 7.3-5.7 9.8-2.7 2-3.6 3.2-3.6 5.9v1h-6.4v-1.7c0-4.5 1.9-6.9 5.1-9.2 2.6-1.9 3.8-3.2 3.8-5.5 0-2.9-2.1-4.9-5.2-4.9-3.4 0-5.6 2.3-5.8 6.2h-6.6C12.2 9 16.9 4 24.3 4z|M23.7 35.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  fund: 'M17 8h14c7 0 12 5.5 12 12.5V22H5v-1.5C5 13.5 10 8 17 8z|M5 24.5h14.5V30a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-5.5H43V39a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z|M22.3 24.5h3.4v4.3h-3.4z',
  tax: 'M10 3h28v41.5l-4.7-3.3-4.6 3.3-4.7-3.3-4.7 3.3-4.6-3.3-4.7 3.3zM18.5 11a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM29.5 23.6a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM29.4 10.6L15.8 31.2l2.8 1.9 13.6-20.6z',
  ring: 'M16.5 2h15l5.5 6H11zM11 9.6h26l-8.2 8.7a14 14 0 0 0-9.6 0z|M24 19a13 13 0 1 1 0 26 13 13 0 0 1 0-26zm0 4.3a8.7 8.7 0 1 0 0 17.4 8.7 8.7 0 0 0 0-17.4z',
  bars: 'M5 4h38v40H5zM10 9v12.5h4V9zM18 9v12.5h4V9zM26 9v12.5h4V9zM34 9v12.5h4V9zM10 26.5V39h4V26.5zM18 26.5V39h4V26.5zM26 26.5V39h4V26.5zM34 26.5V39h4V26.5z',
  parking: 'M10 3h28a7 7 0 0 1 7 7v28a7 7 0 0 1-7 7H10a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7zM16 11v26h6v-8.5h4.3c6 0 9.7-3.4 9.7-8.8S32.3 11 26.3 11zM22 16.2h3.7c2.7 0 4.2 1.3 4.2 3.5s-1.5 3.6-4.2 3.6H22z',
};
export type IconName = keyof typeof ART;

/** The world board travels by more than train, and makes its power another way. */
const WORLD: Partial<Record<number, IconName>> = { 12: 'sun', 15: 'ship', 25: 'plane', 28: 'wind', 35: 'rocket' };

/** The pictogram of a space; null for a street, which has its colour, and for GO. */
export function iconOf(i: number, board: BoardId): IconName | null {
  if (board === 'world' && WORLD[i]) return WORLD[i];
  switch (BOARD[i]!.kind) {
    case 'station': return 'train';
    case 'utility': return i === 12 ? 'bulb' : 'tap';
    case 'chance': return 'chance';
    case 'fund': return 'fund';
    case 'tax': return i === 4 ? 'tax' : 'ring';
    case 'jail': case 'gotojail': return 'bars';
    case 'parking': return 'parking';
    default: return null;
  }
}

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="currentColor" fillRule="evenodd" aria-hidden>
      {ART[name].split('|').map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
export function SpaceIcon({ i, board, className }: { i: number; board: BoardId; className?: string }) {
  const name = iconOf(i, board);
  return name && <Icon name={name} className={className} />;
}
