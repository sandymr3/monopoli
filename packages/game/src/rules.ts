/**
 * Every rule the host can change, in one table. The settings screen, its tooltips, the checks on
 * what the network sends and the presets are all made from it, and the engine reads the same
 * object, so a setting can't be shown without being enforced.
 */
import { BOARD, BOARD_IDS, BOARDS, GROUP_NAMES, OWNABLE, type BoardId, type Group } from './board.ts';
import { CHANCE, cleanCard, FUND, type Card } from './cards.ts';

export type WinRule = 'last' | 'networth' | 'sets' | 'firstout';
export type DropRule = 'bot' | 'skip' | 'forfeit';
export type EstateRule = 'creditor' | 'bank';

export interface Rules {
  /** Which names the spaces have. */
  board: BoardId;
  // Economy
  startCash: number;
  fairStart: boolean;
  goSalary: number;
  goDouble: boolean;
  incomeTax: number;
  luxuryTax: number;
  parkingReward: boolean;
  parkingBase: number;
  parkingPot: boolean;
  dealCount: number;
  dealBalanced: boolean;
  currency: string;
  // Turns
  randomOrder: boolean;
  doublesExtra: boolean;
  doublesLimit: number;
  turnSeconds: number;
  timeoutSkips: boolean;
  autoRoll: boolean;
  turnNotices: boolean;
  maxTurns: number;
  dropGrace: number;
  dropRule: DropRule;
  // Property
  buying: boolean;
  buyAfterLaps: number;
  auctions: boolean;
  auctionStart: number;
  auctionStep: number;
  auctionSeconds: number;
  trading: boolean;
  rent: boolean;
  setDoubles: boolean;
  pardonCards: boolean;
  mortgages: boolean;
  mortgageInterest: number;
  mortgageTransferFee: boolean;
  building: boolean;
  evenBuilding: boolean;
  buildCostPct: number;
  houses: number;
  hotels: number;
  // Jail
  jailFee: number;
  jailTries: number;
  jailCards: boolean;
  jailPayAnytime: boolean;
  jailRent: boolean;
  // Length and winning
  win: WinRule;
  winNetWorth: number;
  winSets: number;
  maxMinutes: number;
  estate: EstateRule;
  // Extras
  events: boolean;
  eventChance: number;
  evDoubleRent: boolean;
  evDiscount: boolean;
  evTaxRefund: boolean;
  evBonusRound: boolean;
  evLuckyRoll: boolean;
  eventSpaces: boolean;
  bonusCards: boolean;
  doublesBonus: number;
  reshuffle: boolean;
  customCards: boolean;
  chanceDeck: Card[];
  fundDeck: Card[];
  names: Record<string, string>;
}

export type Category = 'economy' | 'turns' | 'property' | 'jail' | 'length' | 'extras';
export const CATEGORY_NAMES: Record<Category, string> = {
  economy: 'Economy', turns: 'Turns', property: 'Property', jail: 'Jail', length: 'Length and winning', extras: 'Extras',
};

type ScalarKey = Exclude<keyof Rules, 'chanceDeck' | 'fundDeck' | 'names'>;
interface Base {
  key: ScalarKey;
  cat: Category;
  label: string;
  help: string;
  /** Only matters (and is only shown as active) when this other toggle is on, or this choice made. */
  needs?: [ScalarKey, boolean | string];
  /** Only matters while at least one of these is on. */
  needsAny?: ScalarKey[];
  /** Changes what things are called, not how they work, so it never turns a preset into a custom game. */
  style?: true;
}
export type RuleDef =
  | (Base & { type: 'toggle' })
  | (Base & { type: 'number'; min: number; max: number; step: number; unit?: 'money' | 'percent' | 'seconds' | 'minutes'; zero?: string; slider?: boolean })
  | (Base & { type: 'choice'; options: readonly { v: string | number; label: string }[] });

