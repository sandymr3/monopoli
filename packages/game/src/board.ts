/**
 * The boards: 40 spaces, clockwise from GO. Prices, rents and building costs are the classic ones and
 * the same on every board; a board is only a set of names. Each name stands in the same row as its
 * colour and price, so the two can't drift apart. On the boards of cities a colour is one country or
 * one state. A space is known everywhere by its index, so renaming one (the host can) never touches
 * the rules.
 */
export type Group = 'brown' | 'sky' | 'pink' | 'orange' | 'red' | 'yellow' | 'green' | 'navy';
export type SpaceKind = 'go' | 'street' | 'station' | 'utility' | 'chance' | 'fund' | 'tax' | 'jail' | 'parking' | 'gotojail';
export type BoardId = 'world' | 'india' | 'us' | 'london';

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

interface About {
  name: string;
  /** The one it usually has; the host can pick another. */
  currency: string;
  /** What a street and a station are called here, one and many. */
  street: string;
  streets: string;
  station: string;
  stations: string;
  /** On a board of cities: where those of each colour are, and what such a place is called. */
  regions?: Record<Group, string>;
  region?: 'country' | 'state';
}
const cities = { street: 'City', streets: 'Cities' };
const streets = { street: 'Street', streets: 'Streets' };
export const BOARDS: Record<BoardId, About> = {
  world: {
    name: 'World cities', currency: '$', ...cities, station: 'Airport', stations: 'Airports', region: 'country',
    regions: { brown: 'Egypt', sky: 'India', pink: 'Spain', orange: 'Japan', red: 'Italy', yellow: 'France', green: 'UK', navy: 'USA' },
  },
  india: {
    name: 'Indian cities', currency: '\u20b9', ...cities, station: 'Station', stations: 'Stations', region: 'state',
    regions: { brown: 'Telangana', sky: 'Uttar Pradesh', pink: 'Rajasthan', orange: 'West Bengal', red: 'Tamil Nadu', yellow: 'Karnataka', green: 'Maharashtra', navy: 'Delhi' },
  },
  us: { name: 'US streets', currency: '$', ...streets, station: 'Railroad', stations: 'Railroads' },
  london: { name: 'London streets', currency: '\u00a3', ...streets, station: 'Station', stations: 'Stations' },
};
export const BOARD_IDS = Object.keys(BOARDS) as readonly BoardId[];

export const GROUPS: readonly Group[] = ['brown', 'sky', 'pink', 'orange', 'red', 'yellow', 'green', 'navy'];
export const GROUP_NAMES: Record<Group, string> = {
  brown: 'Brown', sky: 'Light Blue', pink: 'Pink', orange: 'Orange', red: 'Red', yellow: 'Yellow', green: 'Green', navy: 'Dark Blue',
};

type Names = readonly [world: string, india: string, us: string, london: string];
const plain = (kind: SpaceKind, ...[world, india = world, us = world, london = us]: readonly string[]) => ({
  kind, names: { world, india, us, london } as Record<BoardId, string>, price: 0, mortgage: 0, rents: [], build: 0, group: null,
});
const street = (group: Group, names: Names, price: number, build: number, ...rents: number[]) => ({
  ...plain('street', ...names), price, mortgage: price / 2, rents, build, group,
});
const station = (...names: Names) => ({ ...plain('station', ...names), price: 200, mortgage: 100 });
const utility = (name: string) => ({ ...plain('utility', name), price: 150, mortgage: 75 });

