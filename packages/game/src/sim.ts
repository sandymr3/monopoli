/** Whole games between bots, with ordinary pseudo-random draws: for tests and `pnpm balance`. */
import { decide, newMind } from './bot.ts';
import { applyTo, createMatch, needsDraw } from './engine.ts';
import { bytesToHex } from './random.ts';
import type { Rules } from './rules.ts';
import { deadline, prompt, REFEREE, type Action, type GameEvent, type GameState } from './state.ts';

/** A small fast generator for simulations only; real matches use verified draws. */
export function seeds(seed: number): () => string {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  return () => {
    const b = new Uint8Array(32);
    const v = new DataView(b.buffer);
    for (let i = 0; i < 32; i += 4) v.setUint32(i, next());
    return bytesToHex(b);
  };
}

export interface SimOptions {
  rules: Rules;
  players: number;
  seed: number;
  maxTurns?: number;
  onStep?: (s: GameState, p: number, a: Action, ev: GameEvent[]) => void;
}

/** Plays to the end, or to `maxTurns` (then `over` is null and the leader can be read off). */
export function simulate(o: SimOptions): GameState {
  const draw = seeds(o.seed);
  const s = createMatch(o.rules, Array.from({ length: o.players }, (_, i) => ({ pid: `b${i}`, name: `Bot ${i + 1}`, avatar: i, token: i, bot: true })));
  const mind = newMind();
  const step = (p: number, a: Action) => {
    const ev = applyTo(s, p, a, s.now + 500, needsDraw(s, a) ? draw() : undefined);
    o.onStep?.(s, p, a, ev);
  };
  step(REFEREE, { t: 'begin' });
  const limit = o.maxTurns ?? 2000;
  while (!s.over && s.turn.n < limit) {
    const q = prompt(s);
    let done = false;
    // Whoever the match waits for goes first, then anyone with an offer or a bid to answer.
    const turn = s.turn.n % s.players.length;
    const seats = s.players.map((_, i) => (i + turn) % s.players.length);
    for (const p of q.p === null ? seats : [...seats.filter((x) => x !== q.p), q.p]) {
      const a = decide(s, p, mind);
      if (!a) continue;
      step(p, a);
      done = true;
      break;
    }
    if (!done) {
      s.now = Math.max(s.now, deadline(s) ?? s.now);
      step(REFEREE, { t: 'timeout' });
    }
  }
  return s;
}
