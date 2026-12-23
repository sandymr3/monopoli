/** Dice, movement, what each space does, Jail, cards, events and passing the turn. */
import { BOARD, GO, isOwnable, JAIL, OWNABLE, STATIONS, UTILITIES, INCOME_TAX } from './board.ts';
import type { Deck } from './cards.ts';
import { check, RuleError, type Ctx } from './ctx.ts';
import { charge, deckOf, finish, giveBack, pay, worths } from './money.ts';
import { give, startAuction } from './property.ts';
import { eventOn, fullSets, mayAcquire, owned, rentFor, worth } from './query.ts';
import { cardText, SEAT_BONUS } from './rules.ts';
import { active, type EventKind } from './state.ts';

const SIZE = BOARD.length;
export const LUCKY_ROLL = 100;
export const BONUS_ROUND = 100;

const chance = (c: Ctx) => {
  if (!c.draws) throw new RuleError('This needs a verified draw.');
  return c.draws;
};

export function begin(c: Ctx): void {
  const { s } = c;
  const d = chance(c);
  s.begun = true;
  if (s.rules.randomOrder) s.order = d.shuffle(s.order);
  c.ev.push({ t: 'begin', order: [...s.order] });
  if (s.rules.dealCount > 0) deal(c);
  if (s.rules.fairStart) s.order.forEach((p, k) => pay(c, null, p, seatBonus(s.players.length, k, s.rules.startCash), 'seat'));
  if (s.rules.parkingReward) {
    s.pot = s.rules.parkingBase;
    s.bankOut += s.pot;
  }
  s.track.push(worths(c));
  s.turn.p = s.order[0]!;
  startTurn(c);
}

/** The table is for the usual 1,500; other amounts of starting cash scale it, to the nearest 5. */
export const seatBonus = (players: number, position: number, startCash: number): number =>
  Math.round(((SEAT_BONUS[players]?.[position] ?? 0) * startCash) / 1500 / 5) * 5;

function deal(c: Ctx): void {
  const { s } = c;
  const each = Math.min(s.rules.dealCount, Math.floor(OWNABLE.length / s.players.length));
  const pile = chance(c).shuffle(OWNABLE);
  const value = s.players.map(() => 0);
  for (const p of s.order) {
    const got = pile.splice(0, each);
    c.ev.push({ t: 'deal', p, spaces: got });
    for (const i of got) {
      give(c, p, i);
      value[p]! += BOARD[i]!.price;
    }
  }
  if (!s.rules.dealBalanced) return;
  const best = Math.max(...value);
  for (const p of s.order) pay(c, null, p, best - value[p]!, 'deal');
}

export function startTurn(c: Ctx): void {
  const { s } = c;
  const p = s.turn.p;
  s.turn = { p, n: s.turn.n + 1, canRoll: true, doubles: 0, dice: null, forced: null };
  s.players[p]!.stats.turns++;
  c.ev.push({ t: 'turn', p, round: s.round });
}

/** Hands the turn on, first checking whether the match has been won. */
export function nextTurn(c: Ctx): void {
  const { s } = c;
  const r = s.rules;
  if (r.win === 'networth' && active(s).some((p) => worth(s, p.id).total >= r.winNetWorth)) return finish(c, 'networth');
  if (r.win === 'sets') {
    const done = active(s).filter((p) => fullSets(s, p.id).length >= r.winSets);
    if (done.length > 0) {
      finish(c, 'sets');
      s.over!.winner = (done.find((p) => p.id === s.turn.p) ?? done[0]!).id;
      const last = c.ev.at(-1);
      if (last?.t === 'over') last.winner = s.over!.winner;
      return;
    }
  }
  if (r.maxMinutes > 0 && s.now >= r.maxMinutes * 60_000) return finish(c, 'time');
  const at = s.order.indexOf(s.turn.p);
  let k = at;
  do k = (k + 1) % s.order.length;
  while (s.players[s.order[k]!]!.out);
  if (k <= at) {
    s.round++;
    s.track.push(worths(c));
    if (s.event && s.round >= s.event.until) s.event = null;
  }
  const next = s.players[s.order[k]!]!;
  if (r.maxTurns > 0 && next.stats.turns >= r.maxTurns) return finish(c, 'turns');
  s.turn.p = next.id;
  startTurn(c);
}

