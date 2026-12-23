import { apply, CLASSIC, createMatch, REFEREE, needsDraw, seeds, type Action, type GameEvent, type GameState, type Rules, type Side } from '../src/index.ts';

const draw = seeds(99);

/** A running match in lobby order, so seat 0 moves first; no draw changes unless a test asks. */
export function match(rules: Partial<Rules> = {}, players = 3): GameState {
  const s = createMatch({ ...CLASSIC, randomOrder: false, ...rules }, Array.from({ length: players }, (_, i) => ({ pid: `p${i}`, name: `P${i}`, avatar: i, token: i, bot: false })));
  return apply(s, REFEREE, { t: 'begin' }, 0, draw()).state;
}

export interface Step { state: GameState; events: GameEvent[] }

export const act = (s: GameState, p: number, a: Action, at = s.now): Step => apply(s, p, a, at, needsDraw(s, a) ? draw() : undefined);

/** Searches for a draw that gives these dice (and passes `ok`), then rolls it. */
export function roll(s: GameState, dice: [number, number], ok: (r: Step) => boolean = () => true, who = s.turn.p, a: Action = { t: 'roll' }): Step {
  for (let i = 0; i < 20000; i++) {
    const r = apply(s, who, a, s.now, draw());
    const e = r.events.find((x) => x.t === 'roll');
    if (e?.t === 'roll' && e.dice[0] === dice[0] && e.dice[1] === dice[1] && ok(r)) return r;
  }
  throw new Error('no such roll');
}

/** Hands properties to a seat, without paying. */
export function grant(s: GameState, p: number, spaces: number[], houses = 0): GameState {
  const t = structuredClone(s);
  for (const i of spaces) t.own[i] = { owner: p, houses, mortgaged: false, earned: 0 };
  return t;
}
export function put(s: GameState, p: number, patch: Partial<GameState['players'][number]>): GameState {
  const t = structuredClone(s);
  if (patch.cash !== undefined) t.bankOut += patch.cash - t.players[p]!.cash;
  Object.assign(t.players[p]!, patch);
  return t;
}
/** One side of a trade. */
export const side = (cash = 0, spaces: number[] = [], cards = 0, pardons = 0): Side => ({ cash, spaces, cards, pardons });
export const pays = (ev: GameEvent[], why: string) => ev.flatMap((e) => (e.t === 'pay' && e.why === why ? [e] : []));
export const has = (ev: GameEvent[], t: GameEvent['t']) => ev.some((e) => e.t === t);
/** The books: everything players and the jackpot hold came from the Bank. */
export const balanced = (s: GameState) => s.players.reduce((n, p) => n + p.cash, 0) + s.pot === s.rules.startCash * s.players.length + s.bankOut;
