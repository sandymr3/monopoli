import { describe, expect, it } from 'vitest';
import {
  BOARD, BOARD_IDS, BOARDS, cardText, CHANCE, CLASSIC, cleanRules, danger, FUND, GROUPS, groupSpaces, hashState, NAME_LENGTH, OWNABLE, presetOf, presetRules, prompt, REFEREE, rentFor, spaceName, upgradeMatch, worth,
  type BoardId, type GameState,
} from '../src/index.ts';
import { act, balanced, grant, has, match, pays, put, roll } from './helpers.ts';

const rent = (s: GameState, i: number, dice = 7) => rentFor(s, i, { dice });

describe('the board', () => {
  it('has the classic 40 spaces and two decks of 16', () => {
    const n = (k: string) => BOARD.filter((s) => s.kind === k).length;
    expect(BOARD).toHaveLength(40);
    expect([n('street'), n('station'), n('utility'), n('chance'), n('fund'), n('tax')]).toEqual([22, 4, 2, 3, 3, 2]);
    expect([0, 10, 20, 30].map((i) => BOARD[i]!.kind)).toEqual(['go', 'jail', 'parking', 'gotojail']);
    expect(GROUPS.map((g) => groupSpaces(g).length)).toEqual([2, 3, 3, 3, 3, 3, 3, 2]);
    expect(CHANCE).toHaveLength(16);
    expect(FUND).toHaveLength(16);
  });
  // Written by colour, apart from the board table, because a name in the wrong colour is what players complained about.
  const OFFICIAL: Record<BoardId, Record<string, string[]>> = {
    us: {
      brown: ['Mediterranean Avenue', 'Baltic Avenue'], sky: ['Oriental Avenue', 'Vermont Avenue', 'Connecticut Avenue'], pink: ['St. Charles Place', 'States Avenue', 'Virginia Avenue'], orange: ['St. James Place', 'Tennessee Avenue', 'New York Avenue'],
      red: ['Kentucky Avenue', 'Indiana Avenue', 'Illinois Avenue'], yellow: ['Atlantic Avenue', 'Ventnor Avenue', 'Marvin Gardens'], green: ['Pacific Avenue', 'North Carolina Avenue', 'Pennsylvania Avenue'], navy: ['Park Place', 'Boardwalk'],
      station: ['Reading Railroad', 'Pennsylvania Railroad', 'B. & O. Railroad', 'Short Line'], utility: ['Electric Company', 'Water Works'],
    },
    london: {
      brown: ['Old Kent Road', 'Whitechapel Road'], sky: ['The Angel, Islington', 'Euston Road', 'Pentonville Road'], pink: ['Pall Mall', 'Whitehall', 'Northumberland Avenue'], orange: ['Bow Street', 'Marlborough Street', 'Vine Street'],
      red: ['Strand', 'Fleet Street', 'Trafalgar Square'], yellow: ['Leicester Square', 'Coventry Street', 'Piccadilly'], green: ['Regent Street', 'Oxford Street', 'Bond Street'], navy: ['Park Lane', 'Mayfair'],
      station: ['King\u2019s Cross Station', 'Marylebone Station', 'Fenchurch St. Station', 'Liverpool St. Station'], utility: ['Electric Company', 'Water Works'],
    },
    world: {
      brown: ['Gdynia', 'Taipei'], sky: ['Tokyo', 'Barcelona', 'Athens'], pink: ['Istanbul', 'Kyiv', 'Toronto'], orange: ['Rome', 'Shanghai', 'Vancouver'],
      red: ['Sydney', 'New York', 'London'], yellow: ['Beijing', 'Hong Kong', 'Jerusalem'], green: ['Paris', 'Belgrade', 'Cape Town'], navy: ['Riga', 'Montreal'],
      station: ['Meridian Rail', 'Meridian Cruise', 'Meridian Air', 'Meridian Space'], utility: ['Solar Energy', 'Wind Energy'],
    },
  };
  it.each(BOARD_IDS)('has every name in its official colour: %s', (board) => {
    const got: Record<string, string[]> = {};
    for (const i of OWNABLE) (got[BOARD[i]!.group ?? BOARD[i]!.kind] ??= []).push(spaceName({ board, names: {} }, i));
    expect(got).toEqual(OFFICIAL[board]);
    const all = Object.values(got).flat();
    expect(new Set(all).size).toBe(28);
    expect(Math.max(...all.map((n) => n.length))).toBeLessThanOrEqual(NAME_LENGTH);
  });
});

