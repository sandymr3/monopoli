import { beforeEach, describe as group, expect, it } from 'vitest';
import { createMatch, DEFAULT_RULES, type GameEvent, type GameState } from '@meridian/game';
import { describe, sideText } from '../src/lib/describe.ts';
import { clockTime, money } from '../src/lib/format.ts';
import { spot } from '../src/lib/spots.ts';
import { levelOf, recordMatch, useProfile } from '../src/store/profile.ts';

const match = (bots = false): GameState =>
  createMatch(DEFAULT_RULES, ['Ada', 'Ben', 'Cy'].map((name, i) => ({ pid: `p${i}`, name, avatar: i, token: i, bot: bots && i > 0 })));

group('wording', () => {
  it('writes money and time', () => {
    expect([money(1234567), money(-50), money(5, { currency: '€' })]).toEqual(['$1,234,567', '\u2212$50', '€5']);
    expect([clockTime(0), clockTime(65_000), clockTime(3_725_000)]).toEqual(['0:00', '1:05', '1:02:05']);
  });
  it('says who paid whom, and for what', () => {
    const s = match();
    const e: GameEvent = { t: 'pay', from: 0, to: 1, amount: 26, why: 'rent', space: 1 };
    expect(describe(e, s)!.text).toBe('Ada paid Ben $26 rent for Mediterranean Avenue.');
    s.rules = { ...s.rules, board: 'london', currency: '\u00a3' };
    expect(describe(e, s)!.text).toBe('Ada paid Ben \u00a326 rent for Old Kent Road.');
    const built: GameEvent = { t: 'build', p: 0, space: 39, houses: 5 };
    expect([describe(built, s)!.text, describe(built, { ...s, rules: { ...s.rules, board: 'world' } })!.text]).toEqual(['Ada built a hotel on Mayfair.', 'Ada built a hotel in Montreal.']);
  });
  it('tells a visit to Jail from being locked up', () => {
    const move = (to: number, how: 'walk' | 'back' | 'jail') => describe({ t: 'move', p: 0, from: 4, to, how }, match())?.text;
    expect([move(10, 'walk'), move(10, 'back'), move(10, 'jail'), move(24, 'walk'), move(1, 'back')])
      .toEqual(['Ada is just visiting Jail.', 'Ada is just visiting Jail.', undefined, 'Ada moved to Illinois Avenue.', 'Ada went back to Mediterranean Avenue.']);
  });
  it('uses the names the host gave', () => {
    const s = match();
    s.rules = { ...s.rules, names: { ...s.rules.names, 1: 'Our Street' } };
    expect(sideText(s, { cash: 100, spaces: [1], cards: 0, pardons: 0 })).toContain('Our Street');
  });
});

group('the record', () => {
  const box = new Map<string, string>();
  beforeEach(() => {
    box.clear();
    globalThis.localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } as unknown as Storage;
  });
  const over = (bots: boolean): GameState => ({ ...match(bots), over: { winner: 0, why: 'last' } } as unknown as GameState);
  it('counts a match once', () => {
    expect(recordMatch('m1', over(false), 0)!.xp).toBe(200);
    expect(recordMatch('m1', over(false), 0)).toBeNull();
    expect([useProfile.getState().games, useProfile.getState().wins, useProfile.getState().xp]).toEqual([1, 1, 200]);
  });
  it('gives half against bots only, and nothing for an unfinished match', () => {
    expect(recordMatch('m2', over(true), 0)!.xp).toBe(100);
    expect(recordMatch('m3', match(), 0)).toBeNull();
  });
  it('levels up at the right points', () => {
    expect([levelOf(0).level, levelOf(299).level, levelOf(300).level, levelOf(749).level, levelOf(750).level]).toEqual([1, 1, 2, 2, 3]);
  });
});

group('the pieces', () => {
  it('stay on their space, and next to rather than on top of each other', () => {
    // In percent of the board: a piece on its own, as in board.css, and the depth of the outer spaces.
    for (const [small, full] of [[false, 3.5], [true, 5.3]] as const) {
      for (let i = 0; i < 40; i++) {
        for (const jailed of i === 10 ? [false, true] : [false]) {
          for (let n = 1; n <= 8; n++) {
            const l = Array.from({ length: n }, (_, k) => spot(i, k, n, jailed, small));
            for (const [k, a] of l.entries()) {
              const r = (full * a.scale) / 2;
              expect(Math.min(a.x, a.y, 100 - a.x, 100 - a.y), `space ${i}, ${n} pieces`).toBeLessThan(12.9);
              expect(Math.min(a.x, a.y, 100 - a.x, 100 - a.y) - r, `space ${i}, ${n} pieces`).toBeGreaterThan(0.2);
              for (const b of l.slice(k + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `space ${i}, ${n} pieces`).toBeGreaterThan(r * 2 * 0.8);
            }
          }
        }
      }
    }
  });
});