export const RULE_DEFS: readonly RuleDef[] = [
  { key: 'board', cat: 'economy', type: 'choice', style: true, label: 'Board', help: 'Which cities or streets are on the spaces. Colours, prices and rents are the same on every board.', options: BOARD_IDS.map((v) => ({ v, label: BOARDS[v].name })) },
  { key: 'startCash', cat: 'economy', type: 'number', min: 300, max: 10000, step: 50, unit: 'money', slider: true, label: 'Starting cash', help: 'What every player begins with. Less cash makes a sharper, shorter game.' },
  { key: 'fairStart', cat: 'economy', type: 'toggle', label: 'Fair Start bonus', help: 'Moving earlier means first pick of the properties. Later seats get a small cash bonus that evens out the odds, measured over thousands of simulated games.' },
  { key: 'goSalary', cat: 'economy', type: 'number', min: 0, max: 2000, step: 10, unit: 'money', slider: true, label: 'GO salary', help: 'Paid by the Bank each time a player passes or lands on GO.' },
  { key: 'goDouble', cat: 'economy', type: 'toggle', label: 'Double salary for landing on GO', help: 'Stopping exactly on GO pays the salary twice.' },
  { key: 'incomeTax', cat: 'economy', type: 'number', min: 0, max: 1000, step: 10, unit: 'money', label: 'Income Tax', help: 'Paid when landing on Income Tax.' },
  { key: 'luxuryTax', cat: 'economy', type: 'number', min: 0, max: 1000, step: 10, unit: 'money', label: 'Luxury Tax', help: 'Paid when landing on Luxury Tax.' },
  { key: 'parkingReward', cat: 'economy', type: 'toggle', label: 'Free Parking reward', help: 'Landing on Free Parking pays out. Off in the classic rules, because extra money makes games longer.' },
  { key: 'parkingBase', cat: 'economy', type: 'number', min: 0, max: 2000, step: 25, unit: 'money', label: 'Jackpot starts at', help: 'What the Bank puts in the Free Parking jackpot at the start and after each win.', needs: ['parkingReward', true] },
  { key: 'parkingPot', cat: 'economy', type: 'toggle', label: 'Taxes and fees feed the jackpot', help: 'Taxes, card fines and jail fees go to the Free Parking jackpot instead of the Bank.', needs: ['parkingReward', true] },
  { key: 'dealCount', cat: 'economy', type: 'number', min: 0, max: 5, step: 1, zero: 'None', label: 'Properties dealt at the start', help: 'Each player begins with this many random properties, free of charge. Speeds up the opening.' },
  { key: 'dealBalanced', cat: 'economy', type: 'toggle', label: 'Balance the deal with cash', help: 'Players dealt cheaper properties get the difference in cash, so nobody starts ahead.' },
  { key: 'currency', cat: 'economy', type: 'choice', style: true, label: 'Currency symbol', help: 'Only changes how money is shown.', options: ['$', '€', '£', '₹', '¥'].map((v) => ({ v, label: v })) },

  { key: 'randomOrder', cat: 'turns', type: 'toggle', label: 'Random turn order', help: 'A verified random draw decides who goes first. Off: the order of the lobby list.' },
  { key: 'doublesExtra', cat: 'turns', type: 'toggle', label: 'Extra turn for doubles', help: 'Rolling the same number on both dice gives another roll.' },
  { key: 'doublesLimit', cat: 'turns', type: 'number', min: 2, max: 6, step: 1, label: 'Doubles in a row before Jail', help: 'Rolling this many doubles in one turn sends the player straight to Jail.', needs: ['doublesExtra', true] },
  { key: 'turnSeconds', cat: 'turns', type: 'choice', label: 'Time per decision', help: 'How long a player has for each decision: rolling, buying, raising money or ending the turn.', options: [{ v: 30, label: '30 s' }, { v: 60, label: '60 s' }, { v: 90, label: '90 s' }, { v: 120, label: '120 s' }, { v: 0, label: 'Unlimited' }] },
  { key: 'timeoutSkips', cat: 'turns', type: 'toggle', label: 'Skip the turn when time runs out', help: 'On: an unrolled turn is lost. Off: the dice are rolled for the player and they pass on buying.' },
  { key: 'autoRoll', cat: 'turns', type: 'toggle', label: 'Roll automatically', help: 'The dice roll by themselves shortly after a turn begins, except in Jail.' },
  { key: 'turnNotices', cat: 'turns', type: 'toggle', label: 'Turn notifications', help: 'A chime and a banner when it is your turn, and a mark in the browser tab.' },
  { key: 'maxTurns', cat: 'turns', type: 'number', min: 0, max: 200, step: 5, zero: 'No limit', label: 'Turns per player', help: 'The match ends when everyone has had this many turns, and the richest player wins.' },
  { key: 'dropGrace', cat: 'turns', type: 'number', min: 0, max: 300, step: 15, unit: 'seconds', label: 'Wait for a dropped player', help: 'How long the game waits for someone who lost their connection before the next setting applies. They can always come back.' },
  { key: 'dropRule', cat: 'turns', type: 'choice', label: 'After waiting', help: 'A bot can keep their seat warm until they return, their turns can be skipped, or they can forfeit the match.', options: [{ v: 'bot', label: 'Bot plays' }, { v: 'skip', label: 'Skip turns' }, { v: 'forfeit', label: 'Forfeit' }] },

  { key: 'buying', cat: 'property', type: 'toggle', label: 'Buy when landing', help: 'Players may buy an unowned property they land on. Off: it goes straight to auction (or stays with the Bank if auctions are off too).' },
  { key: 'buyAfterLaps', cat: 'property', type: 'number', min: 0, max: 3, step: 1, zero: 'At once', label: 'Laps before buying', help: 'Players must pass GO this many times before they can buy or bid.' },
  { key: 'auctions', cat: 'property', type: 'toggle', label: 'Auctions', help: 'A property that isn\u2019t bought is auctioned to everyone, including the player who passed.' },
  { key: 'auctionStart', cat: 'property', type: 'number', min: 0, max: 500, step: 5, unit: 'money', label: 'Opening bid', help: 'The lowest first bid in an auction.', needs: ['auctions', true] },
  { key: 'auctionStep', cat: 'property', type: 'number', min: 1, max: 100, step: 1, unit: 'money', label: 'Smallest raise', help: 'Each bid must beat the last by at least this much.', needs: ['auctions', true] },
  { key: 'auctionSeconds', cat: 'property', type: 'number', min: 5, max: 60, step: 1, unit: 'seconds', label: 'Auction clock', help: 'An auction ends when nobody has bid for this long.', needs: ['auctions', true] },
  { key: 'trading', cat: 'property', type: 'toggle', label: 'Trading', help: 'Players can swap properties, cash and the cards they keep.' },
  { key: 'rent', cat: 'property', type: 'toggle', label: 'Rent', help: 'Owners collect rent. Turning this off makes a gentle property race.' },
  { key: 'setDoubles', cat: 'property', type: 'toggle', label: 'Double rent for a full set', help: 'When one player owns a whole colour, the properties without houses charge twice the rent.', needs: ['rent', true] },
  { key: 'pardonCards', cat: 'property', type: 'toggle', label: 'Rent Pardon cards', help: 'Each deck has one. Whoever draws it keeps it, and can use it to pay no rent once. Off: those two cards are taken out of the decks.', needs: ['rent', true] },
  { key: 'mortgages', cat: 'property', type: 'toggle', label: 'Mortgages', help: 'Properties can be mortgaged to the Bank for half their price. No rent is collected on them.' },
  { key: 'mortgageInterest', cat: 'property', type: 'number', min: 0, max: 50, step: 5, unit: 'percent', label: 'Mortgage interest', help: 'Added to the mortgage value when it is paid off.', needs: ['mortgages', true] },
  { key: 'mortgageTransferFee', cat: 'property', type: 'toggle', label: 'Interest on receiving a mortgaged property', help: 'Whoever receives a mortgaged property in a trade or bankruptcy pays the interest at once.', needs: ['mortgages', true] },
  { key: 'building', cat: 'property', type: 'toggle', label: 'Houses and hotels', help: 'Owners of a full colour can build on it.' },
  { key: 'evenBuilding', cat: 'property', type: 'toggle', label: 'Build evenly', help: 'The properties of a colour may differ by at most one house.', needs: ['building', true] },
  { key: 'buildCostPct', cat: 'property', type: 'number', min: 25, max: 300, step: 25, unit: 'percent', slider: true, label: 'Building cost', help: 'A percentage of the classic price of houses and hotels.', needs: ['building', true] },
  { key: 'houses', cat: 'property', type: 'number', min: 8, max: 88, step: 4, label: 'Houses in the Bank', help: 'When they run out, nobody can build until some are sold back.', needs: ['building', true] },
  { key: 'hotels', cat: 'property', type: 'number', min: 0, max: 22, step: 1, label: 'Hotels in the Bank', help: 'When they run out, four houses is the most a property can have.', needs: ['building', true] },

  { key: 'jailFee', cat: 'jail', type: 'number', min: 0, max: 500, step: 10, unit: 'money', label: 'Release fee', help: 'The price of leaving Jail without doubles or a card.' },
  { key: 'jailTries', cat: 'jail', type: 'number', min: 1, max: 5, step: 1, label: 'Tries to roll doubles', help: 'After the last failed try the fee must be paid, and the player moves by that roll.' },
  { key: 'jailPayAnytime', cat: 'jail', type: 'toggle', label: 'Pay to leave early', help: 'Players may pay the fee before any try. Off: only after the last failed try.' },
  { key: 'jailCards', cat: 'jail', type: 'toggle', label: 'Get Out of Jail Free cards', help: 'Off: those two cards are taken out of the decks.' },
  { key: 'jailRent', cat: 'jail', type: 'toggle', label: 'Collect rent in Jail', help: 'Off: owners in Jail receive no rent.' },

  { key: 'win', cat: 'length', type: 'choice', label: 'How to win', help: 'Being the last player left always wins. The other goals can end the match sooner.', options: [{ v: 'last', label: 'Last one standing' }, { v: 'firstout', label: 'Richest at first bankruptcy' }, { v: 'networth', label: 'Reach a net worth' }, { v: 'sets', label: 'Complete full sets' }] },
  { key: 'winNetWorth', cat: 'length', type: 'number', min: 2000, max: 20000, step: 500, unit: 'money', label: 'Net worth to reach', help: 'The first player worth this much at the end of a turn wins.', needs: ['win', 'networth'] },
  { key: 'winSets', cat: 'length', type: 'number', min: 1, max: 5, step: 1, label: 'Sets to complete', help: 'The first player to own this many full colours at the end of a turn wins.', needs: ['win', 'sets'] },
  { key: 'maxMinutes', cat: 'length', type: 'number', min: 0, max: 240, step: 5, unit: 'minutes', zero: 'No limit', label: 'Time limit', help: 'When time is up the current turn finishes and the richest player wins.' },
  { key: 'estate', cat: 'length', type: 'choice', label: 'When a player goes bankrupt', help: 'Classic: whoever they owed takes everything. The other choice auctions it all, which stops one lucky player running away with the game.', options: [{ v: 'creditor', label: 'Creditor takes all' }, { v: 'bank', label: 'Always auction' }] },

  { key: 'events', cat: 'extras', type: 'toggle', label: 'Random events', help: 'At the start of a round something may change for everyone. Each kind can be switched off below.' },
  { key: 'eventChance', cat: 'extras', type: 'number', min: 5, max: 100, step: 5, unit: 'percent', slider: true, label: 'Chance of an event each round', help: 'How often events appear.', needs: ['events', true] },
  { key: 'eventSpaces', cat: 'extras', type: 'toggle', label: 'Event space', help: 'Landing on Free Parking starts one of the events switched on below.' },
  { key: 'evDoubleRent', cat: 'extras', type: 'toggle', label: 'Double Rent', help: 'All rent is doubled for one round.', needsAny: ['events', 'eventSpaces'] },
  { key: 'evDiscount', cat: 'extras', type: 'toggle', label: 'Property Discount', help: 'Properties cost 25% less for one round.', needsAny: ['events', 'eventSpaces'] },
  { key: 'evTaxRefund', cat: 'extras', type: 'toggle', label: 'Tax Refund', help: 'Everyone gets back half the tax they have paid since the last refund.', needsAny: ['events', 'eventSpaces'] },
  { key: 'evBonusRound', cat: 'extras', type: 'toggle', label: 'Bonus Round', help: 'Every player receives 100 from the Bank.', needsAny: ['events', 'eventSpaces'] },
  { key: 'evLuckyRoll', cat: 'extras', type: 'toggle', label: 'Lucky Roll', help: 'For one round, any double pays 100.', needsAny: ['events', 'eventSpaces'] },
  { key: 'bonusCards', cat: 'extras', type: 'toggle', label: 'Reward cards at GO', help: 'Passing GO also draws a reward worth 25 to 150.' },
  { key: 'doublesBonus', cat: 'extras', type: 'number', min: 0, max: 500, step: 25, unit: 'money', zero: 'None', label: 'Bonus for doubles', help: 'Paid by the Bank each time a player rolls doubles.' },
  { key: 'reshuffle', cat: 'extras', type: 'toggle', label: 'Reshuffle finished decks', help: 'Once every card has been seen the deck is shuffled again. Off: cards come round in the same order, as in the classic game.' },
  { key: 'customCards', cat: 'extras', type: 'toggle', label: 'Custom cards', help: 'Play with the host\u2019s own Chance and Community Chest cards.' },
];

