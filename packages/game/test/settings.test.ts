/**
 * Every setting, shown to change play. The table is typed by the settings themselves, so adding
 * one without a test here doesn't compile.
 */
import { describe, expect, it } from 'vitest';
import {
  apply, BOARD_IDS, createMatch, deadline, minBid, prompt, REFEREE, rentFor, RULE_DEFS, seatBonus, SEAT_BONUS, simulate, spaceName, buildCost, CLASSIC, type GameState, type RuleDef, type Rules,
} from '../src/index.ts';
import { act, balanced, grant, has, match, pays, put, roll, side } from './helpers.ts';

/** Shown or run outside the engine: money format, sounds, and the host's automatic roll (tested in packages/net). */
const ELSEWHERE = () => {};
const at = (pos: number, rules: Partial<Rules> = {}, cash = 1500) => put(match(rules), 0, { pos, cash });
const declined = (rules: Partial<Rules>) => act(roll(match(rules), [1, 2]).state, 0, { t: 'decline' }).state;
const event = (rules: Partial<Rules>) => {
  const off = { evDoubleRent: false, evDiscount: false, evTaxRefund: false, evBonusRound: false, evLuckyRoll: false };
  return match({ events: true, eventChance: 100, ...off, ...rules });
};

const CASES: Record<RuleDef['key'], () => void> = {
  board: () => expect(BOARD_IDS.map((board) => spaceName(match({ board }).rules, 39))).toEqual(['New York', 'New Delhi', 'Boardwalk', 'Mayfair']),
  startCash: () => expect(match({ startCash: 900 }).players[0]!.cash).toBe(900),
  fairStart: () => {
    const s = match({ fairStart: true }, 4);
    expect(s.players.map((p) => p.cash - 1500)).toEqual([...SEAT_BONUS[4]!]);
    expect(SEAT_BONUS[4]!.at(-1)).toBeGreaterThan(0);
    expect(seatBonus(4, 3, 3000)).toBe(SEAT_BONUS[4]![3]! * 2);
  },
  goSalary: () => expect(roll(at(39, { goSalary: 400 }), [1, 3]).state.players[0]!.cash).toBe(1900),
  goDouble: () => expect(roll(at(37, { goDouble: true }), [1, 2]).state.players[0]!.cash).toBe(1900),
  incomeTax: () => expect(roll(at(1, { incomeTax: 70 }), [1, 2]).state.players[0]!.cash).toBe(1430),
  luxuryTax: () => expect(roll(at(35, { luxuryTax: 70 }), [1, 2]).state.players[0]!.cash).toBe(1430),
  parkingReward: () => {
    expect(roll(at(17, { parkingBase: 300 }), [1, 2]).state.players[0]!.cash).toBe(1500);
    expect(roll(at(17, { parkingReward: true, parkingBase: 300 }), [1, 2]).state.players[0]!.cash).toBe(1800);
  },
  parkingBase: () => expect(match({ parkingReward: true, parkingBase: 250 }).pot).toBe(250),
  parkingPot: () => {
    for (const parkingPot of [true, false]) {
      const s = roll(at(1, { parkingReward: true, parkingPot }), [1, 2]).state;
      expect([s.pot, balanced(s)]).toEqual([parkingPot ? 200 : 0, true]);
    }
  },
  dealCount: () => expect(match({ dealCount: 3 }).own.filter(Boolean)).toHaveLength(9),
  dealBalanced: () => {
    const s = match({ dealCount: 3 });
    const total = (p: number) => s.players[p]!.cash + s.own.reduce((n, o, i) => n + (o?.owner === p ? priceAt(i) : 0), 0);
    expect(new Set([0, 1, 2].map(total)).size).toBe(1);
    expect(match({ dealCount: 3, dealBalanced: false }).players.map((p) => p.cash)).toEqual([1500, 1500, 1500]);
  },
  currency: ELSEWHERE,
  randomOrder: () => {
    const first = (randomOrder: boolean) => new Set(Array.from({ length: 30 }, (_, k) => apply(createMatch({ ...CLASSIC, randomOrder }, match().players), REFEREE, { t: 'begin' }, 0, k.toString(16).padStart(64, '0')).state.order[0]));
    expect([first(true).size, first(false).size]).toEqual([3, 1]);
  },
  doublesExtra: () => expect(prompt(roll(match({ doublesExtra: false }), [5, 5]).state).k).toBe('end'),
  doublesLimit: () => {
    const s = roll(match({ doublesLimit: 2 }), [5, 5]).state;
    expect(roll(s, [1, 1]).state.players[0]!.jailed).toBe(true);
  },
  turnSeconds: () => {
    expect(deadline(match({ turnSeconds: 30 }))).toBe(30_000);
    expect(deadline(match({ turnSeconds: 0 }))).toBeNull();
  },
  timeoutSkips: () => {
    expect(prompt(act(match({ timeoutSkips: true }), REFEREE, { t: 'timeout' }, 90_000).state)).toEqual({ k: 'roll', p: 1 });
    expect(has(act(match(), REFEREE, { t: 'timeout' }, 90_000).events, 'roll')).toBe(true);
  },
  autoRoll: ELSEWHERE,
  turnNotices: ELSEWHERE,
  maxTurns: () => {
    const s = simulate({ rules: { ...CLASSIC, maxTurns: 5 }, players: 3, seed: 4 });
    expect([s.over!.why, Math.max(...s.players.map((p) => p.stats.turns))]).toEqual(['turns', 5]);
  },
  dropGrace: () => {
    const s = act(match({ dropRule: 'skip', dropGrace: 15 }), REFEREE, { t: 'away', who: 0, away: true }, 1000).state;
    expect(() => act(s, REFEREE, { t: 'timeout' }, 15_999)).toThrow();
    expect(prompt(act(s, REFEREE, { t: 'timeout' }, 16_000).state).p).toBe(1);
  },
  dropRule: () => {
    const gone = (dropRule: Rules['dropRule']) => act(match({ dropRule }), REFEREE, { t: 'away', who: 0, away: true }).state;
    expect(act(gone('forfeit'), REFEREE, { t: 'forfeit', who: 0 }, 60_000).state.players[0]!.out?.why).toBe('forfeit');
    expect(() => act(gone('bot'), REFEREE, { t: 'forfeit', who: 0 }, 60_000)).toThrow();
  },
  buying: () => expect(prompt(roll(match({ buying: false }), [1, 2]).state).k).toBe('auction'),
  buyAfterLaps: () => {
    expect(prompt(roll(match({ buyAfterLaps: 1 }), [1, 2]).state).k).toBe('end');
    expect(prompt(roll(put(match({ buyAfterLaps: 1 }), 0, { laps: 1 }), [1, 2]).state).k).toBe('buy');
  },
  auctions: () => expect(prompt(declined({ auctions: false })).k).toBe('end'),
  auctionStart: () => expect(minBid(declined({ auctionStart: 60 }))).toBe(60),
  auctionStep: () => expect(minBid(act(declined({ auctionStep: 25 }), 1, { t: 'bid', amount: 10 }).state)).toBe(35),
  auctionSeconds: () => expect(act(declined({ auctionSeconds: 7 }), 1, { t: 'bid', amount: 10 }).state.auction!.deadline).toBe(7000),
  trading: () => expect(() => act(grant(match({ trading: false }), 1, [3]), 0, { t: 'offer', to: 1, give: side(9), want: side(0, [3]) })).toThrow(/turned off/),
  rent: () => expect(roll(grant(match({ rent: false }), 1, [3]), [1, 2]).state.players[0]!.cash).toBe(1500),
  setDoubles: () => expect(rentFor(grant(match({ setDoubles: false }), 1, [37, 39]), 39, { dice: 7 })).toBe(50),
  pardonCards: () => {
    const decks = (rules: Partial<Rules>) => Object.values(match(rules).decks).map((d) => d.fresh.length);
    expect([decks({ pardonCards: true }), decks({ pardonCards: false }), decks({ pardonCards: true, rent: false })]).toEqual([[17, 17], [16, 16], [16, 16]]);
  },
  mortgages: () => expect(() => act(grant(match({ mortgages: false }), 0, [5]), 0, { t: 'mortgage', space: 5 })).toThrow(/turned off/),
  mortgageInterest: () => {
    const s = act(grant(match({ mortgageInterest: 50 }), 0, [5]), 0, { t: 'mortgage', space: 5 }).state;
    expect(act(s, 0, { t: 'unmortgage', space: 5 }).state.players[0]!.cash).toBe(1450);
  },
  mortgageTransferFee: () => {
    let s = grant(match({ mortgageTransferFee: false }), 1, [5]);
    s.own[5]!.mortgaged = true;
    s = act(s, 0, { t: 'offer', to: 1, give: side(50), want: side(0, [5]) }).state;
    expect(act(s, 1, { t: 'accept', id: 1 }).state.players[0]!.cash).toBe(1450);
  },
  building: () => expect(() => act(grant(match({ building: false }), 0, [1, 3]), 0, { t: 'build', space: 1 })).toThrow(/turned off/),
  evenBuilding: () => {
    const s = act(grant(match({ evenBuilding: false }), 0, [1, 3]), 0, { t: 'build', space: 1 }).state;
    expect(act(s, 0, { t: 'build', space: 1 }).state.own[1]!.houses).toBe(2);
  },
  buildCostPct: () => expect(buildCost(match({ buildCostPct: 150 }), 39)).toBe(300),
  houses: () => expect(() => act(grant(grant(match({ houses: 8 }), 0, [1, 3], 4), 0, [37, 39]), 0, { t: 'build', space: 37 })).toThrow(/no houses/),
  hotels: () => expect(() => act(grant(match({ hotels: 0 }), 0, [1, 3], 4), 0, { t: 'build', space: 1 })).toThrow(/no hotels/),
  jailFee: () => expect(act(put(match({ jailFee: 120 }), 0, { jailed: true, pos: 10 }), 0, { t: 'payJail' }).state.players[0]!.cash).toBe(1380),
  jailTries: () => expect(pays(roll(put(match({ jailTries: 1 }), 0, { jailed: true, pos: 10 }), [1, 2]).events, 'jail')).toHaveLength(1),
  jailPayAnytime: () => expect(() => act(put(match({ jailPayAnytime: false }), 0, { jailed: true, pos: 10 }), 0, { t: 'payJail' })).toThrow(/last try/),
  jailCards: () => expect(match({ jailCards: false }).decks.chance.fresh).toHaveLength(15),
  jailRent: () => expect(rentFor(put(grant(match({ jailRent: false }), 1, [3]), 1, { jailed: true }), 3, { dice: 7 })).toBe(0),
  win: () => {
    let s = put(grant(match({ win: 'firstout' }), 1, [37, 39], 5), 0, { cash: 1, pos: 36 });
    s = roll(s, [1, 2]).state;
    expect(act(s, 0, { t: 'bankrupt' }).state.over).toEqual({ winner: 1, why: 'firstout' });
  },
  winNetWorth: () => {
    const s = put(match({ win: 'networth', winNetWorth: 2000 }), 2, { cash: 2100 });
    expect(act(roll(s, [4, 6]).state, 0, { t: 'end' }).state.over).toEqual({ winner: 2, why: 'networth' });
  },
  winSets: () => {
    const s = grant(put(match({ win: 'sets', winSets: 2 }), 2, { cash: 9000 }), 1, [1, 3, 37, 39]);
    const r = act(roll(s, [4, 6]).state, 0, { t: 'end' });
    expect(r.state.over).toEqual({ winner: 1, why: 'sets' });
    expect(r.events.at(-1)).toEqual({ t: 'over', winner: 1, why: 'sets' });
  },
  maxMinutes: () => {
    const s = roll(match({ maxMinutes: 5, turnSeconds: 0 }), [4, 6]).state;
    expect(act(s, 0, { t: 'end' }, 299_000).state.over).toBeNull();
    expect(act(s, 0, { t: 'end' }, 300_000).state.over!.why).toBe('time');
  },
  estate: () => {
    let s = grant(put(grant(match({ estate: 'bank' }), 1, [37, 39], 5), 0, { cash: 1, pos: 36 }), 0, [5]);
    s = roll(s, [1, 2]).state;
    expect(act(s, 0, { t: 'bankrupt' }).state.auction!.space).toBe(5);
  },
  events: () => {
    const kinds = (events: boolean) => {
      let n = 0;
      simulate({ rules: { ...CLASSIC, events }, players: 4, seed: 1, onStep: (_s, _p, _a, ev) => { if (has(ev, 'event')) n++; } });
      return n;
    };
    expect(kinds(false)).toBe(0);
    expect(kinds(true)).toBeGreaterThan(3);
  },
  eventChance: () => {
    const often = (eventChance: number) => {
      let n = 0;
      for (let seed = 0; seed < 5; seed++) simulate({ rules: { ...CLASSIC, events: true, eventChance, maxTurns: 40 }, players: 3, seed, onStep: (_s, _p, _a, ev) => { if (has(ev, 'event')) n++; } });
      return n;
    };
    expect(often(80)).toBeGreaterThan(often(10) * 3);
  },
  evDoubleRent: () => {
    const s = roll(grant(event({ evDoubleRent: true }), 1, [3]), [1, 2]);
    expect(pays(s.events, 'rent')[0]!.amount).toBe(8);
  },
  evDiscount: () => expect(act(roll(event({ evDiscount: true }), [1, 2]).state, 0, { t: 'buy' }).state.players[0]!.cash).toBe(1455),
  evTaxRefund: () => expect(pays(roll(put(event({ evTaxRefund: true }), 2, { taxed: 200 }), [4, 6]).events, 'refund')).toMatchObject([{ to: 2, amount: 100 }]),
  evBonusRound: () => expect(roll(event({ evBonusRound: true }), [4, 6]).state.players.map((p) => p.cash)).toEqual([1600, 1600, 1600]),
  evLuckyRoll: () => expect(roll(event({ evLuckyRoll: true }), [5, 5]).state.players[0]!.cash).toBe(1600),
  eventSpaces: () => expect(has(roll(at(17, { eventSpaces: true }), [1, 2]).events, 'event')).toBe(true),
  bonusCards: () => {
    const [e] = pays(roll(at(38, { bonusCards: true }), [1, 2]).events, 'reward');
    expect(e!.amount % 25).toBe(0);
    expect(e!.amount).toBeGreaterThan(0);
  },
  doublesBonus: () => expect(roll(match({ doublesBonus: 75 }), [5, 5]).state.players[0]!.cash).toBe(1575),
  reshuffle: () => {
    const order = (reshuffle: boolean) => {
      const seen = new Set<string>();
      for (let k = 0; k < 40; k++) {
        const s = at(4, { reshuffle });
        s.decks.chance = { fresh: [], used: [8, 9, 10] };
        const e = roll(s, [1, 2]).events.find((x) => x.t === 'card');
        if (e?.t === 'card') seen.add(e.text);
      }
      return seen.size;
    };
    expect([order(false), order(true)]).toEqual([1, 3]);
  },
  customCards: () => {
    const chanceDeck = [{ text: 'Hello', fx: { k: 'cash' as const, n: 77 } }];
    expect(roll(at(4, { customCards: true, chanceDeck }), [1, 2]).state.players[0]!.cash).toBe(1577);
    expect(match({ customCards: false, chanceDeck }).decks.chance.fresh).toHaveLength(16);
  },
};
import { BOARD } from '../src/index.ts';
const priceAt = (i: number) => BOARD[i]!.price;

describe('every setting changes the game', () => {
  for (const d of RULE_DEFS) it(d.label, CASES[d.key]);
  it('is listed once, with its help', () => {
    expect(new Set(RULE_DEFS.map((d) => d.key)).size).toBe(RULE_DEFS.length);
    expect(Object.keys(CASES).sort()).toEqual(RULE_DEFS.map((d) => d.key).sort());
    for (const d of RULE_DEFS) expect(d.help.length).toBeGreaterThan(15);
  });
  it('knows its players', () => expect((match() as GameState).players).toHaveLength(3));
});