describe('the words on a card', () => {
  it.each(BOARD_IDS)('match what the card does: %s', (board) => {
    const rules = { ...CLASSIC, board, currency: BOARDS[board].currency };
    for (const k of [...CHANCE, ...FUND]) {
      const text = cardText(k, rules);
      expect(text).not.toMatch(/[{}]/);
      expect(text.length).toBeLessThanOrEqual(120);
      if (k.fx.k === 'goto') expect(text).toContain(`Advance to ${BOARD[k.fx.to]!.names[board]}.`);
      if (k.fx.k === 'cash') expect(text).toContain(`${k.fx.n > 0 ? 'Collect' : 'Pay'} ${rules.currency}${Math.abs(k.fx.n)}.`);
      if (k.fx.k === 'station') expect(text).toContain(`the next ${BOARDS[board].station.toLowerCase()}.`);
    }
  });
  it('use the names the host has given', () => {
    const rules = cleanRules({ board: 'london', names: { 39: 'Our Street' } });
    expect(CHANCE.map((k) => cardText(k, rules)).filter((t) => t.includes('Our Street'))).toHaveLength(1);
    expect(cardText({ text: '{to} {constructor} {n}', fx: { k: 'jail' } }, rules)).toBe('{to} {constructor} {n}');
  });
});

describe('dice and movement', () => {
  it('moves clockwise and offers the space', () => {
    const { state } = roll(match(), [1, 2]);
    expect(state.players[0]!.pos).toBe(3);
    expect(prompt(state)).toEqual({ k: 'buy', p: 0 });
  });
  it('pays the salary for passing and for landing on GO', () => {
    for (const pos of [38, 37]) {
      const r = roll(put(match(), 0, { pos }), [1, 2]);
      expect(pays(r.events, 'salary')).toEqual([{ t: 'pay', from: null, to: 0, amount: 200, why: 'salary' }]);
    }
  });
  it('gives another roll for doubles, and Jail for the third in a row', () => {
    let s = match();
    s = roll(s, [5, 5]).state; // Just Visiting
    expect(prompt(s)).toEqual({ k: 'roll', p: 0 });
    expect(s.players[0]!.jailed).toBe(false);
    s = roll(s, [5, 5]).state; // Free Parking
    const r = roll(s, [1, 1]);
    expect(r.state.players[0]).toMatchObject({ pos: 10, jailed: true });
    expect(has(r.events, 'jail')).toBe(true);
    expect(prompt(r.state).k).toBe('end'); // the turn is over
  });
  it('refuses to roll twice, out of turn, or without a draw', () => {
    const s = roll(match(), [4, 6]).state;
    expect(() => act(s, 0, { t: 'roll' })).toThrow(/now/);
    expect(() => act(s, 1, { t: 'roll' })).toThrow(/turn/);
    expect(() => act(match(), REFEREE, { t: 'roll' })).toThrow();
  });
});

describe('rent', () => {
  it('follows houses, and doubles for a bare full colour', () => {
    const one = grant(match(), 1, [37]);
    expect(rent(one, 37)).toBe(35);
    const set = grant(match(), 1, [37, 39]);
    expect([rent(set, 37), rent(set, 39)]).toEqual([70, 100]);
    expect([1, 2, 3, 4, 5].map((h) => rent(grant(match(), 1, [37, 39], h), 39))).toEqual([200, 600, 1400, 1700, 2000]);
  });
  it('is 25, 50, 100, 200 for stations and 4x or 10x the dice for utilities', () => {
    const st = [5, 15, 25, 35];
    expect(st.map((_, k) => rent(grant(match(), 1, st.slice(0, k + 1)), 5))).toEqual([25, 50, 100, 200]);
    expect([rent(grant(match(), 1, [12]), 12, 9), rent(grant(match(), 1, [12, 28]), 12, 9)]).toEqual([36, 90]);
  });
  it('is charged on landing, never for your own or a mortgaged property', () => {
    const s = grant(match(), 1, [3]);
    const r = roll(s, [1, 2]);
    expect(pays(r.events, 'rent')).toEqual([{ t: 'pay', from: 0, to: 1, amount: 4, why: 'rent', space: 3 }]);
    expect(r.state.own[3]!.earned).toBe(4);
    s.own[3]!.mortgaged = true;
    expect(pays(roll(s, [1, 2]).events, 'rent')).toEqual([]);
    expect(pays(roll(grant(match(), 0, [3]), [1, 2]).events, 'rent')).toEqual([]);
  });
});

