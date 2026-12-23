/** Colours by name. Their values are in theme.css, so they change with the look. */
import { BOARD, type Group } from '@meridian/game';

export const inkOfGroup = (g: Group): string => `var(--g-${g})`;
export const inkOf = (i: number): string => {
  const g = BOARD[i]!.group;
  return g ? inkOfGroup(g) : 'var(--keyline)';
};
/** Players, by token. Told apart with common colour blindness too, and always shown with the token's shape. */
export const inkOfToken = (t: number): string => `var(--p-${t % 8})`;
