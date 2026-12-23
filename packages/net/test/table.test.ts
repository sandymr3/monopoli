import { describe, expect, it } from 'vitest';
import { CLASSIC, DEFAULT_RULES, hashState, prompt, seeds, type Action, type Rules } from '@meridian/game';
import { decode, DRAW_MS, encode, LoopbackHub, RelayTransport, SILENCE_MS, Table, type Message, type Saved, type TableEvent, type TableOptions, type Transport } from '../src/index.ts';

const BAD = { latency: 150, jitter: 60, loss: 0.05 };
const secrets = seeds(7);

interface Seat { table: Table; id: string; events: TableEvent[]; secret: string; transport: Transport }

/** A room on one simulated network. Seat 0 creates it. */
function room(n: number, rules: Partial<Rules> = {}, opts: { conditions?: typeof BAD; block?: [number, number][]; wrap?: (t: Transport, i: number) => Transport } = {}) {
  const hub = new LoopbackHub({ seed: 3, conditions: opts.conditions ?? { latency: 20, jitter: 5, loss: 0 } });
  const seats: Seat[] = [];
  let made = 0;
  const join = (i: number, extra: Partial<TableOptions> = {}): Seat => {
    const id = `t${i}-${made++}`;
    for (const [a, b] of opts.block ?? []) {
      const other = a === i ? b : b === i ? a : null;
      if (other !== null && seats[other]) hub.block(id, seats[other]!.id);
    }
    let transport: Transport = new RelayTransport(hub.connect(id));
    if (opts.wrap) transport = opts.wrap(transport, i);
    const secret = seats[i]?.secret ?? secrets();
    const table = new Table({
      transport, clock: hub.clock, code: 'ACDEFG', build: 'x', pid: `pid-${i}`, secret, name: `P${i}`, avatar: i, token: i, botDelay: 10,
      ...(i === 0 && made === 1 && { create: { rules: { ...CLASSIC, randomOrder: false, ...rules } } }), ...extra,
    });
    const s: Seat = { table, id, events: [], secret, transport };
    table.on((e) => s.events.push(e));
    seats[i] = s;
    return s;
  };
  const run = (ms: number) => hub.clock.advance(ms);
  const until = (ok: () => boolean, max = 120_000) => {
    for (let t = 0; t < max; t += 50) {
      if (ok()) return;
      run(50);
    }
    throw new Error('never happened');
  };
  join(0);
  for (let i = 1; i < n; i++) {
    join(i);
    run(600);
  }
  run(1500);
  const T = (i: number) => seats[i]!.table;
  const start = () => {
    T(0).start();
    until(() => seats.every((s) => s.table.state?.begun));
  };
  const agree = (who = seats.map((_, i) => i)) => {
    run(1500);
    const h = who.map((i) => (T(i).state ? hashState(T(i).state!) : null));
    expect(new Set(h).size).toBe(1);
    expect(h[0]).not.toBeNull();
  };
  /** Plays whoever's turn it is, through their own connection, `k` times. */
  const play = (k: number, choose?: (t: Table) => Action) => {
    for (let i = 0; i < k; i++) {
      const lead = seats.find((s) => s.table.role === 'host')!.table;
      const s = lead.state!;
      if (s.over) return;
      const q = prompt(s);
      const p = q.p ?? s.players.find((x) => !x.out && !s.auction!.passed.includes(x.id) && s.auction!.bidder !== x.id)!.id;
      const me = seats.find((x) => x.table.pid === s.players[p]!.pid && ['host', 'client'].includes(x.table.role));
      const seq = lead.seq;
      if (me) {
        until(() => me.table.seq >= seq);
        me.table.act(choose?.(me.table) ?? ({ roll: { t: 'roll' }, buy: { t: s.players[p]!.cash > 500 ? 'buy' : 'decline' }, end: { t: 'end' }, rent: { t: 'payRent' }, debt: { t: 'bankrupt' }, auction: { t: 'pass' } } as Record<string, Action>)[q.k]!);
      }
      until(() => lead.seq > seq);
    }
  };
  return { hub, seats, T, join, run, until, start, agree, play };
}
const alerts = (s: Seat) => s.events.filter((e) => e.t === 'alert');