describe('buying and auctions', () => {
  it('takes the price once, and only once', () => {
    const s = act(roll(match(), [1, 2]).state, 0, { t: 'buy' }).state;
    expect(s.players[0]!.cash).toBe(1440);
    expect(s.own[3]!.owner).toBe(0);
    expect(() => act(s, 0, { t: 'buy' })).toThrow();
  });
  it('auctions what is declined, to everyone, including who declined', () => {
    let s = act(roll(match(), [1, 2]).state, 0, { t: 'decline' }).state;
    expect(prompt(s).k).toBe('auction');
    s = act(s, 2, { t: 'bid', amount: 10 }).state;
    expect(() => act(s, 1, { t: 'bid', amount: 12 })).toThrow(/low/);
    expect(() => act(s, 2, { t: 'bid', amount: 50 })).toThrow(/already/);
    expect(() => act(s, 1, { t: 'bid', amount: 5000 })).toThrow(/cash/);
    s = act(s, 0, { t: 'bid', amount: 40 }).state;
    s = act(s, 1, { t: 'pass' }).state;
    s = act(s, 2, { t: 'pass' }).state;
    expect(s.own[3]!.owner).toBe(0);
    expect(s.players[0]!.cash).toBe(1460);
    expect(prompt(s)).toEqual({ k: 'end', p: 0 });
  });
  it('ends on the clock, and stays with the Bank when nobody bids', () => {
    const s = act(roll(match(), [1, 2]).state, 0, { t: 'decline' }).state;
    expect(() => act(s, REFEREE, { t: 'timeout' }, s.auction!.deadline - 1)).toThrow(/time/);
    const none = act(s, REFEREE, { t: 'timeout' }, s.auction!.deadline).state;
    expect([none.own[3], none.auction]).toEqual([null, null]);
    const bid = act(s, 1, { t: 'bid', amount: 10 }, 5000).state;
    expect(bid.auction!.deadline).toBe(17000);
    expect(act(bid, REFEREE, { t: 'timeout' }, 17000).state.own[3]!.owner).toBe(1);
  });
});

describe('Jail', () => {
  const jailed = (tries = 0, rules = {}) => put(match(rules), 0, { pos: 10, jailed: true, tries });
  it('sends you there from Go To Jail without passing GO', () => {
    const r = roll(put(match(), 0, { pos: 27 }), [1, 2]);
    expect(r.state.players[0]).toMatchObject({ pos: 10, jailed: true, cash: 1500 });
  });
  it('lets you out for doubles, with no extra roll', () => {
    const s = roll(jailed(), [3, 3]).state;
    expect(s.players[0]).toMatchObject({ pos: 16, jailed: false, cash: 1500 });
    expect(s.turn.canRoll).toBe(false);
  });
  it('lets you out for the fee or a card, then you roll as usual', () => {
    const s = act(jailed(), 0, { t: 'payJail' }).state;
    expect(s.players[0]).toMatchObject({ jailed: false, cash: 1450 });
    expect(prompt(s).k).toBe('roll');
    const k = put(jailed(), 0, { freeCards: ['chance'] });
    k.decks.chance.fresh = k.decks.chance.fresh.filter((i) => i !== 13);
    const u = act(k, 0, { t: 'useCard' }).state;
    expect(u.players[0]).toMatchObject({ jailed: false, cash: 1500, freeCards: [] });
    expect(u.decks.chance.used).toEqual([13]);
  });
  it('makes you pay after the third failed try, then move by that roll', () => {
    let s = roll(jailed(), [1, 2]).state;
    expect(s.players[0]).toMatchObject({ pos: 10, jailed: true, tries: 1 });
    s = roll(jailed(2), [1, 2]).state;
    s = act(s, 0, { t: 'roll' }).state; // the move that was waiting on the fee
    expect(s.players[0]).toMatchObject({ pos: 13, jailed: false, cash: 1450 });
  });
  it('makes a broke player raise the fee first', () => {
    let s = grant(put(jailed(2), 0, { cash: 10 }), 0, [5]);
    s = roll(s, [1, 2]).state;
    expect(prompt(s)).toEqual({ k: 'debt', p: 0 });
    s = act(s, 0, { t: 'mortgage', space: 5 }).state;
    expect(s.players[0]).toMatchObject({ jailed: false, cash: 60 });
    expect(act(s, 0, { t: 'roll' }).state.players[0]!.pos).toBe(13);
  });
});

