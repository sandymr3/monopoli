/** The two decks. A card is data, so the host can write their own and the engine still runs them. */
export type Deck = 'chance' | 'fund';

export type CardEffect =
  | { k: 'cash'; n: number } // from (+) or to (-) the Bank
  | { k: 'each'; n: number } // from (+) or to (-) every other player
  | { k: 'goto'; to: number } // forward, collecting GO on the way
  | { k: 'station' } // forward to the next station; pay double rent
  | { k: 'utility' } // forward to the next utility; pay 10x a fresh roll
  | { k: 'back'; n: number }
  | { k: 'jail' }
  | { k: 'free' } // Get Out of Jail Free: kept
  | { k: 'pardon' } // Rent Pardon: kept, and one rent needn't be paid
  | { k: 'repairs'; house: number; hotel: number };

/** What a player holds on to until they use it, trade it or leave. */
export type KeptCard = 'free' | 'pardon';

export interface Card {
  /**
   * `cardText` fills in what the effect says: {to} the place, {n} the amount or the number of spaces,
   * {house} and {hotel} the repairs, {station} this board's word for one. So the words always match
   * what the card does, whichever board is played and whatever its spaces are called.
   */
  text: string;
  fx: CardEffect;
}

export const DECK_NAMES: Record<Deck, string> = { chance: 'Chance', fund: 'Community Chest' };

// A kept card is known by its place in its deck, so new cards go at the end.
export const CHANCE: readonly Card[] = [
  { text: 'Green lights all the way. Advance to {to}.', fx: { k: 'goto', to: 0 } },
  { text: 'A film crew is waiting for you. Advance to {to}.', fx: { k: 'goto', to: 39 } },
  { text: 'Your new restaurant opens tonight. Advance to {to}.', fx: { k: 'goto', to: 24 } },
  { text: 'A street fair begins. Advance to {to}.', fx: { k: 'goto', to: 11 } },
  { text: 'Your ticket is booked. Advance to {to}.', fx: { k: 'goto', to: 5 } },
  { text: 'You missed your connection. Advance to the next {station}. If someone owns it, pay double rent.', fx: { k: 'station' } },
  { text: 'Roadworks everywhere. Advance to the next {station}. If someone owns it, pay double rent.', fx: { k: 'station' } },
  { text: 'Time to read the meter. Advance to the next utility. If someone owns it, roll again and pay 10 times the dice.', fx: { k: 'utility' } },
  { text: 'Your shares pay out. Collect {n}.', fx: { k: 'cash', n: 50 } },
  { text: 'A building loan matures. Collect {n}.', fx: { k: 'cash', n: 150 } },
  { text: 'Caught speeding on the ring road. Pay {n}.', fx: { k: 'cash', n: -15 } },
  { text: 'Forgot your keys. Go back {n} spaces.', fx: { k: 'back', n: 3 } },
  { text: 'The police have a few questions. Go directly to Jail.', fx: { k: 'jail' } },
  { text: 'Someone returns a favour: Get Out of Jail Free. Keep it or trade it.', fx: { k: 'free' } },
  { text: 'Storm season. Repairs cost {house} per house and {hotel} per hotel.', fx: { k: 'repairs', house: 25, hotel: 100 } },
  { text: 'You are voted chair of the board. Pay every player {n}.', fx: { k: 'each', n: -50 } },
  { text: 'An owner owes you a favour: Rent Pardon. Keep it to pay no rent once, or trade it.', fx: { k: 'pardon' } },
];

export const FUND: readonly Card[] = [
  { text: 'First in line. Advance to {to}.', fx: { k: 'goto', to: 0 } },
  { text: 'A bank error lands in your favour. Collect {n}.', fx: { k: 'cash', n: 200 } },
  { text: 'You sell a painting. Collect {n}.', fx: { k: 'cash', n: 50 } },
  { text: 'Holiday savings mature. Collect {n}.', fx: { k: 'cash', n: 100 } },
  { text: 'Tax refund. Collect {n}.', fx: { k: 'cash', n: 20 } },
  { text: 'Life insurance pays out. Collect {n}.', fx: { k: 'cash', n: 100 } },
  { text: 'Consulting fee. Collect {n}.', fx: { k: 'cash', n: 25 } },
  { text: 'Second prize in a photo contest. Collect {n}.', fx: { k: 'cash', n: 10 } },
  { text: 'A distant aunt remembers you. Collect {n}.', fx: { k: 'cash', n: 100 } },
  { text: 'It is your birthday. Collect {n} from every player.', fx: { k: 'each', n: 10 } },
  { text: 'Doctor\u2019s bill. Pay {n}.', fx: { k: 'cash', n: -50 } },
  { text: 'Hospital fees. Pay {n}.', fx: { k: 'cash', n: -100 } },
  { text: 'School fees. Pay {n}.', fx: { k: 'cash', n: -50 } },
  { text: 'A pile of unpaid parking tickets. Go directly to Jail.', fx: { k: 'jail' } },
  { text: 'You know a good lawyer: Get Out of Jail Free. Keep it or trade it.', fx: { k: 'free' } },
  { text: 'Street improvements. Pay {house} per house and {hotel} per hotel.', fx: { k: 'repairs', house: 40, hotel: 115 } },
  { text: 'Your good name opens doors: Rent Pardon. Keep it to pay no rent once, or trade it.', fx: { k: 'pardon' } },
];

const int = (v: unknown, lo: number, hi: number, d: number): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};

/** A host-written card, made safe: unknown effects become "collect 0", numbers are clamped. */
export function cleanCard(v: unknown): Card {
  const o = (v && typeof v === 'object' ? v : {}) as { text?: unknown; fx?: Record<string, unknown> };
  const text = String(o.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'A quiet day.';
  const f = (o.fx && typeof o.fx === 'object' ? o.fx : {}) as Record<string, unknown>;
  const fx = ((): CardEffect => {
    switch (f.k) {
      case 'cash': return { k: 'cash', n: int(f.n, -1000, 1000, 0) };
      case 'each': return { k: 'each', n: int(f.n, -200, 200, 0) };
      case 'goto': return { k: 'goto', to: int(f.to, 0, 39, 0) };
      case 'back': return { k: 'back', n: int(f.n, 1, 12, 3) };
      case 'repairs': return { k: 'repairs', house: int(f.house, 0, 200, 25), hotel: int(f.hotel, 0, 500, 100) };
      case 'station': case 'utility': case 'jail': case 'free': case 'pardon': return { k: f.k };
      default: return { k: 'cash', n: 0 };
    }
  })();
  return { text, fx };
}