describe('the lobby', () => {
  it('lets people in, gives each their own token, and shares the host\u2019s rules', () => {
    const r = room(4);
    for (let i = 0; i < 4; i++) {
      expect(r.T(i).room!.members.map((m) => m.name)).toEqual(['P0', 'P1', 'P2', 'P3']);
      expect(new Set(r.T(i).room!.members.map((m) => m.token)).size).toBe(4);
    }
    r.T(0).setRules({ ...CLASSIC, startCash: 2000 });
    r.T(2).setRules({ ...CLASSIC, startCash: 9000 }); // not the host
    r.T(2).setLocked(true);
    r.T(2).start();
    r.run(500);
    expect(r.T(3).room).toMatchObject({ locked: false, phase: 'lobby', rules: { startCash: 2000 } });
  });
  it('needs two players, and turns away the kicked, the late when locked, and other versions', () => {
    const r = room(1);
    r.T(0).start();
    expect(r.T(0).room!.phase).toBe('lobby');
    expect(r.seats[0]!.events.some((e) => e.t === 'refused')).toBe(true);
    const other = r.join(1, { build: 'y' });
    r.run(3000);
    expect(other.table.reason).toBe('version');
    r.join(1);
    r.run(1000);
    r.T(0).remove('pid-1');
    r.run(500);
    expect(r.T(1).reason).toBe('kicked');
    r.join(1);
    r.run(1000);
    expect(r.T(1).reason).toBe('kicked');
    r.T(0).setLocked(true);
    r.join(2);
    r.run(1000);
    expect(r.T(2).reason).toBe('locked');
  });
  it('refuses someone using another player\u2019s id', () => {
    const r = room(2);
    const thief = r.join(5, { pid: 'pid-1' });
    r.run(1000);
    expect(thief.table.reason).toBe('taken');
    expect(r.T(1).role).toBe('client');
  });
  it('hands over the host\u2019s role, and it sticks', () => {
    const r = room(3);
    r.T(0).makeHost('pid-2');
    r.run(3000);
    expect(r.seats.map((s) => s.table.role)).toEqual(['client', 'client', 'host']);
    r.T(2).start();
    r.until(() => r.seats.every((s) => s.table.state?.begun));
    r.play(6);
    r.agree();
  });
  it('gives up when nobody answers', () => {
    const r = room(1);
    const alone = new LoopbackHub();
    const t = new Table({ transport: alone.connect(), clock: alone.clock, code: 'ACDEFG', build: 'x', pid: 'z', secret: secrets(), name: 'Z', avatar: 0, token: 0, joinMs: 5000 });
    alone.clock.advance(6000);
    expect([t.role, t.reason]).toEqual(['rejected', 'nobody']);
    void r;
  });
  it('makes the room again when the person who made it reloads an empty lobby', () => {
    const hub = new LoopbackHub();
    const make = (pid: string, orCreate?: { rules?: Rules }) =>
      new Table({ transport: hub.connect(), clock: hub.clock, code: 'ACDEFG', build: 'x', pid, secret: secrets(), name: pid.toUpperCase(), avatar: 0, token: 0, joinMs: 5000, ...(orCreate && { orCreate }) });
    const host = make('h', { rules: { ...DEFAULT_RULES, startCash: 2222 } });
    hub.clock.advance(4000);
    expect(host.role).toBe('joining');
    hub.clock.advance(2000);
    expect([host.role, host.room?.rules.startCash]).toEqual(['host', 2222]);
    const guest = make('g');
    hub.clock.advance(4000);
    expect([guest.role, guest.room?.rules.startCash, host.room?.members.length]).toEqual(['client', 2222, 2]);
  });
  it('joins the running room instead of making a second one', () => {
    const r = room(2);
    const again = r.join(2, { orCreate: {} });
    r.run(25_000);
    expect(again.table.role).toBe('client');
    expect(r.seats.filter((s) => s.table.role === 'host')).toHaveLength(1);
  });
});

