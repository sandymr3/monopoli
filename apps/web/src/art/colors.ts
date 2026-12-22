import { BOARD, type Group } from '@meridian/game';

/** The deed bands, as printing inks on warm paper. */
export const GROUP_INK: Record<Group, string> = {
  brown: '#7d4f33', sky: '#6fb1d6', pink: '#c0508c', orange: '#dd8427', red: '#c23a30', yellow: '#e2b62f', green: '#2c8b58', navy: '#29428f',
};
export const STATION_INK = '#3d4759';
export const UTILITY_INK = '#7c8798';
export const inkOf = (i: number): string => {
  const s = BOARD[i]!;
  return s.group ? GROUP_INK[s.group] : s.kind === 'station' ? STATION_INK : UTILITY_INK;
};
/** Players, by token. Told apart with common colour blindness too, and always shown with the token's shape. */
export const PLAYER_INK = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'];
export const inkOfToken = (t: number): string => PLAYER_INK[t % PLAYER_INK.length]!;
