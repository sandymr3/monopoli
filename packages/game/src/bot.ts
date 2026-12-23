/**
 * Computer players: they fill seats, cover for people who dropped out, and play the thousands of
 * games the fairness numbers come from. They only see the match and only return ordinary actions.
 */
import { BOARD, GROUPS, groupSpaces, OWNABLE, siblings, STATIONS, UTILITIES } from './board.ts';
import { active, prompt, type Action, type GameState, type Side, type Trade } from './state.ts';
import {
  buildCost, minBid, owned, ownerOf, ownsGroup, priceOf, rentFor, transferFee, unmortgageCost, whyNotBid, whyNotBuild, whyNotMortgage, whyNotSell, whyNotTrade, whyNotUnmortgage, worstRent,
} from './query.ts';

/** What a bot remembers between decisions. Losing it is harmless. */
export interface BotMind {
  /** The last turn number in which this seat made an offer. */
  offered: Map<number, number>;
  /** The round in which a person was last asked for a space (seat.space): bots don't nag. */
  asked: Map<string, number>;
}
export const newMind = (): BotMind => ({ offered: new Map(), asked: new Map() });

type Owners = (i: number) => number | null;

/** What a set of holdings is worth to `p`: full colours count for much more than their price. */
function holdings(s: GameState, p: number, at: Owners): number {
  let v = 0;
  for (const g of GROUPS) {
    const all = groupSpaces(g);
    const mine = all.filter((i) => at(i) === p);
    const k = mine.length === all.length ? 2.7 : mine.length === all.length - 1 && all.length > 2 ? 1.25 : 1;
    for (const i of mine) v += BOARD[i]!.price * k - (s.own[i]?.mortgaged ? BOARD[i]!.mortgage : 0);
  }
  const stations = STATIONS.filter((i) => at(i) === p);
  for (const i of stations) v += 200 * [0, 0.9, 1.1, 1.35, 1.6][stations.length]! - (s.own[i]?.mortgaged ? 100 : 0);
  const utilities = UTILITIES.filter((i) => at(i) === p);
  for (const i of utilities) v += 150 * (utilities.length === 2 ? 1.2 : 0.8) - (s.own[i]?.mortgaged ? 75 : 0);
  return v;
}

const after = (s: GameState, t: Pick<Trade, 'from' | 'to' | 'give' | 'want'>): Owners => (i) =>
  t.give.spaces.includes(i) ? t.to : t.want.spaces.includes(i) ? t.from : ownerOf(s, i);

/** How much better off `who` would be after a trade, in money. */
export function tradeGain(s: GameState, t: Pick<Trade, 'from' | 'to' | 'give' | 'want'>, who: number): number {
  const [out, inn] = who === t.from ? [t.give, t.want] : [t.want, t.give];
  const pardons = inn.pardons - out.pardons;
  return holdings(s, who, after(s, t)) - holdings(s, who, (i) => ownerOf(s, i)) + inn.cash - out.cash + (inn.cards - out.cards) * 40 + (pardons && pardons * pardonValue(s, who)) - transferFee(s, inn.spaces);
}

/** A bot agrees when it gains, and doesn't hand the other side a far bigger prize. */
const agrees = (s: GameState, t: Pick<Trade, 'from' | 'to' | 'give' | 'want'>, who: number): boolean => {
  const mine = tradeGain(s, t, who);
  const theirs = tradeGain(s, t, who === t.from ? t.to : t.from);
  return mine >= 15 && mine >= theirs * 0.45;
};

/** Cash to keep back: enough for a likely bad landing, more once others have built. */
const reserve = (s: GameState, p: number): number => Math.min(500, Math.max(60, worstRent(s, p) * 0.6));

/** A Rent Pardon is worth part of the worst rent, since they may never land there. */
const pardonValue = (s: GameState, p: number): number => Math.min(300, Math.max(40, worstRent(s, p) * 0.35));