export function roll(c: Ctx): void {
  const { s } = c;
  const { p } = s.turn;
  const me = s.players[p]!;
  const d = chance(c);
  if (s.turn.forced !== null) {
    const n = s.turn.forced;
    s.turn.forced = null;
    s.turn.canRoll = false;
    walk(c, p, n);
    return land(c, p, n);
  }
  if (s.rules.events && s.turn.p === firstActive(c) && s.turn.doubles === 0 && d.int(100) < s.rules.eventChance) randomEvent(c);
  const dice: [number, number] = [d.die(), d.die()];
  const total = dice[0] + dice[1];
  const double = dice[0] === dice[1];
  s.turn.dice = dice;
  s.turn.canRoll = false;
  if (double) {
    me.stats.doubles++;
    s.turn.doubles++;
  }
  c.ev.push({ t: 'roll', p, dice, doubles: double ? s.turn.doubles : 0, why: me.jailed ? 'jail' : 'turn' });
  if (double && s.rules.doublesBonus > 0) pay(c, null, p, s.rules.doublesBonus, 'doubles');
  if (double && eventOn(s, 'luckyRoll')) pay(c, null, p, LUCKY_ROLL, 'bonus');

  if (me.jailed) {
    if (double) {
      me.jailed = false;
      me.tries = 0;
      c.ev.push({ t: 'free', p, how: 'doubles' });
      walk(c, p, total);
      return land(c, p, total); // no extra roll for these doubles
    }
    me.tries++;
    if (me.tries < s.rules.jailTries) {
      c.ev.push({ t: 'stay', p, left: s.rules.jailTries - me.tries });
      return;
    }
    if (s.rules.jailFee === 0) {
      me.jailed = false;
      me.tries = 0;
      c.ev.push({ t: 'free', p, how: 'fee' });
      walk(c, p, total);
      return land(c, p, total);
    }
    return charge(c, { from: p, to: null, amount: s.rules.jailFee, why: 'jail', thenMove: total });
  }
  if (double && s.rules.doublesExtra) {
    if (s.turn.doubles >= s.rules.doublesLimit) return toJail(c, p, 'doubles');
    s.turn.canRoll = true;
  }
  walk(c, p, total);
  land(c, p, total);
}

const firstActive = (c: Ctx): number => c.s.order.find((p) => !c.s.players[p]!.out)!;

function walk(c: Ctx, p: number, n: number): void {
  const me = c.s.players[p]!;
  const from = me.pos;
  me.pos = (from + n) % SIZE;
  c.ev.push({ t: 'move', p, from, to: me.pos, how: 'walk' });
  if (from + n >= SIZE) passGo(c, p);
}

function passGo(c: Ctx, p: number): void {
  const { rules } = c.s;
  const me = c.s.players[p]!;
  me.laps++;
  pay(c, null, p, rules.goSalary * (rules.goDouble && me.pos === GO ? 2 : 1), 'salary');
  if (rules.bonusCards) pay(c, null, p, 25 * (1 + chance(c).int(6)), 'reward');
}

const walkTo = (c: Ctx, p: number, to: number): number => {
  const n = (to - c.s.players[p]!.pos + SIZE) % SIZE || SIZE;
  walk(c, p, n);
  return n;
};

export function toJail(c: Ctx, p: number, why: 'space' | 'card' | 'doubles'): void {
  const me = c.s.players[p]!;
  c.ev.push({ t: 'jail', p, why }, { t: 'move', p, from: me.pos, to: JAIL, how: 'jail' });
  me.pos = JAIL;
  me.jailed = true;
  me.tries = 0;
  me.stats.jailed++;
  if (c.s.turn.p === p) c.s.turn.canRoll = false;
}

/** What the space does to whoever has just arrived. */
export function land(c: Ctx, p: number, dice: number, card?: 'station' | 'utility'): void {
  const { s } = c;
  const i = s.players[p]!.pos;
  const sp = BOARD[i]!;
  switch (sp.kind) {
    case 'chance': case 'fund':
      return draw(c, p, sp.kind, dice);
    case 'gotojail':
      return toJail(c, p, 'space');
    case 'tax':
      return charge(c, { from: p, to: null, amount: i === INCOME_TAX ? s.rules.incomeTax : s.rules.luxuryTax, why: 'tax', space: i });
    case 'parking': {
      if (s.rules.parkingReward && s.pot > 0) {
        s.bankOut -= s.pot;
        pay(c, null, p, s.pot, 'parking', i);
        s.pot = s.rules.parkingBase;
        s.bankOut += s.pot;
      }
      if (s.rules.eventSpaces) randomEvent(c);
      return;
    }
    default:
      if (!isOwnable(i)) return;
  }
  const own = s.own[i];
  if (own) {
    if (own.owner === p) return;
    let total = dice;
    if (card === 'utility' && !own.mortgaged && s.rules.rent) {
      const d: [number, number] = [chance(c).die(), chance(c).die()];
      c.ev.push({ t: 'roll', p, dice: d, doubles: 0, why: 'utility' });
      total = d[0] + d[1];
    }
    s.rent = { from: p, to: own.owner, amount: rentFor(s, i, { dice: total, card }), space: i };
    // Only a visitor with a Rent Pardon has something to decide.
    if (s.rent.amount === 0 || s.players[p]!.pardons.length === 0) payRent(c);
    return;
  }
  if (s.rules.buying && mayAcquire(s, p)) s.buy = i;
  else if (s.rules.auctions) startAuction(c, i, p);
}