describe('building', () => {
  const rich = () => grant(match(), 0, [6, 8, 9]);
  it('needs the full colour, no mortgages, and an even spread', () => {
    expect(() => act(grant(match(), 0, [6, 8]), 0, { t: 'build', space: 6 })).toThrow(/every street/);
    let s = act(rich(), 0, { t: 'build', space: 6 }).state;
    expect(s.players[0]!.cash).toBe(1450);
    expect(() => act(s, 0, { t: 'build', space: 6 })).toThrow(/evenly/);
    s = act(act(s, 0, { t: 'build', space: 8 }).state, 0, { t: 'build', space: 9 }).state;
    s = act(s, 0, { t: 'build', space: 6 }).state;
    expect(() => act(s, 0, { t: 'sell', space: 8 })).toThrow(/evenly/);
    const m = rich();
    m.own[8]!.mortgaged = true;
    expect(() => act(m, 0, { t: 'build', space: 6 })).toThrow(/mortgages/);
  });
  it('swaps four houses for a hotel, stops there, and sells back at half price', () => {
    const s = act(grant(match(), 0, [6, 8, 9], 4), 0, { t: 'build', space: 6 }).state;
    expect(s.own[6]!.houses).toBe(5);
    expect(() => act(s, 0, { t: 'build', space: 6 })).toThrow(/hotel/);
    const sold = act(s, 0, { t: 'sell', space: 6 }).state;
    expect([sold.own[6]!.houses, sold.players[0]!.cash]).toEqual([4, 1475]);
  });
  it('runs out of houses, and lets a hotel be sold with its colour when none are left', () => {
    const s = grant(grant(match({ houses: 8 }), 0, [1, 3], 4), 0, [37, 39], 5);
    expect(() => act(grant(s, 0, [6, 8, 9]), 0, { t: 'build', space: 6 })).toThrow(/no houses/);
    expect(() => act(s, 0, { t: 'sell', space: 37 })).toThrow(/short of houses/);
    const r = act(s, 0, { t: 'sellGroup', space: 37 }).state;
    expect([r.own[37]!.houses, r.own[39]!.houses, r.players[0]!.cash]).toEqual([0, 0, 2500]);
  });
});

describe('mortgages', () => {
  it('pays half the price, and costs 10% more to lift', () => {
    let s = act(grant(match(), 0, [39]), 0, { t: 'mortgage', space: 39 }).state;
    expect([s.players[0]!.cash, rent(s, 39)]).toEqual([1700, 0]);
    s = act(s, 0, { t: 'unmortgage', space: 39 }).state;
    expect(s.players[0]!.cash).toBe(1480);
    expect(() => act(grant(match(), 0, [37, 39], 1), 0, { t: 'mortgage', space: 39 })).toThrow(/buildings/);
  });
});