/** The most this bot would pay for a space. */
function valueTo(s: GameState, p: number, i: number): number {
  const at: Owners = (j) => ownerOf(s, j);
  const gain = holdings(s, p, (j) => (j === i ? p : at(j))) - holdings(s, p, at);
  // Worth something extra to keep it from whoever it would complete a colour for.
  const others = siblings(i).filter((j) => j !== i).map(at);
  const blocks = BOARD[i]!.group !== null && others[0] !== null && others[0] !== p && others.every((o) => o === others[0]);
  return Math.max(gain, blocks ? BOARD[i]!.price * 1.5 : 0) * (0.95 + ((p * 7 + i) % 5) * 0.04);
}

const top = <T>(list: readonly T[], score: (x: T) => number): T | undefined => list.reduce<T | undefined>((a, b) => (a === undefined || score(b) > score(a) ? b : a), undefined);

/** The next thing to give up to raise cash, the least painful first: bots do it, and people are advised to. */
export function raiseNext(s: GameState, p: number): Action {
  const mine = owned(s, p);
  const inSet = (i: number) => BOARD[i]!.group !== null && ownsGroup(s, p, BOARD[i]!.group!);
  const canMortgage = mine.filter((i) => !whyNotMortgage(s, p, i));
  const single = top(canMortgage.filter((i) => !inSet(i)), (i) => -BOARD[i]!.price);
  if (single !== undefined) return { t: 'mortgage', space: single };
  const built = mine.filter((i) => s.own[i]!.houses > 0);
  const sell = top(built.filter((i) => !whyNotSell(s, p, i)), (i) => s.own[i]!.houses * 1000 - BOARD[i]!.price);
  if (sell !== undefined) return { t: 'sell', space: sell };
  if (built[0] !== undefined) return { t: 'sellGroup', space: built[0] };
  const last = top(canMortgage, (i) => -BOARD[i]!.price);
  return last !== undefined ? { t: 'mortgage', space: last } : { t: 'bankrupt' };
}

/** The street that earns most per unit of cost with one more house. */
function bestBuild(s: GameState, p: number, keep: number): number | undefined {
  const can = owned(s, p).filter((i) => !whyNotBuild(s, p, i) && s.players[p]!.cash - buildCost(s, i) >= keep);
  return top(can, (i) => {
    const h = s.own[i]!.houses;
    // The third house is where rents jump, so aim every colour there first.
    return (BOARD[i]!.rents[Math.min(5, h + 1)]! - BOARD[i]!.rents[h]!) / buildCost(s, i) + (h < 3 ? 2 : 0);
  });
}

/** Looks for a swap that completes a colour and that the other side should accept. */
const ASK_AGAIN = 5;
function proposal(s: GameState, p: number, mind: BotMind): Action | null {
  if (!s.rules.trading) return null;
  const spare = s.players[p]!.cash - reserve(s, p) * 0.5;
  let best: { t: { from: number; to: number; give: Side; want: Side }; gain: number } | null = null;
  const mine = owned(s, p);
  for (const g of GROUPS) {
    const missing = groupSpaces(g).filter((i) => ownerOf(s, i) !== p);
    const x = missing[0];
    if (missing.length !== 1 || x === undefined) continue;
    const to = ownerOf(s, x);
    if (to === null) continue;
    // A person gets one offer at a time, and a rest before the same request comes back.
    if (!s.players[to]!.bot && (s.trades.some((t) => t.to === to) || s.round - (mind.asked.get(`${p}.${x}`) ?? -ASK_AGAIN) < ASK_AGAIN)) continue;
    for (const y of [null, ...mine.filter((i) => BOARD[i]!.group !== g)]) {
      const t = { from: p, to, give: { cash: 0, spaces: y === null ? [] : [y], cards: 0, pardons: 0 }, want: { cash: 0, spaces: [x], cards: 0, pardons: 0 } };
      // Add just enough cash (or ask for some) to make it fair to them.
      const theirs = tradeGain(s, t, to);
      const ours = tradeGain(s, t, p);
      const need = Math.max(20 - theirs, (0.45 * ours - theirs) / 1.45);
      const cash = Math.ceil((need * 1.05 + 5) / 5) * 5;
      if (cash > 0) t.give.cash = cash;
      else if (s.players[to]!.cash > -cash) t.want.cash = -cash;
      if (t.give.cash > spare || (t.give.cash === 0 && t.give.spaces.length === 0)) continue;
      if (!agrees(s, t, p) || whyNotTrade(s, t)) continue;
      const gain = tradeGain(s, t, p);
      if (!best || gain > best.gain) best = { t, gain };
    }
  }
  if (best) mind.asked.set(`${p}.${best.t.want.spaces[0]}`, s.round);
  return best ? { t: 'offer', to: best.t.to, give: best.t.give, want: best.t.want } : null;
}

