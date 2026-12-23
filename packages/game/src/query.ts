/** Questions about a match, with no side effects: used by the engine, the bots and the screens. */
import { BOARD, GROUPS, groupSpaces, isOwnable, siblings, STATIONS, UTILITIES, type Group } from './board.ts';
import { active, prompt, type GameState, type Side, type Trade } from './state.ts';

export const DISCOUNT = 0.75;

export const ownerOf = (s: GameState, i: number): number | null => s.own[i]?.owner ?? null;
export const owned = (s: GameState, p: number): number[] => s.own.flatMap((o, i) => (o?.owner === p ? [i] : []));
export const eventOn = (s: GameState, kind: 'doubleRent' | 'discount' | 'luckyRoll'): boolean => s.event?.kind === kind;

/** What the space costs now (a Property Discount lowers it). */
export const priceOf = (s: GameState, i: number): number => (eventOn(s, 'discount') ? Math.ceil(BOARD[i]!.price * DISCOUNT) : BOARD[i]!.price);
export const buildCost = (s: GameState, i: number): number => Math.max(1, Math.round((BOARD[i]!.build * s.rules.buildCostPct) / 100));
export const sellValue = (s: GameState, i: number): number => Math.floor(buildCost(s, i) / 2);
export const interestOn = (s: GameState, i: number): number => Math.ceil((BOARD[i]!.mortgage * s.rules.mortgageInterest) / 100);
export const unmortgageCost = (s: GameState, i: number): number => BOARD[i]!.mortgage + interestOn(s, i);

export const ownsGroup = (s: GameState, p: number, g: Group): boolean => groupSpaces(g).every((i) => ownerOf(s, i) === p);
export const fullSets = (s: GameState, p: number): Group[] => GROUPS.filter((g) => ownsGroup(s, p, g));
export const groupBuilt = (s: GameState, i: number): boolean => siblings(i).some((j) => (s.own[j]?.houses ?? 0) > 0);

export interface RentOptions {
  dice: number;
  /** From the "next station" and "next utility" cards. */
  card?: 'station' | 'utility';
}

/** What landing here costs a visitor now. 0 when nobody can collect. */
export function rentFor(s: GameState, i: number, o: RentOptions): number {
  const own = s.own[i];
  const sp = BOARD[i]!;
  if (!own || own.mortgaged || !s.rules.rent) return 0;
  const who = s.players[own.owner]!;
  if (who.jailed && !s.rules.jailRent) return 0;
  let r = 0;
  if (sp.kind === 'station') {
    const n = STATIONS.filter((j) => ownerOf(s, j) === own.owner).length;
    r = 25 * 2 ** (n - 1) * (o.card === 'station' ? 2 : 1);
  } else if (sp.kind === 'utility') {
    const n = UTILITIES.filter((j) => ownerOf(s, j) === own.owner).length;
    r = o.dice * (o.card === 'utility' || n === 2 ? 10 : 4);
  } else {
    r = sp.rents[own.houses]!;
    if (own.houses === 0 && s.rules.setDoubles && ownsGroup(s, own.owner, sp.group!)) r *= 2;
  }
  return eventOn(s, 'doubleRent') ? r * 2 : r;
}

/** The highest rent they could land on now. */
export const worstRent = (s: GameState, p: number): number =>
  Math.max(0, ...s.own.map((o, i) => (o && o.owner !== p ? rentFor(s, i, { dice: 7 }) : 0)));

/** The rent for showing on a card: utilities depend on the dice, so theirs is a multiplier. */
export function rentLabel(s: GameState, i: number, money: (n: number) => string): string {
  if (BOARD[i]!.kind !== 'utility') return money(rentFor(s, i, { dice: 0 }));
  return `${rentFor(s, i, { dice: 1 })}\u00d7 dice`;
}

export function housesLeft(s: GameState): { houses: number; hotels: number } {
  let houses = s.rules.houses;
  let hotels = s.rules.hotels;
  for (const o of s.own) {
    if (!o) continue;
    if (o.houses === 5) hotels--;
    else houses -= o.houses;
  }
  return { houses, hotels };
}

/** What a property and its buildings are worth to its owner, for net worth. */
export function assetValue(s: GameState, i: number): number {
  const o = s.own[i];
  if (!o) return 0;
  return BOARD[i]!.price - (o.mortgaged ? BOARD[i]!.mortgage : 0) + o.houses * (BOARD[i]!.build ? buildCost(s, i) : 0);
}

export interface Worth {
  cash: number;
  property: number;
  buildings: number;
  /** Mortgages and unpaid debts. */
  owed: number;
  total: number;
}

