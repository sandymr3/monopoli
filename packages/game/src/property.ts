/** Buying, auctions and building. */
import { BOARD } from './board.ts';
import { check, type Ctx } from './ctx.ts';
import { pay } from './money.ts';
import { buildCost, mayAcquire, minBid, ownsGroup, priceOf, raisable, whyNotBid, whyNotBuild } from './query.ts';

/** Extra time on the clock when an auction opens, so everyone can take it in. */
const OPENING_MS = 3000;

export function give(c: Ctx, p: number, i: number): void {
  c.s.own[i] = { owner: p, houses: 0, mortgaged: false, earned: 0 };
  const g = BOARD[i]!.group;
  if (g && ownsGroup(c.s, p, g)) c.ev.push({ t: 'set', p, group: g });
}

export function buy(c: Ctx, p: number): void {
  const { s } = c;
  const i = s.buy!;
  const price = priceOf(s, i);
  check(s.players[p]!.cash < price ? 'You don\u2019t have enough cash.' : null);
  s.buy = null;
  s.players[p]!.stats.bought++;
  c.ev.push({ t: 'buy', p, space: i, price });
  pay(c, p, null, price, 'buy', i);
  give(c, p, i);
}

export function decline(c: Ctx): void {
  const i = c.s.buy!;
  c.s.buy = null;
  if (c.s.rules.auctions) startAuction(c, i, c.s.turn.p);
}

export function startAuction(c: Ctx, space: number, by: number | null): void {
  const { s } = c;
  if (!s.players.some((p) => mayAcquire(s, p.id))) return;
  s.auction = { space, bid: 0, bidder: null, passed: [], deadline: s.now + s.rules.auctionSeconds * 1000 + OPENING_MS };
  c.ev.push({ t: 'auction', space, by });
}

export function bid(c: Ctx, p: number, amount: number): void {
  const { s } = c;
  check(whyNotBid(s, p, amount));
  const a = s.auction!;
  a.bid = amount;
  a.bidder = p;
  a.deadline = s.now + s.rules.auctionSeconds * 1000;
  c.ev.push({ t: 'bid', p, amount, space: a.space });
  closeIfDone(c);
}

export function pass(c: Ctx, p: number): void {
  const a = c.s.auction!;
  check(a.bidder === p ? 'You are the highest bidder.' : a.passed.includes(p) || c.s.players[p]!.out ? 'You have already passed.' : null);
  a.passed.push(p);
  c.ev.push({ t: 'pass', p, space: a.space });
  closeIfDone(c);
}

/** Ends the auction once nobody else could still bid, even by raising money. */
export function closeIfDone(c: Ctx): void {
  const { s } = c;
  const a = s.auction;
  if (!a) return;
  const min = minBid(s);
  const open = s.players.some((p) => p.id !== a.bidder && mayAcquire(s, p.id) && !a.passed.includes(p.id) && p.cash + raisable(s, p.id) >= min);
  if (!open) closeAuction(c);
}

export function closeAuction(c: Ctx): void {
  const { s } = c;
  const a = s.auction!;
  s.auction = null;
  c.ev.push({ t: 'sold', space: a.space, p: a.bidder, price: a.bid });
  if (a.bidder === null) return;
  s.players[a.bidder]!.stats.auctionsWon++;
  pay(c, a.bidder, null, a.bid, 'auction', a.space);
  give(c, a.bidder, a.space);
}

export function build(c: Ctx, p: number, i: number): void {
  const { s } = c;
  check(whyNotBuild(s, p, i));
  const o = s.own[i]!;
  o.houses++;
  s.players[p]!.stats.built++;
  c.ev.push({ t: 'build', p, space: i, houses: o.houses });
  pay(c, p, null, buildCost(s, i), 'build', i);
}

