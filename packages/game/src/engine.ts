/**
 * The referee. `apply` takes a match, one action and (when chance is involved) a verified draw,
 * and returns the next match and what happened, or refuses. It is pure and deterministic: every
 * player's browser runs it on the same numbered actions and must reach the same result.
 */
import { BOARD, isOwnable } from './board.ts';
import { check, RuleError, type Ctx } from './ctx.ts';
import { autoRaise, leaveMatch, mortgage, pay, sellGroup, settle } from './money.ts';
import { bid, build, buy, closeAuction, closeIfDone, decline, pass } from './property.ts';
import { groupBuilt, ownerOf, sellValue, unmortgageCost, whyNotMortgage, whyNotSell, whyNotUnmortgage } from './query.ts';
import { Draws } from './random.ts';
import { deckCards, inPlay, type Rules } from './rules.ts';
import { deadline, prompt, REFEREE, type Action, type GameEvent, type GameState, type Player, type Side } from './state.ts';
import { accept, cancel, offer, pruneTrades, reject } from './trade.ts';
import { begin, nextTurn, payJail, payRent, roll, useCard, usePardon } from './turn.ts';

export { RuleError } from './ctx.ts';

export interface Entrant {
  pid: string;
  name: string;
  avatar: number;
  token: number;
  bot: boolean;
}

export function createMatch(rules: Rules, entrants: readonly Entrant[]): GameState {
  const deck = (d: 'chance' | 'fund') => ({ fresh: deckCards(rules, d).flatMap((k, i) => (inPlay(k, rules) ? [i] : [])), used: [] });
  return {
    v: 1,
    rules: structuredClone(rules),
    players: entrants.map((e, id): Player => ({
      id, pid: e.pid, name: e.name, avatar: e.avatar, token: e.token, bot: e.bot,
      cash: rules.startCash, pos: 0, laps: 0, jailed: false, tries: 0, freeCards: [], pardons: [], out: null, awaySince: null, taxed: 0,
      stats: { turns: 0, rentIn: 0, rentOut: 0, spent: 0, bought: 0, auctionsWon: 0, built: 0, jailed: 0, doubles: 0, trades: 0, bestRent: 0 },
    })),
    order: entrants.map((_, i) => i),
    begun: false,
    own: BOARD.map(() => null),
    decks: { chance: deck('chance'), fund: deck('fund') },
    turn: { p: 0, n: 0, canRoll: false, doubles: 0, dice: null, forced: null },
    round: 1,
    rent: null,
    buy: null,
    auction: null,
    queue: [],
    debts: [],
    trades: [],
    nextTrade: 1,
    event: null,
    pot: 0,
    bankOut: 0,
    now: 0,
    promptKey: '',
    promptSince: 0,
    over: null,
    track: [],
  };
}

/** A match kept by an older version, with what has been added to the game since. */
export function upgradeMatch(s: GameState): GameState {
  const side = (x: Side): Side => ({ ...x, pardons: x.pardons ?? 0 });
  return {
    ...s,
    rules: { ...s.rules, board: s.rules.board ?? 'us', pardonCards: s.rules.pardonCards ?? false },
    players: s.players.map((p) => ({ ...p, pardons: p.pardons ?? [] })),
    rent: s.rent ?? null,
    trades: s.trades.map((t) => ({ ...t, give: side(t.give), want: side(t.want) })),
  };
}

/** Whether this action rolls dice or draws a card, so needs a verified draw first. */
export function needsDraw(s: GameState, a: Action): boolean {
  if (a.t === 'begin' || a.t === 'roll') return true;
  return a.t === 'timeout' && prompt(s).k === 'roll' && !skipsOnTimeout(s);
}

const skipsOnTimeout = (s: GameState): boolean => s.rules.timeoutSkips || (s.rules.dropRule === 'skip' && s.players[s.turn.p]!.awaySince !== null);

/** When the referee may act for a player who dropped out; null if they are here or a bot covers them. */
export function dropDeadline(s: GameState, p: number): number | null {
  const since = s.players[p]?.awaySince ?? null;
  return since === null ? null : since + s.rules.dropGrace * 1000;
}

function timedOut(s: GameState): boolean {
  const d = deadline(s);
  if (d !== null && s.now >= d) return true;
  const q = prompt(s);
  if (q.p === null || s.rules.dropRule !== 'skip') return false;
  const drop = dropDeadline(s, q.p);
  return drop !== null && s.now >= drop;
}

export interface Applied {
  state: GameState;
  events: GameEvent[];
}

/**
 * Applies `a` by seat `p` at match time `at` (ms). Throws RuleError when it isn't allowed; the
 * match passed in is never changed.
 */
export function apply(prev: GameState, p: number, a: Action, at: number, seed?: string): Applied {
  const s = structuredClone(prev);
  return { state: s, events: applyTo(s, p, a, at, seed) };
}

/** `apply` in place, for simulations. After an error the state must be thrown away. */
export function applyTo(s: GameState, p: number, a: Action, at: number, seed?: string): GameEvent[] {
  check(Number.isFinite(at) && at >= s.now ? null : 'The clock went backwards.');
  s.now = at;
  const c: Ctx = { s, ev: [], draws: seed ? new Draws(seed) : null };
  if (needsDraw(s, a) && !seed) throw new RuleError('This needs a verified draw.');
  if (p === REFEREE) referee(c, a);
  else player(c, p, a);
  settle(c);
  closeIfDone(c);
  settle(c);
  pruneTrades(c);
  const q = prompt(s);
  const key = `${q.k}:${q.p}:${s.turn.n}:${s.turn.doubles}:${s.turn.canRoll}:${s.buy}:${s.debts.length}`;
  if (key !== s.promptKey) {
    s.promptKey = key;
    s.promptSince = s.now;
  }
  return c.ev;
}