describe('playing', () => {
  it('keeps eight players identical over a bad connection', () => {
    const r = room(8, {}, { conditions: BAD });
    r.start();
    r.play(120);
    r.agree();
    expect(r.seats.flatMap(alerts)).toEqual([]);
    const proof = r.T(5).proofs.at(-1)!;
    expect(proof.reveals).toHaveLength(8); // everyone had a hand in the dice
    expect(proof.missing).toEqual([]);
  }, 60_000);
  it('refuses actions out of turn, repeated, or for a moment that has passed', () => {
    const r = room(3);
    r.start();
    const seq = r.T(0).seq;
    r.T(1).act({ t: 'roll' });
    r.run(500);
    expect(r.T(0).seq).toBe(seq);
    expect(r.seats[1]!.events).toContainEqual({ t: 'refused', why: 'It isn\u2019t your turn.' });
    r.T(0).act({ t: 'roll' });
    r.T(0).act({ t: 'roll' }); // a double click
    r.run(2000);
    expect(r.T(0).seq).toBe(seq + 1);
    r.agree();
  });
  it('asks the visitor, and nobody else, whether to use a Rent Pardon', () => {
    const deck = [{ text: 'Rent Pardon', fx: { k: 'pardon' as const } }];
    const r = room(3, { pardonCards: true, customCards: true, chanceDeck: deck, fundDeck: deck });
    r.start();
    r.until(() => {
      if (prompt(r.T(0).state!).k === 'rent') return true;
      r.play(1);
      return false;
    });
    const { rent, players } = r.T(0).state!;
    const visitor = r.T(rent!.from);
    r.T(rent!.to).act({ t: 'pardon' });
    r.run(500);
    expect(r.T(0).state!.rent).toEqual(rent);
    r.until(() => visitor.state!.rent !== null);
    visitor.act({ t: 'pardon' });
    visitor.act({ t: 'payRent' }); // too late: the moment has passed
    r.until(() => r.T(0).state!.rent === null);
    r.agree();
    expect(r.T(rent!.to).state!.players.map((p) => p.cash)).toEqual(players.map((p) => p.cash));
    expect(r.T(rent!.to).state!.players[rent!.from]!.pardons).toHaveLength(players[rent!.from]!.pardons.length - 1);
  });
  it('rolls without someone who doesn\u2019t answer, and says so', () => {
    const r = room(3, {}, {
      wrap: (t, i) => (i !== 2 ? t : new Proxy(t, { get: (o, k) => (k === 'send' ? (to: string, d: Uint8Array) => decode(d)!.t !== 'reveal' && o.send(to, d) : bind(o, k)) })),
    });
    r.start();
    r.T(0).act({ t: 'roll' });
    r.run(DRAW_MS + 1000);
    const p = r.T(1).proofs.at(-1)!;
    expect([p.missing, p.reveals.map((x) => x.pid).sort()]).toEqual([['pid-2'], ['pid-0', 'pid-1']]);
    r.agree();
  });
  it('plays bots to the end by itself', () => {
    const r = room(1, { maxTurns: 15 });
    for (let i = 0; i < 3; i++) r.T(0).addBot();
    r.T(0).makeHost('bot-1'); // bots can't host
    r.T(0).setPlaying(false);
    r.T(0).start();
    r.until(() => r.T(0).state?.over != null, 600_000);
    expect(r.T(0).seat).toBeNull();
    r.T(0).toLobby();
    expect(r.T(0).room!.phase).toBe('lobby');
  }, 60_000);
  it('runs the clock, and rolls by itself when the host asks for that', () => {
    const r = room(2, { turnSeconds: 30, timeoutSkips: true });
    r.start();
    r.run(29_000);
    expect(r.T(1).state!.turn.p).toBe(0);
    r.run(3000);
    expect(r.T(1).state!.turn.p).toBe(1);
    const a = room(2, { autoRoll: true });
    a.start();
    a.run(2000);
    expect(a.T(1).state!.turn.dice).not.toBeNull();
  });
});