describe('trading', () => {
  const side = (cash = 0, spaces: number[] = [], cards = 0) => ({ cash, spaces, cards });
  const base = () => grant(grant(match(), 0, [1]), 1, [3]);
  it('swaps only when the other side accepts', () => {
    let s = act(base(), 0, { t: 'offer', to: 1, give: side(100), want: side(0, [3]) }).state;
    const id = s.trades[0]!.id;
    expect(s.own[3]!.owner).toBe(1);
    expect(() => act(s, 0, { t: 'accept', id })).toThrow();
    expect(() => act(s, 2, { t: 'accept', id })).toThrow();
    const r = act(s, 1, { t: 'accept', id });
    s = r.state;
    expect([s.own[3]!.owner, s.players[0]!.cash, s.players[1]!.cash]).toEqual([0, 1400, 1600]);
    expect(r.events).toContainEqual({ t: 'set', p: 0, group: 'brown' });
    expect(() => act(s, 1, { t: 'accept', id })).toThrow(/no longer/);
  });
  it('can be rejected, withdrawn and countered', () => {
    const s = act(base(), 0, { t: 'offer', to: 1, give: side(100), want: side(0, [3]) }).state;
    const id = s.trades[0]!.id;
    expect(act(s, 1, { t: 'reject', id }).state.trades).toEqual([]);
    expect(act(s, 0, { t: 'cancel', id }).state.trades).toEqual([]);
    const c = act(s, 1, { t: 'offer', to: 0, give: side(0, [3]), want: side(200), counterTo: id }).state;
    expect(c.trades).toHaveLength(1);
    expect(act(c, 0, { t: 'accept', id: c.trades[0]!.id }).state.players[1]!.cash).toBe(1700);
  });
  it('refuses the impossible', () => {
    const no = (give: ReturnType<typeof side>, want: ReturnType<typeof side>, s = base()) => expect(() => act(s, 0, { t: 'offer', to: 1, give, want })).toThrow();
    no(side(5000), side(0, [3]));
    no(side(0, [3]), side(10));
    no(side(-5), side(0, [3]));
    no(side(1.5), side(0, [3]));
    no(side(0, [1, 1]), side(0, [3]));
    no(side(), side(0, [3]));
    no(side(0, [], 1), side(0, [3]));
    no(side(100), side(0, [39]), grant(match(), 1, [37, 39], 1));
  });
  it('moves jail cards, and charges interest on a mortgaged property', () => {
    let s = put(base(), 1, { freeCards: ['fund'] });
    s.own[3]!.mortgaged = true;
    s = act(s, 0, { t: 'offer', to: 1, give: side(50), want: side(0, [3], 1) }).state;
    s = act(s, 1, { t: 'accept', id: s.trades[0]!.id }).state;
    expect([s.players[0]!.freeCards, s.players[0]!.cash]).toEqual([['fund'], 1500 - 50 - 3]);
  });
  it('closes an offer whose property has gone', () => {
    let s = act(base(), 0, { t: 'offer', to: 1, give: side(100), want: side(0, [3]) }).state;
    s = act(s, 2, { t: 'offer', to: 1, give: side(200), want: side(0, [3]) }).state;
    s = act(s, 1, { t: 'accept', id: s.trades[1]!.id }).state;
    expect(s.trades).toEqual([]);
  });
});

