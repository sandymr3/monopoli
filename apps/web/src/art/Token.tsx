import { CarFront, Compass, Crown, Gem, Plane, Ship, TrainFront, Umbrella, type LucideIcon } from 'lucide-react';
import { inkOfToken } from './colors.ts';

const GLYPHS: LucideIcon[] = [TrainFront, Ship, Plane, CarFront, Compass, Crown, Gem, Umbrella];
export const TOKEN_NAMES = ['Train', 'Ship', 'Plane', 'Car', 'Compass', 'Crown', 'Gem', 'Umbrella'];

/** A player's counter: a disc in their colour with their sign on it. `size` is any CSS length. */
export function Token({ token, size = '1.5rem', className = '' }: { token: number; size?: string; className?: string }) {
  const Glyph = GLYPHS[token % GLYPHS.length]!;
  return (
    <span className={`token ${className}`} style={{ width: size, height: size, '--tone': inkOfToken(token) } as React.CSSProperties} aria-hidden>
      <Glyph strokeWidth={2.2} />
    </span>
  );
}