const bind = (o: object, k: string | symbol) => {
  const v = Reflect.get(o, k) as unknown;
  return typeof v === 'function' ? v.bind(o) : v;
};

/** A host whose outgoing messages are changed on the way. */
const crooked = (change: (m: Message) => Message) => (t: Transport, i: number): Transport =>
  i !== 0 ? t : new Proxy(t, { get: (o, k) => (k === 'send' ? (to: string, d: Uint8Array) => o.send(to, encode(change(decode(d)!))) : bind(o, k)) });

describe('a cheating host is caught', () => {
  const caught = (change: (m: Message) => Message) => {
    let on = false;
    const r = room(3, {}, { wrap: crooked((m) => (on ? change(m) : m)) });
    r.start();
    on = true;
    r.T(0).act({ t: 'roll' });
    r.run(3000);
    return alerts(r.seats[1]!).map((e) => (e.t === 'alert' ? e.text : ''));
  };
  it('changing its secret after seeing the others', () => {
    expect(caught((m) => (m.t === 'entry' && m.e.draw ? { ...m, e: { ...m.e, draw: { ...m.e.draw, reveals: m.e.draw.reveals.filter((x) => x.pid !== 'pid-0') } } } : m))[0]).toMatch(/changed its part/);
  });
  it('inventing a secret', () => {
    expect(caught((m) => (m.t === 'entry' && m.e.draw ? { ...m, e: { ...m.e, draw: { ...m.e.draw, reveals: m.e.draw.reveals.map((x) => (x.pid === 'pid-2' ? { ...x, value: 'ab'.repeat(32) } : x)) } } } : m))[0]).toMatch(/invalid/);
  });
  it('sending a move that isn\u2019t allowed, or a false result', () => {
    expect(caught((m) => (m.t === 'entry' ? { ...m, e: { ...m.e, p: 1 } } : m))[0]).toMatch(/isn\u2019t allowed/);
    expect(caught((m) => (m.t === 'entry' ? { ...m, e: { ...m.e, hash: 'no' } } : m))[0]).toMatch(/agree/);
  });
  it('asking for secrets early gets no answer', () => {
    const asked: string[] = [];
    let on = false;
    const r = room(2, {}, { wrap: (t, i) => (i === 0 ? crooked((m) => (on && m.t === 'draw' ? { ...m, k: { 'pid-1': m.k['pid-1']! + 5 } } : m))(t, i) : new Proxy(t, { get: (o, k) => (k === 'send' ? (to: string, d: Uint8Array) => { const m = decode(d)!; if (on && m.t === 'reveal') asked.push(m.value); o.send(to, d); } : bind(o, k)) })) });
    r.start();
    on = true;
    r.T(0).act({ t: 'roll' });
    r.run(3000);
    expect(asked).toEqual([]);
  });
});

