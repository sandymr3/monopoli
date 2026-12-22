import { beforeEach, describe as group, expect, it } from 'vitest';
import { createMatch, DEFAULT_RULES, type GameEvent, type GameState } from '@meridian/game';
import { describe, sideText } from '../src/lib/describe.ts';
import { clockTime, money } from '../src/lib/format.ts';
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
    expect(describe(e, s)!.text).toBe('Ada paid Ben $26 rent for Accra.');
  });
  it('uses the names the host gave', () => {
    const s = match();
    s.rules = { ...s.rules, names: { ...s.rules.names, 1: 'Our Street' } };
    expect(sideText(s, { cash: 100, spaces: [1], cards: 0 })).toContain('Our Street');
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
