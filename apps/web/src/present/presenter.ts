/** Plays what happened, in order, on `shown`. The match itself never waits for it. */
import type { FeedItem } from '@meridian/net';
import type { GameEvent, GameState } from '@meridian/game';
import { BOARD, prompt, rentFor } from '@meridian/game';
import { sfx } from '../audio/sfx.ts';
import { FAST } from '../net/connect.ts';
import { reducedMotion } from '../store/prefs.ts';
import { nextKey, useGame, type Banner } from '../store/game.ts';
import { CARD_MS, cost, DICE_MS, LAND_MS, stepMs, stepsOf } from './timing.ts';

interface Step {
  events: GameEvent[];
  state: GameState;
  seq: number;
}
const { getState: get, setState: set } = useGame;

let queue: Step[] = [];
let running = false;
let hurry = false;
let run = 0;
let wake: (() => void) | null = null;

export function present(step: Step): void {
  queue.push(step);
  if (!running) void play();
}
/** Jumps to now: used when joining, catching up, or leaving. */
export function reset(state: GameState | null, feed: FeedItem[]): void {
  queue = [];
  run++;
  running = false;
  wake?.();
  set({ shown: state, busy: false, dice: state?.turn.dice ? { values: state.turn.dice, key: nextKey(), rolling: false, p: state.turn.p } : null, moving: null, dest: null, landed: null, card: null, banner: null, flights: [], tx: {}, feed: [...feed] });
}
/** Finishes everything that is still playing. */
export function skip(): void {
  hurry = true;
  wake?.();
}

const pace = (): number => {
  if (hurry || FAST || document.hidden) return 0;
  const behind = queue.reduce((n, s) => n + s.events.reduce((m, e) => m + cost(e), 0), 0);
  return (behind > 9000 ? 0.15 : behind > 4500 ? 0.45 : 1) * (reducedMotion() ? 0.55 : 1);
};
const sleep = (ms: number): Promise<void> => {
  const t = ms * pace();
  if (t <= 0) return Promise.resolve();
  return new Promise((done) => {
    const id = setTimeout(end, t);
    function end() {
      clearTimeout(id);
      wake = null;
      done();
    }
    wake = end;
  });
};
/** Changes a copy of the shown match. */
const patch = (f: (s: GameState) => void): void => {
  const s = get().shown;
  if (!s) return;
  const n = structuredClone(s);
  f(n);
  set({ shown: n });
};
const quiet = (): boolean => pace() === 0;

async function play(): Promise<void> {
  running = true;
  const mine = run;
  set({ busy: true });
  while (queue.length > 0) {
    const step = queue.shift()!;
    for (const e of step.events) {
      await show(e, step.state);
      if (run !== mine) return;
      set((g) => ({ feed: [...g.feed, { seq: step.seq, at: step.state.now, e }].slice(-600) }));
    }
    set({ shown: step.state });
  }
  hurry = false;
  running = false;
  set({ busy: false, moving: null, dest: null });
}

function banner(b: Banner, ms: number): Promise<void> {
  const key = nextKey();
  if (!quiet()) set({ banner: { ...b, key } });
  return sleep(ms).then(() => {
    if (get().banner?.key === key) set({ banner: null });
  });
}
function suggest(text: string, options: number[]): void {
  const key = nextKey();
  set({ suggest: { key, text, options } });
  setTimeout(() => get().suggest?.key === key && set({ suggest: null }), 7000);
}