describe('dropping out and coming back', () => {
  it('keeps a seat, lets a bot cover it, and gives it back', () => {
    const r = room(3, { dropGrace: 15 });
    r.start();
    r.play(9);
    r.hub.disconnect(r.seats[1]!.id);
    r.run(1000);
    expect(r.T(2).state!.players[1]!.awaySince).not.toBeNull();
    const turns = r.T(0).state!.players[1]!.stats.turns;
    r.until(() => {
      if (prompt(r.T(0).state!).p !== 1) r.play(1);
      return r.T(0).state!.players[1]!.stats.turns > turns + 1;
    });
    r.join(1); // the same tab, reloaded
    r.until(() => r.T(1).seat === 1 && r.T(1).state!.players[1]!.awaySince === null);
    r.play(10);
    r.agree();
  });
  it('lets someone new watch, but not act', () => {
    const r = room(2);
    r.start();
    r.play(4);
    r.join(2);
    r.until(() => r.T(2).state !== null);
    expect([r.T(2).seat, r.T(2).me!.spectator]).toEqual([null, true]);
    r.T(2).act({ t: 'roll' });
    r.T(2).say('hello');
    r.run(500);
    expect(r.T(0).chat.at(-1)).toMatchObject({ name: 'P2', text: 'hello' });
    r.play(5);
    r.agree();
  });
  it('carries on under a new host when the host vanishes mid-auction', () => {
    const r = room(4, { auctionSeconds: 30 });
    r.start();
    r.until(() => {
      const s = r.T(0).state!;
      if (s.auction) return true;
      r.play(1, () => ({ t: prompt(s).k === 'buy' ? 'decline' : prompt(s).k }) as Action);
      return false;
    });
    r.run(300);
    const space = r.T(1).state!.auction!.space;
    const cash = r.T(1).state!.players.map((p) => p.cash);
    r.hub.disconnect(r.seats[0]!.id);
    r.until(() => r.T(1).role === 'host');
    r.run(1500);
    expect(r.T(3).room!.host).toBe(r.seats[1]!.id);
    r.T(2).act({ t: 'bid', amount: 20 });
    r.run(500);
    for (const i of [1, 2, 3]) if (i !== 2) r.T(i).act({ t: 'pass' });
    r.until(() => r.T(1).state!.auction === null);
    r.agree([1, 2, 3]);
    expect(r.T(3).state!.own[space]!.owner).toBe(2);
    expect(r.T(3).state!.players[2]!.cash).toBe(cash[2]! - 20);
    r.join(0); // the old host comes back as a player
    r.until(() => r.T(0).seat === 0);
    expect(r.T(0).role).toBe('client');
    r.play(8);
    r.agree();
  });
  it('keeps a trade open across a change of host', () => {
    const r = room(3);
    r.start();
    r.until(() => {
      if ([1, 2].every((p) => r.T(0).state!.own.some((o) => o?.owner === p))) return true;
      r.play(1);
      return false;
    });
    r.run(500);
    const mine = r.T(1).state!.own.findIndex((o) => o?.owner === 1);
    r.until(() => prompt(r.T(1).state!).k !== 'auction');
    r.T(1).act({ t: 'offer', to: 2, give: { cash: 0, spaces: [mine], cards: 0, pardons: 0 }, want: { cash: 5, spaces: [], cards: 0, pardons: 0 } });
    r.until(() => r.T(2).state!.trades.length === 1);
    r.T(0).leave();
    r.until(() => r.T(1).role === 'host');
    r.run(1500);
    r.T(2).act({ t: 'accept', id: r.T(2).state!.trades[0]!.id });
    r.until(() => r.T(1).state!.own[mine]!.owner === 2);
    r.agree([1, 2]);
  });
  it('finds a new host within a few seconds of silence', () => {
    const r = room(3);
    r.start();
    const at = r.hub.clock.now();
    r.hub.disconnect(r.seats[0]!.id);
    r.until(() => r.T(1).role === 'host');
    expect(r.hub.clock.now() - at).toBeLessThan(SILENCE_MS);
  });
  it('settles on one host after a network split', () => {
    const r = room(3);
    r.start();
    r.play(3);
    // Players 1 and 2 stop hearing player 0, but everyone keeps running.
    const real = r.hub.deliver.bind(r.hub);
    r.hub.deliver = (from, to, d) => { if (from !== r.seats[0]!.id && to !== r.seats[0]!.id) real(from, to, d); };
    r.until(() => r.T(1).role === 'host' && r.T(0).role === 'host');
    r.run(4000);
    r.hub.deliver = real;
    r.until(() => r.seats.filter((s) => s.table.role === 'host').length === 1 && r.seats.every((s) => s.table.state));
    r.run(5000);
    expect(r.seats.map((s) => s.table.role)).toEqual(['client', 'host', 'client']); // the side with more people
    r.play(6);
    r.agree();
  });
  it('resumes a match everyone left, from a saved copy', () => {
    const r = room(3);
    r.start();
    r.play(14);
    r.agree();
    const saved = JSON.parse(JSON.stringify(r.T(1).snapshot())) as Saved;
    const hash = hashState(r.T(1).state!);
    for (const s of [...r.seats]) r.hub.disconnect(s.id);
    r.run(20_000);
    r.join(1, { saved, joinMs: 4000 });
    r.until(() => r.T(1).role === 'host');
    expect(hashState(r.T(1).state!)).toBe(hash);
    r.join(2);
    r.join(0, { create: undefined });
    r.until(() => r.T(0).seat === 0 && r.T(2).seat === 2);
    r.until(() => r.T(1).state!.players.every((p) => p.awaySince === null));
    r.play(8);
    r.agree();
  });
});