describe('debt and bankruptcy', () => {
  const doomed = (rules = {}) => {
    let s = grant(match(rules), 1, [37, 39], 5);
    s = grant(s, 0, [5, 12]);
    return put(s, 0, { cash: 100, pos: 36, freeCards: ['chance'] });
  };
  it('waits while the debtor raises money, then pays by itself', () => {
    const s = put(grant(match(), 1, [3]), 0, { cash: 2 });
    let t = roll(grant(s, 0, [5]), [1, 2]).state;
    expect(prompt(t)).toEqual({ k: 'debt', p: 0 });
    expect(() => act(t, 0, { t: 'end' })).toThrow();
    t = act(t, 0, { t: 'mortgage', space: 5 }).state;
    expect([t.debts, t.players[0]!.cash, t.players[1]!.cash]).toEqual([[], 98, 1504]);
  });
  it('gives everything to the creditor', () => {
    let s = roll(doomed(), [1, 2]).state;
    s.own[5]!.mortgaged = true;
    s = act(s, 0, { t: 'bankrupt' }).state;
    expect(s.players[0]).toMatchObject({ cash: 0, freeCards: [], out: { by: 1, why: 'bankrupt', place: 3 } });
    expect([s.own[5], s.own[12]!.owner, s.players[1]!.freeCards]).toEqual([{ owner: 1, houses: 0, mortgaged: true, earned: 0 }, 1, ['chance']]);
    expect(s.players[1]!.cash).toBe(1500 + 100 - 10); // interest on the mortgaged one
    expect(prompt(s)).toEqual({ k: 'roll', p: 1 });
  });
  it('owed to the Bank: clears the mortgages and auctions the lot', () => {
    let s = grant(put(match(), 0, { cash: 10, pos: 1 }), 0, [5, 12]);
    s.own[5]!.mortgaged = true;
    s = roll(s, [1, 2]).state; // Income Tax
    s = act(s, 0, { t: 'bankrupt' }).state;
    expect(s.auction!.space).toBe(5);
    expect(s.own[5]).toBeNull();
    s = act(act(s, 1, { t: 'bid', amount: 30 }).state, 2, { t: 'pass' }).state;
    expect(s.auction!.space).toBe(12);
    s = act(act(s, 1, { t: 'pass' }).state, 2, { t: 'pass' }).state;
    expect([s.own[5]!.mortgaged, s.own[12], prompt(s)]).toEqual([false, null, { k: 'roll', p: 1 }]);
    expect(balanced(s)).toBe(true);
  });
  it('declares the last player standing the winner', () => {
    let s = grant(put(match({}, 2), 0, { cash: 5, pos: 36 }), 1, [37, 39], 5);
    s = roll(s, [1, 2]).state;
    const r = act(s, 0, { t: 'bankrupt' });
    expect(r.state.over).toEqual({ winner: 1, why: 'last' });
    expect(() => act(r.state, 1, { t: 'roll' })).toThrow(/over/);
  });
  it('on the clock: sells what it must, and only then gives up', () => {
    const s = put(grant(grant(match(), 1, [3]), 0, [6, 8, 9], 3), 0, { cash: 1 });
    const t = act(roll(s, [1, 2]).state, REFEREE, { t: 'timeout' }, 90_000).state;
    expect([t.debts, t.players[0]!.out, t.players[0]!.cash]).toEqual([[], null, 22]);
    const d = act(roll(doomed(), [1, 2]).state, REFEREE, { t: 'timeout' }, 90_000).state;
    expect(d.players[0]!.out?.by).toBe(1);
  });
  it('stops a debtor giving things away', () => {
    const s = roll(doomed(), [1, 2]).state;
    expect(() => act(s, 0, { t: 'offer', to: 2, give: { cash: 0, spaces: [5], cards: 0 }, want: { cash: 0, spaces: [], cards: 0 } })).toThrow();
    expect(danger(s, 0)).toBe('critical');
  });
  it('lets a player resign at any time, even while leading an auction', () => {
    let s = act(roll(match(), [1, 2]).state, 0, { t: 'decline' }).state;
    s = act(s, 1, { t: 'bid', amount: 300 }).state;
    s = act(s, 1, { t: 'resign' }).state;
    expect(s.auction).toMatchObject({ bid: 0, bidder: null });
    expect(s.players[1]!.out).toMatchObject({ why: 'forfeit' });
  });
});

describe('cards', () => {
  // One card in the deck, so it is the one drawn.
  const only = (deck: 'chance' | 'fund', i: number, s = match()) => {
    const t = put(s, 0, { pos: deck === 'chance' ? 4 : 30 });
    t.decks[deck] = { fresh: [i], used: [] };
    return t;
  };
  const go = (deck: 'chance' | 'fund', i: number, s?: GameState) => roll(only(deck, i, s), [1, 2]);
  it('moves, pays and collects', () => {
    expect(go('chance', 0).state.players[0]).toMatchObject({ pos: 0, cash: 1700 });
    expect(go('chance', 1).state.players[0]).toMatchObject({ pos: 39, cash: 1500 });
    expect(go('chance', 3).state.players[0]!.pos).toBe(11);
    expect(go('chance', 4).state.players[0]).toMatchObject({ pos: 5, cash: 1700 });
    expect(go('chance', 11).state.players[0]).toMatchObject({ pos: 4, cash: 1300 }); // back onto Income Tax
    expect(go('chance', 15).state.players.map((p) => p.cash)).toEqual([1400, 1550, 1550]);
    expect(go('fund', 9).state.players.map((p) => p.cash)).toEqual([1520, 1490, 1490]);
    expect(go('fund', 13).state.players[0]).toMatchObject({ pos: 10, jailed: true, cash: 1500 });
  });
  it('charges double at the next station and ten times a new roll at the next utility', () => {
    expect(pays(go('chance', 5, grant(match(), 1, [15])).events, 'rent')[0]!.amount).toBe(50);
    const r = go('chance', 7, grant(match(), 1, [12]));
    const rolls = r.events.filter((e) => e.t === 'roll');
    const d = rolls[1]!.t === 'roll' ? rolls[1]!.dice : [0, 0];
    expect(pays(r.events, 'rent')[0]!.amount).toBe(10 * (d[0]! + d[1]!));
  });
  it('charges repairs by the building, and keeps the jail card out of the deck', () => {
    const s = grant(grant(match(), 0, [1, 3], 2), 0, [37, 39], 5);
    expect(pays(go('chance', 14, s).events, 'card')[0]!.amount).toBe(4 * 25 + 2 * 100);
    const k = go('fund', 14).state;
    expect([k.players[0]!.freeCards, k.decks.fund]).toEqual([['fund'], { fresh: [], used: [] }]);
  });
  it('turns one birthday nobody can afford into separate debts', () => {
    const s = go('fund', 9, put(put(match(), 1, { cash: 3 }), 2, { cash: 4 })).state;
    expect(s.debts.map((d) => [d.from, d.to, d.amount])).toEqual([[1, 0, 10], [2, 0, 10]]);
    const t = act(act(s, 1, { t: 'bankrupt' }).state, 2, { t: 'bankrupt' }).state;
    expect(t.over).toEqual({ winner: 0, why: 'last' });
    expect(balanced(t)).toBe(true);
  });
});

