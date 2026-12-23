import { readdirSync } from 'node:fs';
import { beforeEach, describe as group, expect, it } from 'vitest';
import { BOARD, BOARDS, createMatch, DEFAULT_RULES, type GameEvent, type GameState } from '@meridian/game';
import { PHOTO_CREDITS } from '../src/art/credits.ts';
import { photoOf, SIGHTS } from '../src/art/photos.ts';
import { describe, sideText } from '../src/lib/describe.ts';
import { clockTime, list, money } from '../src/lib/format.ts';
import { spot } from '../src/lib/spots.ts';
import { levelOf, recordMatch, useProfile } from '../src/store/profile.ts';
import { rentNext, rentNow } from '../src/ui/Deed.tsx';

const match = (bots = false): GameState =>
  createMatch(DEFAULT_RULES, ['Ada', 'Ben', 'Cy'].map((name, i) => ({ pid: `p${i}`, name, avatar: i, token: i, bot: bots && i > 0 })));

group('wording', () => {
  it('writes money and time', () => {
    expect([money(1234567), money(-50), money(5, { currency: '€' })]).toEqual(['$1,234,567', '\u2212$50', '€5']);
    expect([clockTime(0), clockTime(65_000), clockTime(3_725_000)]).toEqual(['0:00', '1:05', '1:02:05']);
  });
  it('writes lists the way they are spoken', () => {
    expect([list([]), list(['Rome']), list(['Rome', 'Paris']), list(['Rome', 'Paris', 'London'], 'or')]).toEqual(['', 'Rome', 'Rome and Paris', 'Rome, Paris or London']);
    expect(describe({ t: 'deal', p: 0, spaces: [1, 5, 39] }, match())!.text).toBe('Ada was dealt Luxor, Dubai Airport and New York.');
  });
  it('says what the next house does to the rent, as it would be charged', () => {
    const s = match();
    for (const i of [11, 13, 14]) s.own[i] = { owner: 0, houses: 0, mortgaged: false, earned: 0 };
    const rents = () => [rentNow(s, 11), rentNext(s, 11)];
    expect(rents()).toEqual(['$20', '$50']); // a complete colour doubles the bare rent
    s.own[11]!.houses = 4;
    expect(rents()).toEqual(['$625', '$750']);
    s.rules = { ...s.rules, rent: false };
    expect(rents()).toEqual(['$0', '$0']);
  });
  it('says who paid whom, and for what', () => {
    const s = match();
    const e: GameEvent = { t: 'pay', from: 0, to: 1, amount: 26, why: 'rent', space: 1 };
    expect(describe(e, s)!.text).toBe('Ada paid Ben $26 rent for Luxor.');
    s.rules = { ...s.rules, board: 'london', currency: '\u00a3' };
    expect(describe(e, s)!.text).toBe('Ada paid Ben \u00a326 rent for Old Kent Road.');
    const built: GameEvent = { t: 'build', p: 0, space: 39, houses: 5 };
    expect([describe(built, s)!.text, describe(built, { ...s, rules: { ...s.rules, board: 'india' } })!.text]).toEqual(['Ada built a hotel on Mayfair.', 'Ada built a hotel in New Delhi.']);
  });
  it('tells a visit to Jail from being locked up', () => {
    const move = (to: number, how: 'walk' | 'back' | 'jail') => describe({ t: 'move', p: 0, from: 4, to, how }, match())?.text;
    expect([move(10, 'walk'), move(10, 'back'), move(10, 'jail'), move(24, 'walk'), move(1, 'back')])
      .toEqual(['Ada is just visiting Jail.', 'Ada is just visiting Jail.', undefined, 'Ada moved to Rome.', 'Ada went back to Luxor.']);
  });
  it('uses the names the host gave', () => {
    const s = match();
    s.rules = { ...s.rules, names: { ...s.rules.names, 1: 'Our Street' } };
    expect(sideText(s, { cash: 100, spaces: [1], cards: 0, pardons: 0 })).toContain('Our Street');
  });
});

group('the photos', () => {
  const files = readdirSync(new URL('../src/photos', import.meta.url));
  it.each(['world', 'india'] as const)('stand behind every city and station of the board %s', (board) => {
    const names = BOARD.filter((s) => s.kind === 'street' || s.kind === 'station').map((s) => s.names[board]);
    expect(names).toHaveLength(26);
    expect(names.filter((n) => !photoOf(n)?.small || !photoOf(n)?.large)).toEqual([]);
    // What a city is known for is written under its name.
    expect(names.filter((n) => !photoOf(n)?.sight && !n.endsWith(` ${BOARDS[board].station}`))).toEqual([]);
    expect(files).toContain(`skyline-${board}.webp`);
  });
  it('are all used, and all of them say who took them', () => {
    const used = [...new Set(Object.values(SIGHTS).map((x) => x.file))].sort();
    expect(files.filter((f) => !f.startsWith('skyline-')).sort()).toEqual(used.flatMap((f) => [`${f}-large.webp`, `${f}.webp`]).sort());
    expect(Object.keys(PHOTO_CREDITS).sort()).toEqual(used);
    for (const [title, by, page] of Object.values(PHOTO_CREDITS)) expect([title.length > 0, by.length > 0, /^[\w@-]+\/\d+$/.test(page)]).toEqual([true, true, true]);
  });
  it('belong to names, so a name of the host has none', () => {
    expect([photoOf('Our Street'), photoOf('constructor'), photoOf('Mayfair')]).toEqual([null, null, null]);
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
