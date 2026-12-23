/** Thousands of moves nobody planned: the books must balance and the rules hold after each one. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  apply, applyTo, BOARD, CLASSIC, createMatch, deadline, deckCards, DEFAULT_RULES, GROUPS, groupSpaces, hashState, housesLeft, inPlay, needsDraw, OWNABLE, presetRules, prompt, REFEREE, RuleError, RULE_DEFS, seeds, simulate,
  type Action, type GameEvent, type GameState, type Rules,
} from '../src/index.ts';
import { balanced } from './helpers.ts';

function sane(s: GameState, before: number[], ev: GameEvent[]): void {
  if (!balanced(s)) throw new Error('the books don\u2019t balance');
  const cash = [...before];
  for (const e of ev) {
    if (e.t !== 'pay') continue;
    if (e.from !== null) cash[e.from]! -= e.amount;
    if (e.to !== null) cash[e.to]! += e.amount;
    if (!Number.isInteger(e.amount) || e.amount <= 0) throw new Error('odd payment');
  }
  s.players.forEach((p, i) => {
    if (p.cash !== cash[i]) throw new Error('a balance changed without a payment');
    if (p.cash < 0 || !Number.isInteger(p.cash)) throw new Error('bad balance');
    if (p.out && (p.cash > 0 || p.freeCards.length > 0 || p.pardons.length > 0 || s.own.some((o) => o?.owner === i))) throw new Error('a ghost owns something');
  });
  for (const deck of ['chance', 'fund'] as const) {
    const inDeck = [...s.decks[deck].fresh, ...s.decks[deck].used];
    const held = s.players.flatMap((p) => [...p.freeCards, ...p.pardons]).filter((d) => d === deck).length;
    const all = deckCards(s.rules, deck).filter((k) => inPlay(k, s.rules)).length;
    if (new Set(inDeck).size !== inDeck.length || inDeck.length + held !== all) throw new Error('a card was lost or doubled');
  }
  if (s.rent && (s.players[s.rent.from]!.out || s.players[s.rent.to]!.out || s.players[s.rent.from]!.pardons.length === 0 || s.rent.amount <= 0)) throw new Error('nobody can answer for this rent');
  s.own.forEach((o, i) => {
    if (!o) return;
    if (!OWNABLE.includes(i) || o.houses < 0 || o.houses > 5) throw new Error('bad property');
    if (o.houses > 0 && (BOARD[i]!.kind !== 'street' || o.mortgaged)) throw new Error('bad building');
  });
  for (const g of GROUPS) {
    const h = groupSpaces(g).map((i) => s.own[i]?.houses ?? 0);
    if (s.rules.evenBuilding && Math.max(...h) - Math.min(...h) > 1) throw new Error('uneven');
    if (Math.max(...h) > 0 && new Set(groupSpaces(g).map((i) => s.own[i]?.owner)).size > 1) throw new Error('built on a broken set');
  }
  const left = housesLeft(s);
  if (left.houses < 0 || left.hotels < 0) throw new Error('too many buildings');
  if (!s.over && s.turn && s.begun && prompt(s).p !== null && s.players[prompt(s).p!]!.out) throw new Error('waiting for a ghost');
}

const watch = () => {
  let before: number[] | null = null;
  return (s: GameState, _p: number, _a: Action, ev: GameEvent[]) => {
    sane(s, before ?? s.players.map(() => s.rules.startCash), ev);
    before = s.players.map((p) => p.cash);
  };
};

describe('bot games', () => {
  it.each([2, 3, 4, 5, 6, 7, 8])('%i players: 60 games stay legal and nearly all finish', (players) => {
    let done = 0;
    for (let seed = 0; seed < 60; seed++) if (simulate({ rules: DEFAULT_RULES, players, seed: seed + players * 1000, onStep: watch() }).over) done++;
    expect(done).toBeGreaterThanOrEqual(54);
  }, 120_000);
  it('stay legal under every preset and with every extra on', () => {
    const wild: Partial<Rules> = { events: true, eventChance: 60, eventSpaces: true, bonusCards: true, doublesBonus: 50, parkingReward: true, parkingBase: 200, dealCount: 3, estate: 'bank', evenBuilding: false, buyAfterLaps: 1, jailTries: 1 };
    for (const rules of [presetRules('short'), presetRules('long'), presetRules('classic'), { ...DEFAULT_RULES, ...wild }])
      for (let seed = 0; seed < 25; seed++) simulate({ rules, players: 2 + (seed % 7), seed, onStep: watch() });
  }, 120_000);
  it('always end when a limit is set', () => {
    for (let seed = 0; seed < 20; seed++) expect(simulate({ rules: { ...CLASSIC, maxTurns: 30 }, players: 4, seed }).over).not.toBeNull();
  }, 60_000);
});

describe('replay', () => {
  it('reaches the same state from the same actions, and never changes its input', () => {
    const draw = seeds(5);
    const log: { p: number; a: Action; at: number; seed?: string }[] = [];
    const mk = () => createMatch(DEFAULT_RULES, Array.from({ length: 4 }, (_, i) => ({ pid: `b${i}`, name: `Bot ${i + 1}`, avatar: i, token: i, bot: true })));
    const a = mk();
    const add = (p: number, act: Action) => {
      const e = { p, a: act, at: a.now + 100, ...(needsDraw(a, act) && { seed: draw() }) };
      applyTo(a, p, act, e.at, e.seed);
      log.push(e);
    };
    add(REFEREE, { t: 'begin' });
    for (let i = 0; i < 400 && !a.over; i++) {
      const q = prompt(a);
      if (q.k === 'auction') {
        const who = a.players.find((p) => !p.out && !a.auction!.passed.includes(p.id) && a.auction!.bidder !== p.id)!;
        add(who.id, { t: 'pass' });
      } else if (q.k === 'debt') add(q.p, { t: 'bankrupt' });
      else if (q.k === 'rent') add(q.p, { t: i % 2 ? 'pardon' : 'payRent' });
      else if (q.k === 'buy') add(q.p, a.players[q.p]!.cash >= BOARD[a.buy!]!.price ? { t: 'buy' } : { t: 'decline' });
      else add(q.p!, { t: q.k === 'roll' ? 'roll' : 'end' });
    }
    let b = JSON.parse(JSON.stringify(mk())) as GameState;
    for (const e of log) {
      const frozen = hashState(b);
      const next = apply(b, e.p, e.a, e.at, e.seed).state;
      expect(hashState(b)).toBe(frozen);
      b = next;
    }
    expect(hashState(b)).toBe(hashState(a));
  });
});

describe('garbage', () => {
  it('any sequence of actions, by anyone, is either refused or leaves a legal match', () => {
    const n = fc.integer({ min: -2, max: 45 });
    const side = fc.record({ cash: fc.integer({ min: -10, max: 1600 }), spaces: fc.array(n, { maxLength: 3 }), cards: fc.integer({ min: -1, max: 1 }), pardons: fc.integer({ min: -1, max: 1 }) });
    const action: fc.Arbitrary<Action> = fc.oneof(
      { weight: 6, arbitrary: fc.constantFrom<Action>({ t: 'roll' }, { t: 'end' }, { t: 'buy' }) },
      { weight: 3, arbitrary: fc.constantFrom<Action>({ t: 'decline' }, { t: 'pass' }, { t: 'timeout' }, { t: 'payJail' }, { t: 'useCard' }, { t: 'pardon' }, { t: 'payRent' }, { t: 'bankrupt' }, { t: 'resign' }, { t: 'begin' }) },
      { weight: 3, arbitrary: fc.record({ t: fc.constantFrom('build', 'sell', 'sellGroup', 'mortgage', 'unmortgage'), space: n }) as fc.Arbitrary<Action> },
      { weight: 2, arbitrary: fc.record({ t: fc.constant('bid' as const), amount: fc.integer({ min: -5, max: 2000 }) }) },
      { weight: 1, arbitrary: fc.record({ t: fc.constant('offer' as const), to: fc.integer({ min: -1, max: 4 }), give: side, want: side }) },
      { weight: 1, arbitrary: fc.record({ t: fc.constantFrom('accept', 'reject', 'cancel'), id: fc.integer({ min: 0, max: 9 }) }) as fc.Arbitrary<Action> },
    );
    const step = fc.record({ who: fc.integer({ min: -1, max: 4 }), onTurn: fc.boolean(), a: action, dt: fc.constantFrom(0, 10, 1000, 100_000) });
    const toggles = fc.record(Object.fromEntries(RULE_DEFS.filter((d) => d.type === 'toggle').map((d) => [d.key, fc.boolean()]))) as unknown as fc.Arbitrary<Partial<Rules>>;
    fc.assert(
      fc.property(fc.array(step, { minLength: 60, maxLength: 160 }), toggles, fc.integer(), (steps, t, seed) => {
        const draw = seeds(seed);
        let s = createMatch({ ...CLASSIC, ...t, startCash: 600 }, Array.from({ length: 4 }, (_, i) => ({ pid: `p${i}`, name: `P${i}`, avatar: 0, token: 0, bot: false })));
        s = apply(s, REFEREE, { t: 'begin' }, 0, draw()).state;
        // The cards that are kept start in someone's hand, so they come into play.
        for (const [p, deck] of (['chance', 'fund'] as const).entries()) {
          s.decks[deck].fresh = s.decks[deck].fresh.filter((i) => {
            const { k } = deckCards(s.rules, deck)[i]!.fx;
            if (k === 'pardon') s.players[p]!.pardons.push(deck);
            if (k === 'free') s.players[p]!.freeCards.push(deck);
            return k !== 'pardon' && k !== 'free';
          });
        }
        for (const x of steps) {
          const p = x.a.t === 'timeout' || x.a.t === 'begin' ? REFEREE : x.onTurn ? (prompt(s).p ?? x.who) : x.who;
          try {
            const r = apply(s, p, x.a, x.a.t === 'timeout' ? Math.max(s.now, deadline(s) ?? 0) : s.now + x.dt, draw());
            sane(r.state, s.players.map((q) => q.cash), r.events);
            s = r.state;
          } catch (e) {
            if (!(e instanceof RuleError)) throw e;
          }
        }
      }),
      { numRuns: 250 },
    );
  }, 120_000);
});
