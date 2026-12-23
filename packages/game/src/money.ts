/** Every movement of cash, debts, and leaving the match. Nothing else changes a balance. */
import { BOARD, GROUPS, siblings } from './board.ts';
import type { Deck, KeptCard } from './cards.ts';
import type { Ctx } from './ctx.ts';
import { startAuction } from './property.ts';
import { housesLeft, interestOn, owned, ownsGroup, sellValue, standings, worth } from './query.ts';
import { deckCards } from './rules.ts';
import { active, type Debt, type OverReason, type PayReason } from './state.ts';
import { nextTurn } from './turn.ts';

/** Fines that go to the Free Parking jackpot when the host has it on. */
const FEEDS_POT: readonly PayReason[] = ['tax', 'card', 'jail'];

/** Moves cash. The payer must have it: use `charge` when they might not. Null is the Bank. */
export function pay(c: Ctx, from: number | null, to: number | null, amount: number, why: PayReason, space?: number): void {
  if (amount <= 0) return;
  const { s } = c;
  if (from !== null) {
    const a = s.players[from]!;
    a.cash -= amount;
    if (why === 'rent') a.stats.rentOut += amount;
    if (why === 'buy' || why === 'auction' || why === 'build') a.stats.spent += amount;
    if (why === 'tax') a.taxed += amount;
  }
  if (to !== null) {
    const b = s.players[to]!;
    b.cash += amount;
    if (why === 'rent') {
      b.stats.rentIn += amount;
      b.stats.bestRent = Math.max(b.stats.bestRent, amount);
      if (space !== undefined && s.own[space]) s.own[space]!.earned += amount;
    }
  }
  if (from === null) s.bankOut += amount;
  if (to === null) {
    s.bankOut -= amount;
    if (s.rules.parkingReward && s.rules.parkingPot && FEEDS_POT.includes(why)) {
      s.pot += amount;
      s.bankOut += amount;
    }
  }
  c.ev.push({ t: 'pay', from, to, amount, why, ...(space !== undefined && { space }) });
}

/** Asks a player to pay. If they can't, it becomes a debt they must raise money for. */
export function charge(c: Ctx, d: Debt): void {
  if (d.amount <= 0) return void after(c, d);
  const p = c.s.players[d.from]!;
  if (p.cash >= d.amount && !c.s.debts.some((x) => x.from === d.from)) {
    pay(c, d.from, d.to, d.amount, d.why, d.space);
    after(c, d);
    return;
  }
  c.s.debts.push(d);
  c.ev.push({ t: 'debt', p: d.from, to: d.to, amount: d.amount, why: d.why });
}

function after(c: Ctx, d: Debt): void {
  if (d.why === 'jail') {
    const p = c.s.players[d.from]!;
    p.jailed = false;
    p.tries = 0;
    c.ev.push({ t: 'free', p: d.from, how: 'fee' });
  }
  if (d.thenMove !== undefined) {
    c.s.turn.forced = d.thenMove;
    c.s.turn.canRoll = true;
  }
}

/** Pays what can be paid, then moves on whatever was waiting. Runs after every action. */
export function settle(c: Ctx): void {
  const { s } = c;
  for (;;) {
    if (s.over) return;
    const d = s.debts[0];
    if (d) {
      if (s.players[d.from]!.out) {
        s.debts.shift();
        continue;
      }
      if (s.players[d.from]!.cash < d.amount) return;
      s.debts.shift();
      pay(c, d.from, d.to !== null && s.players[d.to]!.out ? null : d.to, d.amount, d.why, d.space);
      after(c, d);
      continue;
    }
    if (s.auction || s.rent || s.buy !== null) return;
    if (s.queue.length > 0) {
      startAuction(c, s.queue.shift()!, null);
      continue;
    }
    if (s.begun && s.players[s.turn.p]!.out) {
      nextTurn(c);
      continue;
    }
    return;
  }
}

/** Sells every building of the space's colour at once, for half price. */
export function sellGroup(c: Ctx, p: number, space: number): void {
  for (const i of siblings(space)) {
    const o = c.s.own[i];
    if (!o || o.owner !== p || o.houses === 0) continue;
    const n = o.houses;
    o.houses = 0;
    c.ev.push({ t: 'sell', p, space: i, houses: 0 });
    pay(c, null, p, n * sellValue(c.s, i), 'sell', i);
  }
}

export function mortgage(c: Ctx, p: number, i: number): void {
  c.s.own[i]!.mortgaged = true;
  c.ev.push({ t: 'mortgage', p, space: i, on: true });
  pay(c, null, p, BOARD[i]!.mortgage, 'mortgage', i);
}