async function show(e: GameEvent, final: GameState): Promise<void> {
  const ms = cost(e);
  const seat = get().table?.seat ?? null;
  const name = (p: number) => final.players[p]!.name;
  switch (e.t) {
    case 'begin':
      patch((s) => { s.begun = true; s.order = e.order; s.turn.p = e.order[0]!; });
      sfx.event();
      return banner({ k: 'order', order: e.order }, ms);
    case 'deal':
      patch((s) => { for (const i of e.spaces) s.own[i] = { owner: e.p, houses: 0, mortgaged: false, earned: 0 }; });
      sfx.card();
      return sleep(ms);
    case 'turn':
      patch((s) => { s.turn = { p: e.p, n: s.turn.n + 1, canRoll: false, doubles: 0, dice: null, forced: null }; s.round = e.round; });
      if (e.p === seat && final.rules.turnNotices && !final.over && prompt(final).p === seat) {
        sfx.turn();
        if (!FAST) void banner({ k: 'turn' }, 1500);
      }
      return sleep(ms);
    case 'roll': {
      const key = nextKey();
      set({ dice: { values: e.dice, key, rolling: true, p: e.p } });
      sfx.shake();
      await sleep(DICE_MS * 0.42);
      sfx.throw();
      await sleep(DICE_MS * 0.58);
      set({ dice: { values: e.dice, key, rolling: false, p: e.p } });
      return;
    }
    case 'move': {
      set({ moving: e.p, dest: e.how === 'jail' ? null : e.to });
      if (e.how === 'jail') {
        patch((s) => { s.players[e.p]!.pos = e.to; });
        await sleep(ms);
      } else {
        const n = stepsOf(e.from, e.to, e.how);
        for (let k = 1; k <= n && !quiet(); k++) {
          const pos = (e.from + (e.how === 'back' ? -k : k) + 40) % 40;
          patch((s) => { s.players[e.p]!.pos = pos; });
          sfx.step();
          await sleep(stepMs(n));
        }
        patch((s) => { s.players[e.p]!.pos = e.to; });
        set({ dest: null, landed: { space: e.to, key: nextKey() } });
        await sleep(LAND_MS);
      }
      set({ moving: null });
      return;
    }
    case 'pay': {
      const key = nextKey();
      if (!quiet()) {
        set((g) => ({ flights: [...g.flights, { key, from: e.from, to: e.to, amount: e.amount, why: e.why }].slice(-12) }));
        setTimeout(() => set((g) => ({ flights: g.flights.filter((f) => f.key !== key) })), 1500);
      }
      if (e.to === seat && seat !== null) sfx.gain();
      else sfx.pay();
      if (e.why === 'rent' && e.amount >= 200) suggest(e.to === seat ? `You collected ${final.rules.currency}${e.amount} in rent` : `${name(e.from!)} paid ${final.rules.currency}${e.amount} in rent`, e.from === seat ? [3, 1, 7] : e.to === seat ? [4, 2, 9] : [2, 1, 3]);
      await sleep(ms * 0.55);
      patch((s) => {
        if (e.from !== null) s.players[e.from]!.cash -= e.amount;
        if (e.to !== null) s.players[e.to]!.cash += e.amount;
        if (e.why === 'rent' && e.space !== undefined && s.own[e.space]) s.own[e.space]!.earned += e.amount;
      });
      set((g) => ({ tx: { ...g.tx, ...(e.from !== null && { [e.from]: { amount: -e.amount, why: e.why, key } }), ...(e.to !== null && { [e.to]: { amount: e.amount, why: e.why, key } }) } }));
      return sleep(ms * 0.45);
    }
    case 'card': {
      const key = nextKey();
      if (!quiet()) set({ card: { deck: e.deck, text: e.text, p: e.p, kept: e.kept, key } });
      sfx.flip();
      await sleep(CARD_MS);
      if (get().card?.key === key) set({ card: null });
      return;
    }
    case 'buy': case 'sold': {
      const p = e.p;
      if (p !== null) patch((s) => { s.own[e.space] = { owner: p, houses: 0, mortgaged: false, earned: 0 }; });
      patch((s) => { s.auction = null; s.buy = null; });
      if (e.t === 'sold') sfx.hammer();
      else sfx.buy();
      set({ landed: { space: e.space, key: nextKey() } });
      const rent = p === null ? 0 : rentFor(final, e.space, { dice: 7 });
      if (p !== null && p !== seat && BOARD[e.space]!.price >= 350 && rent > 0) suggest(`${name(p)} now owns a prime address`, [7, 6, 4]);
      return sleep(ms);
    }
    case 'auction':
      patch((s) => { s.buy = null; s.auction = final.auction; });
      sfx.open();
      return;
    case 'bid':
      sfx.bid();
      return;
    case 'set':
      sfx.set();
      suggest(`${name(e.p)} completed a set`, e.p === seat ? [9, 4, 2] : [9, 7, 6]);
      return banner({ k: 'set', p: e.p, group: e.group }, ms);
    case 'build': case 'sell':
      patch((s) => { if (s.own[e.space]) s.own[e.space]!.houses = e.houses; });
      sfx.build();
      return sleep(ms);
    case 'mortgage':
      patch((s) => { if (s.own[e.space]) s.own[e.space]!.mortgaged = e.on; });
      sfx.card();
      return;
    case 'jail':
      patch((s) => { s.players[e.p]!.jailed = true; });
      sfx.jail();
      suggest(`${name(e.p)} went to Jail`, e.p === seat ? [3, 6, 1] : e.why === 'doubles' ? [1, 0, 5] : [0, 1, 5]);
      return banner({ k: 'jail', p: e.p, why: e.why }, ms);
    case 'free':
      patch((s) => { s.players[e.p]!.jailed = false; });
      return sleep(ms);
    case 'pardon':
      patch((s) => { s.players[e.p]!.pardons.shift(); });
      sfx.pardon();
      suggest(`${name(e.p)} pays no rent`, e.p === seat ? [4, 9, 8] : e.to === seat ? [6, 3, 5] : [5, 7, 0]);
      return banner({ k: 'pardon', p: e.p, to: e.to, space: e.space, amount: e.amount }, ms);
    case 'trade':
      patch((s) => { s.trades = final.trades; });
      if (e.what === 'done') sfx.buy();
      else if ((e.what === 'offer' || e.what === 'counter') && e.trade.to === seat) sfx.offer();
      return sleep(ms);
    case 'out':
      patch((s) => { s.players[e.p]!.out = final.players[e.p]!.out; });
      sfx.out();
      suggest(`${name(e.p)} is out`, e.p === seat ? [3, 1, 8] : [1, 3, 5]);
      return banner({ k: 'out', p: e.p, by: e.by, why: e.why }, ms);
    case 'event':
      sfx.event();
      return banner({ k: 'event', event: e.kind }, ms);
    case 'over':
      sfx.win();
      suggest(e.winner === seat ? 'You won the match' : `${name(e.winner)} won the match`, [10, 5, 9]);
      return;
    default:
      return sleep(ms);
  }
}
/** The reactions, by number. The crown is only suggested, for a win. */
export const REACTION_EMOJI = ['😂', '💀', '🔥', '😭', '😎', '👏', '😡', '🤯', '❤️', '🎉', '👑'];
export const REACTION_NAMES = ['Laughing', 'Skull', 'Fire', 'Crying', 'Cool', 'Clapping', 'Angry', 'Mind blown', 'Heart', 'Celebration', 'Crown'];
