/**
 * The board: 40 spaces, clockwise from GO. Prices, rents and building costs are the classic
 * ones; the places are original. A space is known everywhere by its index, so renaming one
 * (the host can) never touches the rules.
 */
export type Group = 'brown' | 'sky' | 'pink' | 'orange' | 'red' | 'yellow' | 'green' | 'navy';
export type SpaceKind = 'go' | 'street' | 'station' | 'utility' | 'chance' | 'fund' | 'tax' | 'jail' | 'parking' | 'gotojail';

export interface Space {
  i: number;
  kind: SpaceKind;
  name: string;
  /** Streets, stations and utilities. */
  price: number;
  mortgage: number;
  /** Streets only: rent with 0-4 houses, then a hotel. */
  rents: readonly number[];
  build: number;
  group: Group | null;
}

export const GROUPS: readonly Group[] = ['brown', 'sky', 'pink', 'orange', 'red', 'yellow', 'green', 'navy'];
export const GROUP_NAMES: Record<Group, string> = {
  brown: 'Brown', sky: 'Light Blue', pink: 'Pink', orange: 'Orange', red: 'Red', yellow: 'Yellow', green: 'Green', navy: 'Dark Blue',
};

const plain = (kind: SpaceKind, name: string) => ({ kind, name, price: 0, mortgage: 0, rents: [], build: 0, group: null });
const street = (group: Group, name: string, price: number, build: number, ...rents: number[]) => ({
  kind: 'street' as const, name, price, mortgage: price / 2, rents, build, group,
});
const station = (name: string) => ({ ...plain('station', name), price: 200, mortgage: 100 });
const utility = (name: string) => ({ ...plain('utility', name), price: 150, mortgage: 75 });

export const BOARD: readonly Space[] = [
  plain('go', 'GO'),
  street('brown', 'Accra', 60, 50, 2, 10, 30, 90, 160, 250),
  plain('fund', 'Community Fund'),
  street('brown', 'Quito', 60, 50, 4, 20, 60, 180, 320, 450),
  plain('tax', 'Income Tax'),
  station('Savanna Line'),
  street('sky', 'Hanoi', 100, 50, 6, 30, 90, 270, 400, 550),
  plain('chance', 'Chance'),
  street('sky', 'Lima', 100, 50, 6, 30, 90, 270, 400, 550),
  street('sky', 'Nairobi', 120, 50, 8, 40, 100, 300, 450, 600),
  plain('jail', 'Jail'),
  street('pink', 'Cairo', 140, 100, 10, 50, 150, 450, 625, 750),
  utility('Solar Grid'),
  street('pink', 'Bogotá', 140, 100, 10, 50, 150, 450, 625, 750),
  street('pink', 'Manila', 160, 100, 12, 60, 180, 500, 700, 900),
  station('Pacific Rail'),
  street('orange', 'Jaipur', 180, 100, 14, 70, 200, 550, 750, 950),
  plain('fund', 'Community Fund'),
  street('orange', 'Kraków', 180, 100, 14, 70, 200, 550, 750, 950),
  street('orange', 'Lisbon', 200, 100, 16, 80, 220, 600, 800, 1000),
  plain('parking', 'Free Parking'),
  street('red', 'Istanbul', 220, 150, 18, 90, 250, 700, 875, 1050),
  plain('chance', 'Chance'),
  street('red', 'Mexico City', 220, 150, 18, 90, 250, 700, 875, 1050),
  street('red', 'Cape Town', 240, 150, 20, 100, 300, 750, 925, 1100),
  station('Alpine Railway'),
  street('yellow', 'Berlin', 260, 150, 22, 110, 330, 800, 975, 1150),
  street('yellow', 'Rio', 260, 150, 22, 110, 330, 800, 975, 1150),
  utility('Tidal Works'),
  street('yellow', 'Seoul', 280, 150, 24, 120, 360, 850, 1025, 1200),
  plain('gotojail', 'Go To Jail'),
  street('green', 'Sydney', 300, 200, 26, 130, 390, 900, 1100, 1275),
  street('green', 'Dubai', 300, 200, 26, 130, 390, 900, 1100, 1275),
  plain('fund', 'Community Fund'),
  street('green', 'Paris', 320, 200, 28, 150, 450, 1000, 1200, 1400),
  station('Meridian Express'),
  plain('chance', 'Chance'),
  street('navy', 'London', 350, 200, 35, 175, 500, 1100, 1300, 1500),
  plain('tax', 'Luxury Tax'),
  street('navy', 'Tokyo', 400, 200, 50, 200, 600, 1400, 1700, 2000),
].map((s, i) => ({ i, ...s }));

export const GO = 0;
export const JAIL = 10;
export const PARKING = 20;
export const INCOME_TAX = 4;

export const isOwnable = (i: number): boolean => (BOARD[i]?.price ?? 0) > 0;
export const OWNABLE: readonly number[] = BOARD.filter((s) => s.price > 0).map((s) => s.i);
export const STATIONS: readonly number[] = BOARD.filter((s) => s.kind === 'station').map((s) => s.i);
export const UTILITIES: readonly number[] = BOARD.filter((s) => s.kind === 'utility').map((s) => s.i);
const members = Object.fromEntries(GROUPS.map((g) => [g, BOARD.filter((s) => s.group === g).map((s) => s.i)])) as Record<Group, number[]>;
export const groupSpaces = (g: Group): readonly number[] => members[g];

/** Everything that counts as a set with this space: its colour group, or all stations or utilities. */
export function siblings(i: number): readonly number[] {
  const s = BOARD[i]!;
  return s.group ? members[s.group] : s.kind === 'station' ? STATIONS : s.kind === 'utility' ? UTILITIES : [];
}