describe('strict networks', () => {
  it('routes through someone who can reach both players', () => {
    const r = room(4, {}, { block: [[0, 3], [1, 3]] }); // player 3 only reaches player 2
    expect(r.T(3).role).toBe('client');
    r.start();
    r.play(20);
    r.agree();
    expect(r.T(0).proofs.at(-1)!.reveals).toHaveLength(4);
    expect((r.seats[3]!.transport as RelayTransport).isDirect(r.seats[0]!.id)).toBe(false);
    r.hub.disconnect(r.seats[2]!.id); // the bridge goes: player 3 is cut off, the rest play on
    r.run(3000);
    expect(r.T(0).state!.players[3]!.awaySince).not.toBeNull();
    r.play(5);
    r.agree([0, 1]);
  });
});

describe('talking', () => {
  it('cleans, limits and labels chat, and passes on reactions and typing', () => {
    const r = room(2);
    r.T(1).say('  <img src=x>\u202e hi\n there  ');
    r.T(1).react(2);
    r.T(1).react(99);
    r.T(1).typing(true);
    r.run(500);
    expect(r.T(0).chat.at(-1)).toMatchObject({ pid: 'pid-1', name: 'P1', text: '<img src=x>  hi  there' });
    expect(r.seats[0]!.events.filter((e) => e.t === 'react')).toEqual([{ t: 'react', pid: 'pid-1', r: 2 }]);
    expect(r.seats[0]!.events).toContainEqual({ t: 'typing', pid: 'pid-1', on: true });
    for (let i = 0; i < 20; i++) r.T(1).say(`spam ${i}`);
    r.run(500);
    expect(r.T(0).chat.filter((c) => c.text.startsWith('spam')).length).toBeLessThanOrEqual(5);
    r.join(2);
    r.run(1000);
    expect(r.T(2).chat.some((c) => c.pid === 'pid-1')).toBe(true); // newcomers see what was said
  });
  it('ignores garbage', () => {
    const r = room(2);
    r.start();
    const junk = ['', '{', 'null', '[]', '{"t":1}', '{"t":"act"}', '{"t":"act","id":1e9,"a":{"t":"offer","to":"0","give":null},"key":""}', '{"t":"reveal"}', '{"t":"room"}', '{"t":"entry"}', '{"t":"sync"}', '{"t":"hello"}', '{"t":"profile"}', '{"t":"ahead"}'];
    const warn = console.warn;
    console.warn = () => {};
    for (const j of junk) for (const [a, b] of [[0, 1], [1, 0]] as const) r.seats[a]!.transport.send(r.seats[b]!.id, new TextEncoder().encode(j));
    r.run(1000);
    console.warn = warn;
    r.agree();
  });
});
