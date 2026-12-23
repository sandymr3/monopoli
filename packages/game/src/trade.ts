/** Offers between players. Making an offer confirms it; accepting confirms the other side. */
import { GROUPS } from './board.ts';
import { check, RuleError, type Ctx } from './ctx.ts';
import { charge, pay } from './money.ts';
import { interestOn, ownsGroup, whyNotTrade } from './query.ts';
import { prompt, type Side, type Trade } from './state.ts';

const MAX_OPEN = 3;
/** Forgotten offers lapse after this long. */
export const TRADE_MS = 180_000;

const open = (c: Ctx) => {
  const k = prompt(c.s).k;
  check(k === 'begin' || k === 'over' ? 'The match isn\u2019t running.' : k === 'auction' ? 'Wait for the auction to finish.' : null);
};
const side = (x: Side): Side => ({ cash: Number(x?.cash), spaces: Array.isArray(x?.spaces) ? x.spaces.map(Number).sort((a, b) => a - b) : [], cards: Number(x?.cards), pardons: Number(x?.pardons) });

export function offer(c: Ctx, from: number, a: { to: number; give: Side; want: Side; counterTo?: number }): void {
  const { s } = c;
  open(c);
  let answered: Trade | undefined;
  if (a.counterTo !== undefined) {
    answered = s.trades.find((t) => t.id === a.counterTo && t.to === from && t.from === a.to);
    check(answered ? null : 'That offer is no longer open.');
  }
  const t: Trade = { id: s.nextTrade, from, to: a.to, give: side(a.give), want: side(a.want), at: s.now, ...(answered && { counterTo: answered.id }) };
  check(whyNotTrade(s, t));
  check(s.trades.filter((x) => x.from === from).length >= MAX_OPEN ? 'You already have three open offers.' : null);
  s.nextTrade++;
  s.trades = s.trades.filter((x) => x !== answered);
  s.trades.push(t);
  c.ev.push({ t: 'trade', what: answered ? 'counter' : 'offer', trade: structuredClone(t) });
}

const find = (c: Ctx, id: number, who: 'from' | 'to', p: number): Trade => {
  const t = c.s.trades.find((x) => x.id === id && x[who] === p);
  if (!t) throw new RuleError('That offer is no longer open.');
  return t;
};
const close = (c: Ctx, t: Trade, what: 'done' | 'reject' | 'cancel') => {
  c.s.trades = c.s.trades.filter((x) => x !== t);
  c.ev.push({ t: 'trade', what, trade: structuredClone(t) });
};
export const reject = (c: Ctx, p: number, id: number): void => close(c, find(c, id, 'to', p), 'reject');
export const cancel = (c: Ctx, p: number, id: number): void => close(c, find(c, id, 'from', p), 'cancel');

export function accept(c: Ctx, p: number, id: number): void {
  const { s } = c;
  open(c);
  const t = find(c, id, 'to', p);
  check(whyNotTrade(s, t));
  close(c, t, 'done');
  const sets = (who: number) => GROUPS.filter((g) => ownsGroup(s, who, g));
  const before = { [t.from]: sets(t.from), [t.to]: sets(t.to) };
  const hand = (x: Side, from: number, to: number) => {
    pay(c, from, to, x.cash, 'trade');
    for (const i of x.spaces) s.own[i]!.owner = to;
    s.players[to]!.freeCards.push(...s.players[from]!.freeCards.splice(0, x.cards));
    s.players[to]!.pardons.push(...s.players[from]!.pardons.splice(0, x.pardons));
  };
  hand(t.give, t.from, t.to);
  hand(t.want, t.to, t.from);
  const fee = (who: number, spaces: number[]) => {
    if (!s.rules.mortgageTransferFee) return;
    for (const i of spaces) if (s.own[i]!.mortgaged) charge(c, { from: who, to: null, amount: interestOn(s, i), why: 'interest', space: i });
  };
  fee(t.to, t.give.spaces);
  fee(t.from, t.want.spaces);
  for (const who of [t.from, t.to]) {
    s.players[who]!.stats.trades++;
    for (const g of sets(who)) if (!before[who]!.includes(g)) c.ev.push({ t: 'set', p: who, group: g });
  }
}

/** Closes offers that can no longer happen: something was sold, built on, or too much time passed. */
export function pruneTrades(c: Ctx): void {
  for (const t of [...c.s.trades]) if (whyNotTrade(c.s, t, false) || c.s.now - t.at > TRADE_MS) close(c, t, 'cancel');
}