/** The classic rules, untouched. */
export const CLASSIC: Rules = {
  board: 'world',
  startCash: 1500, fairStart: false, goSalary: 200, goDouble: false, incomeTax: 200, luxuryTax: 100, parkingReward: false, parkingBase: 0, parkingPot: true, dealCount: 0, dealBalanced: true, currency: '$',
  randomOrder: true, doublesExtra: true, doublesLimit: 3, turnSeconds: 90, timeoutSkips: false, autoRoll: false, turnNotices: true, maxTurns: 0, dropGrace: 60, dropRule: 'bot',
  buying: true, buyAfterLaps: 0, auctions: true, auctionStart: 10, auctionStep: 5, auctionSeconds: 12, trading: true, rent: true, setDoubles: true, pardonCards: false, mortgages: true, mortgageInterest: 10, mortgageTransferFee: true,
  building: true, evenBuilding: true, buildCostPct: 100, houses: 32, hotels: 12,
  jailFee: 50, jailTries: 3, jailCards: true, jailPayAnytime: true, jailRent: true,
  win: 'last', winNetWorth: 6000, winSets: 3, maxMinutes: 0, estate: 'creditor',
  events: false, eventChance: 25, evDoubleRent: true, evDiscount: true, evTaxRefund: true, evBonusRound: true, evLuckyRoll: true, eventSpaces: false, bonusCards: false, doublesBonus: 0, reshuffle: false,
  customCards: false, chanceDeck: [], fundDeck: [], names: {},
};