export function worth(s: GameState, p: number): Worth {
  let property = 0;
  let buildings = 0;
  let owed = 0;
  for (const i of owned(s, p)) {
    const o = s.own[i]!;
    property += BOARD[i]!.price;
    if (o.houses) buildings += o.houses * buildCost(s, i);
    if (o.mortgaged) owed += BOARD[i]!.mortgage;
  }
  for (const d of s.debts) if (d.from === p) owed += d.amount;
  const cash = s.players[p]!.cash;
  return { cash, property, buildings, owed, total: cash + property + buildings - owed };
}

/** Cash a player could raise by selling every building and mortgaging everything. */
export function raisable(s: GameState, p: number): number {
  let n = 0;
  for (const i of owned(s, p)) {
    const o = s.own[i]!;
    if (o.houses) n += o.houses * sellValue(s, i);
    if (!o.mortgaged && s.rules.mortgages) n += BOARD[i]!.mortgage;
  }
  return n;
}

// --- Whether something is allowed. Null means yes; otherwise the reason, in words for a player. ---

const myManagement = (s: GameState, p: number): string | null => {
  const q = prompt(s);
  if (s.players[p]!.out) return 'You are out of the match.';
  return (q.k === 'roll' || q.k === 'end') && q.p === p ? null : 'You can do this on your own turn.';
};
const mine = (s: GameState, p: number, i: number) => (isOwnable(i) && ownerOf(s, i) === p ? null : 'You don\u2019t own this property.');

export function whyNotBuild(s: GameState, p: number, i: number, ignoreTurn = false): string | null {
  const sp = BOARD[i];
  if (!sp || sp.kind !== 'street') return 'Only streets can be built on.';
  if (!s.rules.building) return 'Building is turned off in this room.';
  const m = mine(s, p, i);
  if (m) return m;
  if (!ownsGroup(s, p, sp.group!)) return 'You need every street of this colour first.';
  const g = groupSpaces(sp.group!);
  if (g.some((j) => s.own[j]!.mortgaged)) return 'Pay off the mortgages in this colour first.';
  const h = s.own[i]!.houses;
  if (h === 5) return 'It already has a hotel.';
  if (s.rules.evenBuilding && g.some((j) => s.own[j]!.houses < h)) return 'Build evenly: the other streets of this colour come first.';
  const left = housesLeft(s);
  if (h < 4 && left.houses < 1) return 'The Bank has no houses left.';
  if (h === 4 && left.hotels < 1) return 'The Bank has no hotels left.';
  if (s.players[p]!.cash < buildCost(s, i)) return 'You don\u2019t have enough cash.';
  return ignoreTurn ? null : myManagement(s, p);
}

const canRaise = (s: GameState, p: number): string | null => {
  const q = prompt(s);
  if (s.players[p]!.out) return 'You are out of the match.';
  return q.k === 'begin' || q.k === 'over' ? 'The match isn\u2019t running.' : null;
};

export function whyNotSell(s: GameState, p: number, i: number): string | null {
  const m = mine(s, p, i);
  if (m) return m;
  const h = s.own[i]!.houses;
  if (h === 0) return 'There is nothing to sell here.';
  if (s.rules.evenBuilding && groupSpaces(BOARD[i]!.group!).some((j) => s.own[j]!.houses > h)) return 'Sell evenly: the taller streets of this colour come first.';
  if (h === 5 && housesLeft(s).houses < 4) return 'The Bank is short of houses to swap the hotel for. You can still sell every building of this colour at once.';
  return canRaise(s, p);
}

export function whyNotMortgage(s: GameState, p: number, i: number): string | null {
  if (!s.rules.mortgages) return 'Mortgages are turned off in this room.';
  const m = mine(s, p, i);
  if (m) return m;
  if (s.own[i]!.mortgaged) return 'It is already mortgaged.';
  if (BOARD[i]!.group && groupBuilt(s, i)) return 'Sell the buildings of this colour first.';
  return canRaise(s, p);
}

export function whyNotUnmortgage(s: GameState, p: number, i: number): string | null {
  const m = mine(s, p, i);
  if (m) return m;
  if (!s.own[i]!.mortgaged) return 'It isn\u2019t mortgaged.';
  if (s.players[p]!.cash < unmortgageCost(s, i)) return 'You don\u2019t have enough cash.';
  return myManagement(s, p);
}

/** Whether they have been round the board often enough to buy or bid. */
export const mayAcquire = (s: GameState, p: number): boolean => !s.players[p]!.out && s.players[p]!.laps >= s.rules.buyAfterLaps;

export const minBid = (s: GameState): number => {
  const a = s.auction!;
  return a.bidder === null ? Math.max(1, s.rules.auctionStart) : a.bid + s.rules.auctionStep;
};

