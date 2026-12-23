/** How long each thing takes on screen, in ms. The host's bots wait for the same times. */
import type { GameEvent } from '@meridian/game';

export const DICE_MS = 1150;
export const LAND_MS = 260;
export const CARD_MS = 2600;
export const stepMs = (steps: number): number => (steps > 14 ? 90 : steps > 7 ? 135 : 170);
export const stepsOf = (from: number, to: number, how: 'walk' | 'back' | 'jail'): number =>
  how === 'back' ? (from - to + 40) % 40 : how === 'jail' ? 1 : (to - from + 40) % 40 || 40;

export function cost(e: GameEvent): number {
  switch (e.t) {
    case 'begin': return 2600;
    case 'deal': return 500;
    case 'roll': return DICE_MS;
    case 'move': return e.how === 'jail' ? 900 : stepsOf(e.from, e.to, e.how) * stepMs(stepsOf(e.from, e.to, e.how)) + LAND_MS;
    case 'pay': return e.why === 'rent' || e.why === 'tax' || e.why === 'card' || e.why === 'parking' ? 620 : 260;
    case 'card': return CARD_MS;
    case 'buy': return 500;
    case 'sold': return 700;
    case 'set': return 1100;
    case 'jail': return 1000;
    case 'free': return 400;
    case 'pardon': return 1600;
    case 'out': return 1900;
    case 'event': return 1800;
    case 'build': return 260;
    case 'turn': return 200;
    case 'trade': return e.what === 'done' ? 700 : 0;
    default: return 0;
  }
}
export const pace = (ev: readonly GameEvent[]): number => ev.reduce((n, e) => n + cost(e), 0);