export type PresetId = 'fair' | 'classic' | 'short' | 'long';
export const PRESETS: Record<PresetId, { name: string; blurb: string; rules: Partial<Rules> }> = {
  fair: { name: 'Fair Start', blurb: 'Classic rules, evened-out odds and Rent Pardon cards. Recommended.', rules: { fairStart: true, reshuffle: true, pardonCards: true } },
  classic: { name: 'Classic', blurb: 'The traditional rules, unchanged.', rules: {} },
  short: { name: 'Short', blurb: 'Two properties each and a 45-minute limit.', rules: { fairStart: true, reshuffle: true, pardonCards: true, dealCount: 2, turnSeconds: 30, auctionSeconds: 8, maxMinutes: 45 } },
  long: { name: 'Long', blurb: 'More cash, more time, no clock on decisions.', rules: { fairStart: true, reshuffle: true, pardonCards: true, startCash: 2500, turnSeconds: 0, auctionSeconds: 20 } },
};

export const presetRules = (id: PresetId): Rules => ({ ...structuredClone(CLASSIC), ...PRESETS[id].rules });
export const DEFAULT_RULES: Rules = presetRules('fair');

/** The preset these rules come closest to, and the rules that differ from it. The board and its currency don't count. */
export function closestPreset(r: Rules): { id: PresetId; changed: RuleDef[] } {
  return (Object.keys(PRESETS) as PresetId[])
    .map((id) => {
      const p = presetRules(id);
      return { id, changed: RULE_DEFS.filter((d) => !d.style && p[d.key] !== r[d.key]) };
    })
    .reduce((a, b) => (b.changed.length < a.changed.length ? b : a));
}
/** Which preset these rules are, or null for a custom game. */
export function presetOf(r: Rules): PresetId | null {
  const { id, changed } = closestPreset(r);
  return changed.length === 0 ? id : null;
}

