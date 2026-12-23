/**
 * The boards: 40 spaces, clockwise from GO. Prices, rents and building costs are the classic ones and
 * the same on every board; a board is only a set of names. Each name stands in the same row as its
 * colour and price, as on the official boards, so the two can't drift apart. A space is known
 * everywhere by its index, so renaming one (the host can) never touches the rules.
 */
export type Group = 'brown' | 'sky' | 'pink' | 'orange' | 'red' | 'yellow' | 'green' | 'navy';
export type SpaceKind = 'go' | 'street' | 'station' | 'utility' | 'chance' | 'fund' | 'tax' | 'jail' | 'parking' | 'gotojail';
export type BoardId = 'us' | 'london' | 'world';

export interface Space {
  i: number;
  kind: SpaceKind;
  /** What it is called on each board. Use `spaceName` for the board being played. */
  names: Record<BoardId, string>;
  /** Streets, stations and utilities. */
  price: number;
  mortgage: number;
  /** Streets only: rent with 0-4 houses, then a hotel. */
  rents: readonly number[];
  build: number;
  group: Group | null;
}

/** The currency is the one a board usually has; the host can pick another. */
export const BOARDS: Record<BoardId, { name: string; currency: string; station: string; stations: string }> = {
  us: { name: 'US streets', currency: '$', station: 'Railroad', stations: 'Railroads' },
  london: { name: 'London streets', currency: '\u00a3', station: 'Station', stations: 'Stations' },
  world: { name: 'World cities', currency: '$', station: 'Transport link', stations: 'Transport links' },
};
export const BOARD_IDS = Object.keys(BOARDS) as readonly BoardId[];

export const GROUPS: readonly Group[] = ['brown', 'sky', 'pink', 'orange', 'red', 'yellow', 'green', 'navy'];
export const GROUP_NAMES: Record<Group, string> = {
  brown: 'Brown', sky: 'Light Blue', pink: 'Pink', orange: 'Orange', red: 'Red', yellow: 'Yellow', green: 'Green', navy: 'Dark Blue',
};

type Names = readonly [us: string, london: string, world: string];
const plain = (kind: SpaceKind, ...[us, london = us, world = us]: readonly string[]) => ({
  kind, names: { us, london, world } as Record<BoardId, string>, price: 0, mortgage: 0, rents: [], build: 0, group: null,
});
const street = (group: Group, names: Names, price: number, build: number, ...rents: number[]) => ({
  ...plain('street', ...names), price, mortgage: price / 2, rents, build, group,
});
const station = (...names: Names) => ({ ...plain('station', ...names), price: 200, mortgage: 100 });
const utility = (...names: Names) => ({ ...plain('utility', ...names), price: 150, mortgage: 75 });

export const BOARD: readonly Space[] = [
  plain('go', 'GO'),
  street('brown', ['Mediterranean Avenue', 'Old Kent Road', 'Gdynia'], 60, 50, 2, 10, 30, 90, 160, 250),
  plain('fund', 'Community Chest'),
  street('brown', ['Baltic Avenue', 'Whitechapel Road', 'Taipei'], 60, 50, 4, 20, 60, 180, 320, 450),
  plain('tax', 'Income Tax'),
  station('Reading Railroad', 'King\u2019s Cross Station', 'Meridian Rail'),
  street('sky', ['Oriental Avenue', 'The Angel, Islington', 'Tokyo'], 100, 50, 6, 30, 90, 270, 400, 550),
  plain('chance', 'Chance'),
  street('sky', ['Vermont Avenue', 'Euston Road', 'Barcelona'], 100, 50, 6, 30, 90, 270, 400, 550),
  street('sky', ['Connecticut Avenue', 'Pentonville Road', 'Athens'], 120, 50, 8, 40, 100, 300, 450, 600),
  plain('jail', 'Jail'),
  street('pink', ['St. Charles Place', 'Pall Mall', 'Istanbul'], 140, 100, 10, 50, 150, 450, 625, 750),
  utility('Electric Company', 'Electric Company', 'Solar Energy'),
  street('pink', ['States Avenue', 'Whitehall', 'Kyiv'], 140, 100, 10, 50, 150, 450, 625, 750),
  street('pink', ['Virginia Avenue', 'Northumberland Avenue', 'Toronto'], 160, 100, 12, 60, 180, 500, 700, 900),
  station('Pennsylvania Railroad', 'Marylebone Station', 'Meridian Cruise'),
  street('orange', ['St. James Place', 'Bow Street', 'Rome'], 180, 100, 14, 70, 200, 550, 750, 950),
  plain('fund', 'Community Chest'),
  street('orange', ['Tennessee Avenue', 'Marlborough Street', 'Shanghai'], 180, 100, 14, 70, 200, 550, 750, 950),
  street('orange', ['New York Avenue', 'Vine Street', 'Vancouver'], 200, 100, 16, 80, 220, 600, 800, 1000),
  plain('parking', 'Free Parking'),
  street('red', ['Kentucky Avenue', 'Strand', 'Sydney'], 220, 150, 18, 90, 250, 700, 875, 1050),
  plain('chance', 'Chance'),
  street('red', ['Indiana Avenue', 'Fleet Street', 'New York'], 220, 150, 18, 90, 250, 700, 875, 1050),
  street('red', ['Illinois Avenue', 'Trafalgar Square', 'London'], 240, 150, 20, 100, 300, 750, 925, 1100),
  station('B. & O. Railroad', 'Fenchurch St. Station', 'Meridian Air'),
  street('yellow', ['Atlantic Avenue', 'Leicester Square', 'Beijing'], 260, 150, 22, 110, 330, 800, 975, 1150),
  street('yellow', ['Ventnor Avenue', 'Coventry Street', 'Hong Kong'], 260, 150, 22, 110, 330, 800, 975, 1150),
  utility('Water Works', 'Water Works', 'Wind Energy'),
  street('yellow', ['Marvin Gardens', 'Piccadilly', 'Jerusalem'], 280, 150, 24, 120, 360, 850, 1025, 1200),
  plain('gotojail', 'Go To Jail'),
  street('green', ['Pacific Avenue', 'Regent Street', 'Paris'], 300, 200, 26, 130, 390, 900, 1100, 1275),
  street('green', ['North Carolina Avenue', 'Oxford Street', 'Belgrade'], 300, 200, 26, 130, 390, 900, 1100, 1275),
  plain('fund', 'Community Chest'),
  street('green', ['Pennsylvania Avenue', 'Bond Street', 'Cape Town'], 320, 200, 28, 150, 450, 1000, 1200, 1400),
  station('Short Line', 'Liverpool St. Station', 'Meridian Space'),
  plain('chance', 'Chance'),
  street('navy', ['Park Place', 'Park Lane', 'Riga'], 350, 200, 35, 175, 500, 1100, 1300, 1500),
  plain('tax', 'Luxury Tax', 'Super Tax'),
  street('navy', ['Boardwalk', 'Mayfair', 'Montreal'], 400, 200, 50, 200, 600, 1400, 1700, 2000),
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