/** Raises cash for someone who ran out of time: lone properties first, then buildings, then the rest. */
export function autoRaise(c: Ctx, p: number, target: number): void {
  const { s } = c;
  const enough = () => s.players[p]!.cash >= target;
  const mortgageable = (sets: boolean) =>
    owned(s, p)
      .filter((i) => !s.own[i]!.mortgaged && siblings(i).every((j) => !s.own[j]?.houses) && (sets || !BOARD[i]!.group || !ownsGroup(s, p, BOARD[i]!.group!)))
      .sort((a, b) => BOARD[a]!.price - BOARD[b]!.price);
  const sweep = (sets: boolean) => {
    if (!s.rules.mortgages) return;
    for (const i of mortgageable(sets)) {
      if (enough()) return;
      mortgage(c, p, i);
    }
  };
  sweep(false);
  for (const g of GROUPS) {
    // One level at a time across the colour, so it stays even.
    for (;;) {
      if (enough()) return;
      const built = owned(s, p).filter((i) => BOARD[i]!.group === g && s.own[i]!.houses > 0);
      if (built.length === 0) break;
      const top = built.reduce((a, b) => (s.own[b]!.houses > s.own[a]!.houses ? b : a));
      if (s.own[top]!.houses === 5 && housesLeft(s).houses < 4) {
        sellGroup(c, p, top);
        break;
      }
      s.own[top]!.houses--;
      c.ev.push({ t: 'sell', p, space: top, houses: s.own[top]!.houses });
      pay(c, null, p, sellValue(s, top), 'sell', top);
    }
  }
  sweep(true);
}

/** Takes a player out of the match and settles their estate. `to` is who gets it; null is the Bank. */
export function leaveMatch(c: Ctx, p: number, to: number | null, why: 'bankrupt' | 'forfeit'): void {
  const { s } = c;
  const me = s.players[p]!;
  if (s.rules.estate === 'bank' || (to !== null && s.players[to]!.out)) to = null;
  const mine = owned(s, p);
  for (const i of mine) if (s.own[i]!.houses > 0) sellGroup(c, p, i);
  c.ev.push({ t: 'out', p, by: to, why });
  me.out = { by: to, why, place: active(s).length };
  me.jailed = false;
  pay(c, p, to, me.cash, 'estate');
  if (to !== null) {
    let fee = 0;
    const before = GROUPS.filter((g) => ownsGroup(s, to, g));
    for (const i of mine) {
      s.own[i]!.owner = to;
      if (s.own[i]!.mortgaged && s.rules.mortgageTransferFee) fee += interestOn(s, i);
    }
    s.players[to]!.freeCards.push(...me.freeCards);
    s.players[to]!.pardons.push(...me.pardons);
    for (const g of GROUPS) if (!before.includes(g) && ownsGroup(s, to, g)) c.ev.push({ t: 'set', p: to, group: g });
    s.debts = s.debts.filter((d) => d.from !== p);
    if (fee > 0) charge(c, { from: to, to: null, amount: fee, why: 'interest' });
  } else {
    for (const i of mine) s.own[i] = null;
    if (s.rules.auctions) s.queue.push(...mine);
    for (const deck of me.freeCards) giveBack(c, deck, 'free');
    for (const deck of me.pardons) giveBack(c, deck, 'pardon');
    s.debts = s.debts.filter((d) => d.from !== p);
  }
  me.freeCards = [];
  me.pardons = [];
  // Rent nobody has decided on yet goes with either side of it.
  if (s.rent && (s.rent.from === p || s.rent.to === p)) s.rent = null;
  s.trades = s.trades.filter((t) => t.from !== p && t.to !== p);
  if (s.turn.p === p) {
    s.buy = null;
    s.turn.canRoll = false;
  }
  if (s.auction) {
    if (s.auction.bidder === p) {
      s.auction.bid = 0;
      s.auction.bidder = null;
      s.auction.passed = [];
      s.auction.deadline = s.now + s.rules.auctionSeconds * 1000;
    } else if (!s.auction.passed.includes(p)) s.auction.passed.push(p);
  }
  if (active(s).length === 1) finish(c, 'last');
  else if (s.rules.win === 'firstout') finish(c, 'firstout');
}

/** Puts a card that was kept back under its deck. The ones that aren't in the deck are in someone's hand. */
export function giveBack(c: Ctx, deck: Deck, kind: KeptCard): void {
  const { fresh, used } = c.s.decks[deck];
  const n = deckOf(c, deck).findIndex((k, i) => k.fx.k === kind && !fresh.includes(i) && !used.includes(i));
  if (n >= 0) used.push(n);
}

export const deckOf = (c: Ctx, deck: Deck) => deckCards(c.s.rules, deck);

export function finish(c: Ctx, why: OverReason): void {
  const { s } = c;
  s.over = { winner: standings(s)[0]!, why };
  s.auction = null;
  s.rent = null;
  s.buy = null;
  s.queue = [];
  s.debts = [];
  s.trades = [];
  s.track.push(worths(c));
  c.ev.push({ t: 'over', winner: s.over.winner, why });
}

export const worths = (c: Ctx): number[] => c.s.players.map((p) => (p.out ? 0 : worth(c.s, p.id).total));