/** The most letters a renamed space can have: enough for the longest official name. */
export const NAME_LENGTH = 24;

/** Rules from the network or storage: every value checked against the table, else its default. */
export function cleanRules(v: unknown): Rules {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const out = structuredClone(DEFAULT_RULES) as unknown as Record<string, unknown>;
  for (const d of RULE_DEFS) {
    const x = o[d.key];
    if (d.type === 'toggle' && typeof x === 'boolean') out[d.key] = x;
    else if (d.type === 'number' && typeof x === 'number' && Number.isFinite(x)) out[d.key] = Math.max(d.min, Math.min(d.max, Math.round(x)));
    else if (d.type === 'choice' && d.options.some((c) => c.v === x)) out[d.key] = x;
  }
  const deck = (x: unknown) => (Array.isArray(x) && x.length > 0 ? x.slice(0, 30).map(cleanCard) : []);
  out.chanceDeck = deck(o.chanceDeck);
  out.fundDeck = deck(o.fundDeck);
  const names: Record<string, string> = {};
  if (o.names && typeof o.names === 'object') {
    for (const [k, n] of Object.entries(o.names)) {
      const i = Number(k);
      const s = String(n).replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH);
      if (OWNABLE.includes(i) && s && s !== BOARD[i]!.names[out.board as BoardId]) names[i] = s;
    }
  }
  out.names = names;
  return out as unknown as Rules;
}