function player(c: Ctx, p: number, a: Action): void {
  const { s } = c;
  const me = s.players[p];
  check(!me ? 'Unknown player.' : me.out ? 'You are out of the match.' : s.over ? 'The match is over.' : !s.begun ? 'The match hasn\u2019t started.' : null);
  const q = prompt(s);
  const need = (...k: string[]) => check(k.includes(q.k) && (q.p === null || q.p === p) ? null : q.p !== null && q.p !== p ? 'It isn\u2019t your turn.' : 'You can\u2019t do that now.');
  const space = (i: number) => check(isOwnable(i) ? null : 'That isn\u2019t a property.');
  switch (a.t) {
    case 'roll':
      need('roll');
      return roll(c);
    case 'buy':
      need('buy');
      return buy(c, p);
    case 'decline':
      need('buy');
      return decline(c);
    case 'bid':
      need('auction');
      return bid(c, p, a.amount);
    case 'pass':
      need('auction');
      return pass(c, p);
    case 'end':
      need('end');
      return nextTurn(c);
    case 'payJail':
      need('roll');
      return payJail(c, p);
    case 'useCard':
      need('roll');
      return useCard(c, p);
    case 'payRent':
      need('rent');
      return payRent(c);
    case 'pardon':
      need('rent');
      return usePardon(c);
    case 'build':
      space(a.space);
      return build(c, p, a.space);
    case 'sell': {
      space(a.space);
      check(whyNotSell(s, p, a.space));
      const o = s.own[a.space]!;
      o.houses--;
      c.ev.push({ t: 'sell', p, space: a.space, houses: o.houses });
      return pay(c, null, p, sellValue(s, a.space), 'sell', a.space);
    }
    case 'sellGroup':
      space(a.space);
      check(ownerOf(s, a.space) !== p ? 'You don\u2019t own this property.' : BOARD[a.space]!.group && groupBuilt(s, a.space) ? null : 'There is nothing to sell here.');
      return sellGroup(c, p, a.space);
    case 'mortgage':
      space(a.space);
      check(whyNotMortgage(s, p, a.space));
      return mortgage(c, p, a.space);
    case 'unmortgage':
      space(a.space);
      check(whyNotUnmortgage(s, p, a.space));
      s.own[a.space]!.mortgaged = false;
      c.ev.push({ t: 'mortgage', p, space: a.space, on: false });
      return pay(c, p, null, unmortgageCost(s, a.space), 'unmortgage', a.space);
    case 'offer':
      return offer(c, p, a);
    case 'accept':
      return accept(c, p, a.id);
    case 'reject':
      return reject(c, p, a.id);
    case 'cancel':
      return cancel(c, p, a.id);
    case 'bankrupt':
      need('debt');
      return leaveMatch(c, p, s.debts[0]!.to, 'bankrupt');
    case 'resign':
      return leaveMatch(c, p, s.debts.find((d) => d.from === p)?.to ?? null, 'forfeit');
    default:
      throw new RuleError('Unknown action.');
  }
}

function referee(c: Ctx, a: Action): void {
  const { s } = c;
  check(s.over ? 'The match is over.' : null);
  switch (a.t) {
    case 'begin':
      check(s.begun ? 'The match has already started.' : null);
      return begin(c);
    case 'away': {
      const who = s.players[a.who];
      check(!who || who.bot || (who.awaySince !== null) === a.away ? 'Nothing to change.' : null);
      who!.awaySince = a.away ? s.now : null;
      c.ev.push({ t: 'away', p: a.who, away: a.away });
      return;
    }
    case 'forfeit': {
      const drop = dropDeadline(s, a.who);
      check(!s.begun || s.players[a.who]?.out || s.rules.dropRule !== 'forfeit' || drop === null || s.now < drop ? 'Not yet.' : null);
      return leaveMatch(c, a.who, s.debts.find((d) => d.from === a.who)?.to ?? null, 'forfeit');
    }
    case 'timeout':
      check(s.begun && timedOut(s) ? null : 'There is still time.');
      return timeout(c);
    default:
      throw new RuleError('Unknown action.');
  }
}

/** Time is up: the least that lets the match go on. */
function timeout(c: Ctx): void {
  const { s } = c;
  const q = prompt(s);
  if (q.k === 'auction') return closeAuction(c);
  c.ev.push({ t: 'timeout', p: q.p! });
  switch (q.k) {
    case 'roll':
      if (skipsOnTimeout(s)) return nextTurn(c);
      return roll(c);
    case 'rent':
      // The card is worth more later, so it is only used when they couldn't pay.
      return s.players[q.p]!.cash >= s.rent!.amount ? payRent(c) : usePardon(c);
    case 'buy':
      return decline(c);
    case 'debt': {
      const d = s.debts[0]!;
      autoRaise(c, d.from, d.amount);
      if (s.players[d.from]!.cash < d.amount) leaveMatch(c, d.from, d.to, 'bankrupt');
      return;
    }
    default:
      return nextTurn(c);
  }
}

