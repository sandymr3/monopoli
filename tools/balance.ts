/**
 * How fair is the start? Plays many games between identical bots and reports how often each turn
 * position wins, for 2 to 8 players.
 *
 *   pnpm balance                 the shipped Fair Start bonuses and the classic rules
 *   pnpm balance 20000           games per row (default 6000)
 *   pnpm balance 6000 --tune     search for bonuses that even the odds, and print the table
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { CLASSIC, DEFAULT_RULES, SEAT_BONUS, simulate, standings, type Rules } from '../packages/game/src/index.ts';

interface Job { rules: Rules; bonus: number[] | null; players: number; from: number; games: number }

function run(j: Job): number[] {
  if (j.bonus) (SEAT_BONUS as Record<number, readonly number[]>)[j.players] = j.bonus;
  const wins = new Array<number>(j.players).fill(0);
  for (let seed = j.from; seed < j.from + j.games; seed++) {
    const s = simulate({ rules: j.rules, players: j.players, seed, maxTurns: 150 * j.players });
    wins[s.order.indexOf(s.over?.winner ?? standings(s)[0]!)]!++;
  }
  return wins;
}

if (!isMainThread) {
  parentPort!.on('message', (j: Job) => parentPort!.postMessage(run(j)));
} else {
  const pool = Array.from({ length: Math.max(1, availableParallelism()) }, () => new Worker(new URL(import.meta.url)));
  let seed = 1;
  const measure = async (rules: Rules, players: number, games: number, bonus: number[] | null = null): Promise<number[]> => {
    const each = Math.ceil(games / pool.length);
    const parts = await Promise.all(pool.map((w) => new Promise<number[]>((done) => {
      w.once('message', done);
      w.postMessage({ rules, bonus, players, from: seed, games: each } satisfies Job);
      seed += each;
    })));
    return Array.from({ length: players }, (_, k) => parts.reduce((n, p) => n + p[k]!, 0) / (each * pool.length));
  };
  const pct = (r: number[]) => r.map((x) => `${(x * 100).toFixed(1).padStart(5)}%`).join(' ');
  const spread = (r: number[]) => `${((Math.max(...r) / Math.min(...r) - 1) * 100).toFixed(0)}%`;
  const games = Number(process.argv[2]) || 6000;
  if (process.argv.includes('--tune')) {
    for (let n = 2; n <= 8; n++) {
      // Start from a straight line and nudge each position towards an equal share.
      let b = Array.from({ length: n }, () => 0);
      const sum = b.map(() => 0);
      let kept = 0;
      for (let i = 0; i < 14; i++) {
        const r = await measure(DEFAULT_RULES, n, games, b);
        b = b.map((x, k) => x + (1 / n - r[k]!) * n * (i < 5 ? 260 : 120));
        const low = b[0]!;
        b = b.map((x) => x - low);
        if (i >= 6) { b.forEach((x, k) => (sum[k]! += x)); kept++; }
      }
      const out = sum.map((x) => Math.round(x / kept / 5) * 5);
      const r = await measure(DEFAULT_RULES, n, games * 2, out);
      console.log(`  ${n}: [${out.join(', ')}],  // ${pct(r)}  spread ${spread(r)}`);
    }
  } else {
    for (let n = 2; n <= 8; n++) {
      const c = await measure(CLASSIC, n, games);
      const f = await measure(DEFAULT_RULES, n, games);
      console.log(`${n} players  classic ${pct(c)}  spread ${spread(c)}\n           fair    ${pct(f)}  spread ${spread(f)}`);
    }
  }
  for (const w of pool) void w.terminate();
}