/** The cards of a deck: the host's own, or the game's. */
export function deckCards(r: Rules, deck: 'chance' | 'fund'): readonly Card[] {
  const own = deck === 'chance' ? r.chanceDeck : r.fundDeck;
  return r.customCards && own.length > 0 ? own : deck === 'chance' ? CHANCE : FUND;
}
/** Whether a card is played with. Those of a rule that is off are left out of the deck. */
export const inPlay = ({ fx }: Card, r: Rules): boolean => (fx.k === 'free' ? r.jailCards : fx.k === 'pardon' ? r.pardonCards && r.rent : true);

export const spaceName = (r: Pick<Rules, 'board' | 'names'>, i: number): string => r.names[i] ?? BOARD[i]!.names[r.board];
/** What a colour is called: its country or state on a board of cities, else the colour itself. */
export const groupName = (r: Pick<Rules, 'board'>, g: Group): string => BOARDS[r.board].regions?.[g] ?? GROUP_NAMES[g];

/** What a card says on this board: its words, with the places and amounts of its own effect. */
export function cardText({ text, fx }: Card, r: Pick<Rules, 'board' | 'names' | 'currency'>): string {
  const cash = (n: number) => `${r.currency}${Math.abs(n)}`;
  const said: Record<string, string> = { station: BOARDS[r.board].station.toLowerCase() };
  if (fx.k === 'goto') said.to = spaceName(r, fx.to);
  if (fx.k === 'back') said.n = String(fx.n);
  if (fx.k === 'cash' || fx.k === 'each') said.n = cash(fx.n);
  if (fx.k === 'repairs') Object.assign(said, { house: cash(fx.house), hotel: cash(fx.hotel) });
  return text.replace(/\{(\w+)\}/g, (all, word: string) => (Object.hasOwn(said, word) ? said[word]! : all));
}

/**
 * Fair Start: extra starting cash by turn position, for 2 to 8 players. Tuned with
 * `pnpm balance`; the measurements are in docs/adr/0003-fairness.md.
 */
export const SEAT_BONUS: Record<number, readonly number[]> = {
  2: [0, 0],
  3: [0, 40, 60],
  4: [0, 45, 90, 135],
  5: [0, 60, 110, 160, 210],
  6: [0, 55, 105, 150, 200, 250],
  7: [0, 50, 100, 150, 200, 260, 310],
  8: [0, 50, 90, 155, 200, 250, 290, 355],
};