export const BOARD: readonly Space[] = [
  plain('go', 'GO'),
  street('brown', ['Luxor', 'Warangal', 'Mediterranean Avenue', 'Old Kent Road'], 60, 50, 2, 10, 30, 90, 160, 250),
  plain('fund', 'Community Chest'),
  street('brown', ['Cairo', 'Hyderabad', 'Baltic Avenue', 'Whitechapel Road'], 60, 50, 4, 20, 60, 180, 320, 450),
  plain('tax', 'Income Tax'),
  station('Dubai Airport', 'Secunderabad Junction', 'Reading Railroad', 'King\u2019s Cross Station'),
  street('sky', ['Mumbai', 'Lucknow', 'Oriental Avenue', 'The Angel, Islington'], 100, 50, 6, 30, 90, 270, 400, 550),
  plain('chance', 'Chance'),
  street('sky', ['Delhi', 'Varanasi', 'Vermont Avenue', 'Euston Road'], 100, 50, 6, 30, 90, 270, 400, 550),
  street('sky', ['Agra', 'Agra', 'Connecticut Avenue', 'Pentonville Road'], 120, 50, 8, 40, 100, 300, 450, 600),
  plain('jail', 'Jail'),
  street('pink', ['Seville', 'Jodhpur', 'St. Charles Place', 'Pall Mall'], 140, 100, 10, 50, 150, 450, 625, 750),
  utility('Electric Company'),
  street('pink', ['Madrid', 'Udaipur', 'States Avenue', 'Whitehall'], 140, 100, 10, 50, 150, 450, 625, 750),
  street('pink', ['Barcelona', 'Jaipur', 'Virginia Avenue', 'Northumberland Avenue'], 160, 100, 12, 60, 180, 500, 700, 900),
  station('Changi Airport', 'Howrah Junction', 'Pennsylvania Railroad', 'Marylebone Station'),
  street('orange', ['Osaka', 'Darjeeling', 'St. James Place', 'Bow Street'], 180, 100, 14, 70, 200, 550, 750, 950),
  plain('fund', 'Community Chest'),
  street('orange', ['Kyoto', 'Howrah', 'Tennessee Avenue', 'Marlborough Street'], 180, 100, 14, 70, 200, 550, 750, 950),
  street('orange', ['Tokyo', 'Kolkata', 'New York Avenue', 'Vine Street'], 200, 100, 16, 80, 220, 600, 800, 1000),
  plain('parking', 'Free Parking'),
  street('red', ['Pisa', 'Thanjavur', 'Kentucky Avenue', 'Strand'], 220, 150, 18, 90, 250, 700, 875, 1050),
  plain('chance', 'Chance'),
  street('red', ['Venice', 'Madurai', 'Indiana Avenue', 'Fleet Street'], 220, 150, 18, 90, 250, 700, 875, 1050),
  street('red', ['Rome', 'Chennai', 'Illinois Avenue', 'Trafalgar Square'], 240, 150, 20, 100, 300, 750, 925, 1100),
  station('Heathrow Airport', 'Kanpur Central', 'B. & O. Railroad', 'Fenchurch St. Station'),
  street('yellow', ['Marseille', 'Hampi', 'Atlantic Avenue', 'Leicester Square'], 260, 150, 22, 110, 330, 800, 975, 1150),
  street('yellow', ['Lyon', 'Mysuru', 'Ventnor Avenue', 'Coventry Street'], 260, 150, 22, 110, 330, 800, 975, 1150),
  utility('Water Works'),
  street('yellow', ['Paris', 'Bengaluru', 'Marvin Gardens', 'Piccadilly'], 280, 150, 24, 120, 360, 850, 1025, 1200),
  plain('gotojail', 'Go To Jail'),
  street('green', ['Liverpool', 'Nagpur', 'Pacific Avenue', 'Regent Street'], 300, 200, 26, 130, 390, 900, 1100, 1275),
  street('green', ['Edinburgh', 'Pune', 'North Carolina Avenue', 'Oxford Street'], 300, 200, 26, 130, 390, 900, 1100, 1275),
  plain('fund', 'Community Chest'),
  street('green', ['London', 'Mumbai', 'Pennsylvania Avenue', 'Bond Street'], 320, 200, 28, 150, 450, 1000, 1200, 1400),
  station('JFK Airport', 'Mumbai CSMT', 'Short Line', 'Liverpool St. Station'),
  plain('chance', 'Chance'),
  street('navy', ['San Francisco', 'Old Delhi', 'Park Place', 'Park Lane'], 350, 200, 35, 175, 500, 1100, 1300, 1500),
  plain('tax', 'Luxury Tax', 'Luxury Tax', 'Luxury Tax', 'Super Tax'),
  street('navy', ['New York', 'New Delhi', 'Boardwalk', 'Mayfair'], 400, 200, 50, 200, 600, 1400, 1700, 2000),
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