function draw(c: Ctx, p: number, deck: Deck, dice: number): void {
  const { s } = c;
  const d = s.decks[deck];
  if (d.fresh.length === 0 && (s.rules.reshuffle || d.used.length === 0)) d.fresh = d.used.splice(0);
  let n: number | undefined;
  if (d.fresh.length > 0) n = d.fresh.splice(chance(c).int(d.fresh.length), 1)[0];
  else n = d.used.shift();
  if (n === undefined) return; // every card is in someone's hand
  const k = deckOf(c, deck)[n]!;
  const kept = k.fx.k === 'free' || k.fx.k === 'pardon';
  if (!kept) d.used.push(n);
  c.ev.push({ t: 'card', p, deck, text: cardText(k, s.rules), kept });
  const me = s.players[p]!;
  switch (k.fx.k) {
    case 'cash':
      if (k.fx.n > 0) pay(c, null, p, k.fx.n, 'card');
      else charge(c, { from: p, to: null, amount: -k.fx.n, why: 'card' });
      return;
    case 'each':
      for (const o of active(s)) {
        if (o.id === p) continue;
        charge(c, k.fx.n > 0 ? { from: o.id, to: p, amount: k.fx.n, why: 'card' } : { from: p, to: o.id, amount: -k.fx.n, why: 'card' });
      }
      return;
    case 'goto':
      return land(c, p, walkTo(c, p, k.fx.to) && dice);
    case 'station': case 'utility': {
      const goals = k.fx.k === 'station' ? STATIONS : UTILITIES;
      walkTo(c, p, goals.find((i) => i > me.pos) ?? goals[0]!);
      return land(c, p, dice, k.fx.k);
    }
    case 'back': {
      const from = me.pos;
      me.pos = (from - k.fx.n + SIZE) % SIZE;
      c.ev.push({ t: 'move', p, from, to: me.pos, how: 'back' });
      return land(c, p, dice);
    }
    case 'jail':
      return toJail(c, p, 'card');
    case 'free':
      me.freeCards.push(deck);
      return;
    case 'pardon':
      me.pardons.push(deck);
      return;
    case 'repairs': {
      let n = 0;
      for (const i of owned(s, p)) {
        const h = s.own[i]!.houses;
        n += h === 5 ? k.fx.hotel : h * k.fx.house;
      }
      charge(c, { from: p, to: null, amount: n, why: 'card' });
    }
  }
}

const EVENT_RULES: readonly [EventKind, 'evDoubleRent' | 'evDiscount' | 'evTaxRefund' | 'evBonusRound' | 'evLuckyRoll'][] = [
  ['doubleRent', 'evDoubleRent'], ['discount', 'evDiscount'], ['taxRefund', 'evTaxRefund'], ['bonusRound', 'evBonusRound'], ['luckyRoll', 'evLuckyRoll'],
];

function randomEvent(c: Ctx): void {
  const { s } = c;
  const on = EVENT_RULES.filter(([, rule]) => s.rules[rule]);
  if (on.length === 0) return;
  const kind = on[chance(c).int(on.length)]![0];
  c.ev.push({ t: 'event', kind });
  if (kind === 'taxRefund') {
    for (const p of active(s)) {
      pay(c, null, p.id, Math.floor(p.taxed / 2), 'refund');
      p.taxed = 0;
    }
  } else if (kind === 'bonusRound') for (const p of active(s)) pay(c, null, p.id, BONUS_ROUND, 'bonus');
  else s.event = { kind, until: s.round + 1 };
}

export function payJail(c: Ctx, p: number): void {
  const { s } = c;
  const me = s.players[p]!;
  check(!me.jailed ? 'You aren\u2019t in Jail.' : !s.rules.jailPayAnytime ? 'In this room the fee is only paid after the last try.' : me.cash < s.rules.jailFee ? 'You don\u2019t have enough cash.' : null);
  me.jailed = false;
  me.tries = 0;
  c.ev.push({ t: 'free', p, how: 'fee' });
  pay(c, p, null, s.rules.jailFee, 'jail');
}

export function useCard(c: Ctx, p: number): void {
  const me = c.s.players[p]!;
  check(!me.jailed ? 'You aren\u2019t in Jail.' : me.freeCards.length === 0 ? 'You don\u2019t have a jail card.' : null);
  giveBack(c, me.freeCards.shift()!, 'free');
  me.jailed = false;
  me.tries = 0;
  c.ev.push({ t: 'free', p, how: 'card' });
}

export function payRent(c: Ctx): void {
  const due = c.s.rent!;
  c.s.rent = null;
  charge(c, { ...due, why: 'rent' });
}

export function usePardon(c: Ctx): void {
  const { from: p, to, space, amount } = c.s.rent!;
  const me = c.s.players[p]!;
  check(me.pardons.length === 0 ? 'You don\u2019t have a Rent Pardon card.' : null);
  c.s.rent = null;
  giveBack(c, me.pardons.shift()!, 'pardon');
  c.ev.push({ t: 'pardon', p, to, space, amount });
}