export function whyNotBid(s: GameState, p: number, amount: number): string | null {
  const a = s.auction;
  if (!a || prompt(s).k !== 'auction') return 'There is no auction.';
  if (!mayAcquire(s, p)) return 'You can\u2019t bid yet.';
  if (a.passed.includes(p)) return 'You have already passed.';
  if (a.bidder === p) return 'You are already the highest bidder.';
  if (!Number.isInteger(amount) || amount < minBid(s)) return 'That bid is too low.';
  if (amount > s.players[p]!.cash) return 'You don\u2019t have enough cash.';
  return null;
}

/** Interest due from whoever receives these properties in a trade. */
export const transferFee = (s: GameState, spaces: readonly number[]): number =>
  s.rules.mortgageTransferFee ? spaces.reduce((n, i) => n + (s.own[i]?.mortgaged ? interestOn(s, i) : 0), 0) : 0;

const emptySide = (x: Side): boolean => x.cash === 0 && x.spaces.length === 0 && x.cards === 0 && x.pardons === 0;

function whyNotSide(s: GameState, p: number, x: Side): string | null {
  const who = s.players[p]!;
  if (![x.cash, x.cards, x.pardons].every((n) => Number.isInteger(n) && n >= 0)) return 'That offer isn\u2019t valid.';
  if (new Set(x.spaces).size !== x.spaces.length) return 'That offer isn\u2019t valid.';
  for (const i of x.spaces) {
    if (!isOwnable(i) || ownerOf(s, i) !== p) return `${who.name} doesn\u2019t own everything in the offer.`;
    if (BOARD[i]!.group && groupBuilt(s, i)) return 'Buildings of a colour must be sold before its streets are traded.';
  }
  if (x.cards > who.freeCards.length) return `${who.name} doesn\u2019t have that many jail cards.`;
  if (x.pardons > who.pardons.length) return `${who.name} doesn\u2019t have that many Rent Pardon cards.`;
  return null;
}

/** Whether a trade could go through right now. `strict` also checks that both can pay. */
export function whyNotTrade(s: GameState, t: Pick<Trade, 'from' | 'to' | 'give' | 'want'>, strict = true): string | null {
  if (!s.rules.trading) return 'Trading is turned off in this room.';
  const a = s.players[t.from];
  const b = s.players[t.to];
  if (!a || !b || a === b || a.out || b.out) return 'You can\u2019t trade with this player.';
  if (emptySide(t.give) && emptySide(t.want)) return 'Put something in the offer first.';
  if (emptySide(t.give) || emptySide(t.want)) return 'Both sides need to offer something.';
  const side = whyNotSide(s, t.from, t.give) ?? whyNotSide(s, t.to, t.want);
  if (side) return side;
  if (!strict) return null;
  // As with a debt: no moving things out of the way of a rent that is due.
  if (s.rent && (s.rent.from === t.from || s.rent.from === t.to)) return `${s.players[s.rent.from]!.name} has to settle the rent first.`;
  if (a.cash < t.give.cash) return `${a.name} doesn\u2019t have enough cash.`;
  if (b.cash < t.want.cash) return `${b.name} doesn\u2019t have enough cash.`;
  const aAfter = a.cash - t.give.cash + t.want.cash - transferFee(s, t.want.spaces);
  const bAfter = b.cash - t.want.cash + t.give.cash - transferFee(s, t.give.spaces);
  if (aAfter < 0 || bAfter < 0) return 'The interest on the mortgaged properties can\u2019t be paid.';
  // Someone in debt may trade only to raise cash, not to hide what they own from who they owe.
  const d = s.debts[0];
  if (d && ((d.from === t.from && aAfter <= a.cash) || (d.from === t.to && bAfter <= b.cash))) return 'A player in debt can only trade for cash.';
  return null;
}

/** Leader first: by net worth, then cash. */
export const standings = (s: GameState): number[] =>
  [...s.players]
    .sort((a, b) => {
      if (a.out || b.out) return (a.out?.place ?? 0) - (b.out?.place ?? 0);
      return worth(s, b.id).total - worth(s, a.id).total || b.cash - a.cash || s.order.indexOf(b.id) - s.order.indexOf(a.id);
    })
    .map((p) => p.id);

export type Danger = 'ok' | 'low' | 'critical';
/** For the dashboard's warnings: can they still take an ordinary hit, or a bad one? */
export function danger(s: GameState, p: number): Danger {
  const me = s.players[p]!;
  if (me.out || !s.begun) return 'ok';
  const worst = worstRent(s, p);
  const reach = me.cash + raisable(s, p);
  if (s.debts.some((d) => d.from === p) || (me.cash < worst && reach < worst * 1.25)) return 'critical';
  return me.cash < 100 || me.cash < worst / 2 ? 'low' : 'ok';
}

export const activeCount = (s: GameState): number => active(s).length;