describe('settings', () => {
  it('cleans whatever arrives', () => {
    const r = cleanRules({ startCash: 1e9, jailTries: -4, rent: 'no', win: 'cheat', names: { 1: '  Delhi\u0000 ', 2: 'x', 99: 'y' }, chanceDeck: [{ text: '<b>', fx: { k: 'cash', n: 1e9 } }, null] });
    expect(r).toMatchObject({ startCash: 10000, jailTries: 1, rent: true, win: 'last', names: { 1: 'Delhi' } });
    expect(r.chanceDeck).toEqual([{ text: '<b>', fx: { k: 'cash', n: 1000 } }, { text: 'A quiet day.', fx: { k: 'cash', n: 0 } }]);
    expect(cleanRules(null)).toEqual(presetRules('fair'));
    expect(cleanRules({ board: 'atlantis' }).board).toBe('us');
  });
  it('keeps the names the host gave, and drops those the board already has', () => {
    const long = 'A very long name for one small street';
    expect(cleanRules({ board: 'london', names: { 37: 'Park Place', 39: 'Mayfair', 1: long } }).names).toEqual({ 1: long.slice(0, NAME_LENGTH), 37: 'Park Place' });
  });
  it('knows its presets', () => {
    for (const id of ['fair', 'classic', 'short', 'long'] as const) expect(presetOf(presetRules(id))).toBe(id);
    expect(presetOf({ ...CLASSIC, startCash: 1550 })).toBeNull();
    // Another board or currency is a matter of taste, not of rules.
    expect(presetOf({ ...presetRules('short'), board: 'london', currency: '\u00a3' })).toBe('short');
  });
  it('opens a match kept by an older version', () => {
    const old = structuredClone(match()) as unknown as { rules: { board?: string } };
    delete old.rules.board;
    const s = upgradeMatch(old as unknown as GameState);
    expect(spaceName(s.rules, 39)).toBe('Boardwalk');
    expect(hashState(s)).toBe(hashState(match()));
  });
});

describe('net worth and digests', () => {
  it('counts cash, property and buildings, less mortgages and debts', () => {
    const s = grant(match(), 0, [37, 39], 1);
    s.own[39]!.mortgaged = true;
    expect(worth(s, 0)).toEqual({ cash: 1500, property: 750, buildings: 400, owed: 200, total: 2450 });
  });
  it('gives the same digest whatever order the keys come in', () => {
    const s = match();
    const back = Object.fromEntries(Object.entries(s).reverse()) as unknown as GameState;
    expect(hashState(back)).toBe(hashState(s));
    expect(hashState(JSON.parse(JSON.stringify(s)))).toBe(hashState(s));
    expect(hashState(put(s, 0, { cash: 1501 }))).not.toBe(hashState(s));
  });
});
