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
  | { k: 'repairs'; house: number; hotel: number };

export interface Card {
  text: string;
  fx: CardEffect;
}

export const DECK_NAMES: Record<Deck, string> = { chance: 'Chance', fund: 'Community Fund' };

export const CHANCE: readonly Card[] = [
  { text: 'Red carpet, no queue. Advance to GO.', fx: { k: 'goto', to: 0 } },
  { text: 'A film crew needs you in Tokyo. Advance there.', fx: { k: 'goto', to: 39 } },
  { text: 'Your restaurant opens in Cape Town. Advance there.', fx: { k: 'goto', to: 24 } },
  { text: 'A trade fair begins in Cairo. Advance there.', fx: { k: 'goto', to: 11 } },
  { text: 'Night train booked. Advance to the Savanna Line.', fx: { k: 'goto', to: 5 } },
  { text: 'Missed your connection. Advance to the next station and pay double rent.', fx: { k: 'station' } },
  { text: 'All flights grounded. Advance to the next station and pay double rent.', fx: { k: 'station' } },
  { text: 'Power audit. Advance to the next utility and pay 10 times a fresh roll.', fx: { k: 'utility' } },
  { text: 'Your shares pay out. Collect 50.', fx: { k: 'cash', n: 50 } },
  { text: 'A building loan matures. Collect 150.', fx: { k: 'cash', n: 150 } },
  { text: 'Caught speeding on the ring road. Pay 15.', fx: { k: 'cash', n: -15 } },
  { text: 'Forgot your passport. Go back 3 spaces.', fx: { k: 'back', n: 3 } },
  { text: 'Customs found the paperwork. Go directly to Jail.', fx: { k: 'jail' } },
  { text: 'Diplomatic favour: Get Out of Jail Free. Keep it or trade it.', fx: { k: 'free' } },
  { text: 'Storm season. Repairs cost 25 per house and 100 per hotel.', fx: { k: 'repairs', house: 25, hotel: 100 } },
  { text: 'You are voted chair of the board. Pay every player 50.', fx: { k: 'each', n: -50 } },
];

export const FUND: readonly Card[] = [
  { text: 'First in line at the border. Advance to GO.', fx: { k: 'goto', to: 0 } },
  { text: 'A bank error lands in your favour. Collect 200.', fx: { k: 'cash', n: 200 } },
  { text: 'You sell a painting. Collect 50.', fx: { k: 'cash', n: 50 } },
  { text: 'Holiday savings mature. Collect 100.', fx: { k: 'cash', n: 100 } },
  { text: 'Tax refund. Collect 20.', fx: { k: 'cash', n: 20 } },
  { text: 'Life insurance pays out. Collect 100.', fx: { k: 'cash', n: 100 } },
  { text: 'Consulting fee. Collect 25.', fx: { k: 'cash', n: 25 } },
  { text: 'Second prize in a photo contest. Collect 10.', fx: { k: 'cash', n: 10 } },
  { text: 'A distant aunt remembers you. Collect 100.', fx: { k: 'cash', n: 100 } },
  { text: 'It is your birthday. Collect 10 from every player.', fx: { k: 'each', n: 10 } },
  { text: 'Doctor\u2019s bill. Pay 50.', fx: { k: 'cash', n: -50 } },
  { text: 'Hospital fees. Pay 100.', fx: { k: 'cash', n: -100 } },
  { text: 'School fees. Pay 50.', fx: { k: 'cash', n: -50 } },
  { text: 'Wrong stamp in your passport. Go directly to Jail.', fx: { k: 'jail' } },
  { text: 'A friend at the embassy: Get Out of Jail Free. Keep it or trade it.', fx: { k: 'free' } },
  { text: 'Street improvements: pay 40 per house and 115 per hotel.', fx: { k: 'repairs', house: 40, hotel: 115 } },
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
      case 'station': case 'utility': case 'jail': case 'free': return { k: f.k };
      default: return { k: 'cash', n: 0 };
    }
  })();
  return { text, fx };
}