/** What seat `p` does now, or null when there is nothing for them to do. */
export function decide(s: GameState, p: number, mind: BotMind): Action | null {
  const me = s.players[p]!;
  const q = prompt(s);
  if (me.out || q.k === 'over' || q.k === 'begin') return null;
  if (q.k === 'auction') {
    const a = s.auction!;
    if (a.bidder === p || a.passed.includes(p)) return null;
    const min = minBid(s);
    const limit = Math.min(valueTo(s, p, a.space), me.cash - reserve(s, p) * 0.4);
    // Open with a confident bid and rise in steps that shrink near the limit.
    const jump = Math.floor((limit - min) / 4 / s.rules.auctionStep) * s.rules.auctionStep;
    const amount = min + Math.max(0, jump);
    return limit >= min && !whyNotBid(s, p, amount) ? { t: 'bid', amount } : { t: 'pass' };
  }
  // Whoever has a rent to settle can't trade until they have, so an offer to or from them can wait.
  const offer = s.trades.find((t) => t.to === p && s.rent?.from !== p && s.rent?.from !== t.from);
  if (offer) return agrees(s, offer, p) && !whyNotTrade(s, offer) ? { t: 'accept', id: offer.id } : { t: 'reject', id: offer.id };
  if (q.p !== p) return null;
  const keep = reserve(s, p);
  switch (q.k) {
    case 'debt':
      return raiseNext(s, p);
    case 'rent': {
      // Saved for a heavy rent, unless this one would leave them with next to nothing.
      const { amount } = s.rent!;
      return me.cash - amount < 50 || amount >= Math.max(60, worstRent(s, p) / 2) ? { t: 'pardon' } : { t: 'payRent' };
    }
    case 'buy': {
      const price = priceOf(s, s.buy!);
      const prized = valueTo(s, p, s.buy!) > price * 1.6;
      return me.cash >= price && (me.cash - price >= keep * 0.5 || prized) ? { t: 'buy' } : { t: 'decline' };
    }
    default: {
      if (me.jailed && q.k === 'roll') {
        const early = OWNABLE.filter((i) => ownerOf(s, i) === null).length > 6;
        if (early && me.freeCards.length > 0) return { t: 'useCard' };
        if (early && s.rules.jailPayAnytime && me.cash > s.rules.jailFee + keep) return { t: 'payJail' };
      }
      const build = bestBuild(s, p, keep);
      if (build !== undefined) return { t: 'build', space: build };
      const redeem = top(owned(s, p).filter((i) => s.own[i]!.mortgaged && !whyNotUnmortgage(s, p, i)), (i) => (BOARD[i]!.group && ownsGroup(s, p, BOARD[i]!.group!) ? 1000 : 0) + BOARD[i]!.price);
      if (redeem !== undefined && me.cash - unmortgageCost(s, redeem) > keep * 1.5) return { t: 'unmortgage', space: redeem };
      if (q.k === 'end' && mind.offered.get(p) !== s.turn.n && active(s).length > 1) {
        mind.offered.set(p, s.turn.n);
        const t = proposal(s, p, mind);
        if (t) return t;
      }
      return q.k === 'roll' ? { t: 'roll' } : { t: 'end' };
    }
  }
}
