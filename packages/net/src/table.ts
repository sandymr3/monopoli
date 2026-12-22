/**
 * One person's end of a room: the host or a client, able to change from one to the other.
 *
 * The host puts everyone's actions in one numbered order. Every peer runs the same rules engine
 * on that order, checks each draw's proof, and compares digests, so the host decides *when*
 * things happen but can't decide *what* happens. There is nothing secret in the match, so any
 * peer can take over from its own copy when the host leaves.
 */
import {
  advance, apply, bytesToHex, combine, createMatch, deadline, decide, dropDeadline, hashHex, hashState, MIN_PLAYERS, needsDraw, newMind, prompt, REFEREE, RuleError, SecretChain, cleanRules, DEFAULT_RULES,
  type Action, type BotMind, type ChainHead, type GameEvent, type GameState, type Reveal, type Rules,
} from '@meridian/game';
import { cleanAction, decode, encode, isReveal, MOMENTARY, PROTOCOL_VERSION, type ChatLine, type Entry, type FeedItem, type Message, type RejectReason, type Sync } from './protocol.ts';
import { AVATARS, BOT_NAMES, cleanChat, cleanName, connected, firstFree, MAX_MEMBERS, playersIn, seatsLeft, successors, TOKENS, type Member, type RoomState } from './room.ts';
import { realScheduler, type Scheduler, type Transport } from './transport.ts';

/** How long everyone has to answer a draw. Their secrets are ready, so this is only the network. */
export const DRAW_MS = 1500;
const TICK_MS = 100;
const BEAT_MS = 2000;
/** A host (or a player) this quiet is taken to be gone. */
export const SILENCE_MS = 9000;
/** Each next successor waits this much longer, so they don't all take over at once. */
const RANK_MS = 3500;
/** Someone cut off from everybody waits this long before carrying on by themselves. */
const ALONE_MS = 45_000;
/** After taking over, wait this long for anyone who saw more of the match. */
const RECOVER_MS = 700;
const LOBBY_GRACE_MS = 30_000;
/** A gap this long between ticks means this device was asleep, not that players were slow. */
const SLEPT_MS = 5000;
/** Give the slowest connection a moment before the clock is enforced. */
const LATE_MS = 700;
const FEED_KEPT = 600;
const FEED_SENT = 200;
const CHAT_KEPT = 100;
export const REACTIONS = 11;

export type Role = 'joining' | 'host' | 'client' | 'rejected' | 'closed';

export interface Proof {
  n: number;
  seq: number;
  what: string;
  reveals: Reveal[];
  missing: string[];
  seed: string;
  /** Everyone's names at the time, by pid. */
  names: Record<string, string>;
}

export interface Saved {
  room: RoomState;
  sync: Sync;
  chat: ChatLine[];
  savedAt: number;
}

export type TableEvent =
  | { t: 'room' }
  | { t: 'role' }
  /** One step of the match: what happened, and the match after it. */
  | { t: 'step'; events: GameEvent[]; state: GameState; seq: number }
  /** The match was replaced: joined, caught up, or a new one. */
  | { t: 'sync' }
  | { t: 'chat'; line: ChatLine }
  | { t: 'react'; pid: string; r: number }
  | { t: 'typing'; pid: string; on: boolean }
  | { t: 'refused'; why: string }
  | { t: 'alert'; text: string };

export interface TableOptions {
  transport: Transport;
  code: string;
  build: string;
  pid: string;
  /** 32 random bytes in hex, kept by this tab: proves the seat is theirs and makes their dice secrets. */
  secret: string;
  name: string;
  avatar: number;
  token: number;
  clock?: Scheduler;
  create?: { rules?: Rules };
  /** A match this device kept: used if nobody in the room answers. */
  saved?: Saved;
  /** Joining a room this person made: if nobody is there any more (they reloaded the lobby), make it again. */
  orCreate?: { rules?: Rules };
  /** How long to look for a host before using `saved` or `orCreate` (or giving up). */
  joinMs?: number;
  /** How long the animations of these events take: bots and the clock wait for them. */
  pace?: (ev: readonly GameEvent[]) => number;
  botDelay?: number;
}

const digest = (s: string): string => hashHex(bytesToHex(new TextEncoder().encode(s)));

class Limiter {
  private readonly seen = new Map<string, number[]>();
  private readonly max: number;
  private readonly ms: number;
  constructor(max: number, ms: number) {
    this.max = max;
    this.ms = ms;
  }
  ok(who: string, now: number): boolean {
    const t = (this.seen.get(who) ?? []).filter((x) => now - x < this.ms);
    this.seen.set(who, t);
    if (t.length >= this.max) return false;
    t.push(now);
    return true;
  }
}

interface Pending {
  n: number;
  p: number;
  a: Action;
  from: { pid: string; id: number } | null;
  want: Set<string>;
  reveals: Map<string, Reveal>;
}

export class Table {
  role: Role;
  room: RoomState | null = null;
  state: GameState | null = null;
  seq = 0;
  feed: FeedItem[] = [];
  chat: ChatLine[] = [];
  proofs: Proof[] = [];
  reason: RejectReason | 'nobody' | null = null;
  readonly pid: string;

  private readonly o: TableOptions;
  private readonly t: Transport;
  private readonly clock: Scheduler;
  private readonly listeners = new Set<(e: TableEvent) => void>();
  private readonly auth: string;
  private readonly chain: SecretChain;
  private chains: Record<string, ChainHead> = {};
  private draws = 0;
  private hash = '';

  private joinSince: number;
  /** The match to carry on with if nobody in the room answers. */
  private fallback: Saved | undefined;
  private lastTick: number;
  private lastBeat: number;
  private lastHello = -Infinity;
  private lastAsk = -Infinity;
  /** Clock reading at match time 0 (host), or the best estimate of it (client). */
  private zero = 0;

  // Host
  private pending: Pending | null = null;
  private waiting: (() => void)[] = [];
  /** People who dropped out in the middle of the current draw. */
  private gaveUp: string[] = [];
  private recoverUntil = 0;
  private doubtUntil = 0;
  private beatAt = 0;
  private botAt = 0;
  private autoAt = 0;
  /** Until when the last step's animations run. */
  private busyUntil = 0;
  private readonly heard = new Map<string, number>();
  /** People who went quiet, by transport id: taken back if they speak again. */
  private readonly ghosts = new Map<string, string>();
  private readonly goneAt = new Map<string, number>();
  private readonly handled = new Map<string, number>();
  private readonly mind: BotMind = newMind();
  private readonly sayLimit = new Limiter(5, 6000);
  private readonly reactLimit = new Limiter(8, 6000);
  private readonly actLimit = new Limiter(40, 5000);
  private chatId = 0;

  // Client
  private actId = 0;
  private asked: Extract<Message, { t: 'draw' }> | null = null;
  private promise: Reveal | null = null;
  private readonly early = new Map<number, Entry>();
  private readonly warned = new Set<string>();

  constructor(o: TableOptions) {
    this.o = o;
    this.t = o.transport;
    this.clock = o.clock ?? realScheduler;
    this.fallback = o.saved;
    this.pid = o.pid;
    this.auth = digest(`${o.secret}|auth`);
    this.chain = new SecretChain(digest(`${o.secret}|chain|${o.code}`));
    this.joinSince = this.lastTick = this.lastBeat = this.clock.now();
    this.t.onMessage((from, data) => {
      const m = decode(data);
      if (!m || this.role === 'closed') return;
      try {
        this.receive(from, m);
      } catch (e) {
        // A malformed message from someone else must never break this player's game.
        console.warn('ignored a bad message', m.t, e);
      }
    });
    this.t.onPeerJoin((p) => {
      if (this.role === 'joining') this.hello(p);
      else if (this.role === 'host') this.greet(p);
    });
    this.t.onPeerLeave((p) => this.lost(p));
    if (o.create) {
      this.role = 'host';
      this.open(o.create.rules);
    } else {
      this.role = 'joining';
      for (const p of this.t.peers()) this.hello(p);
    }
    this.clock.after(TICK_MS, this.tick);
  }

  private open(rules: Rules = DEFAULT_RULES): void {
    const { o } = this;
    this.room = { code: o.code, term: 1, host: this.t.selfId, phase: 'lobby', locked: false, nextOrder: 0, rules: cleanRules(rules), match: 0, kicked: [], members: [] };
    this.admit(this.t.selfId, this.pid, hashHex(this.auth), o.name, o.avatar, o.token, this.chain.commitment);
  }

  // --- For the screens --------------------------------------------------------------------------

  on(l: (e: TableEvent) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  get isHost(): boolean {
    return this.role === 'host';
  }
  get me(): Member | null {
    return this.room?.members.find((m) => m.pid === this.pid) ?? null;
  }
  /** This person's seat in the match, or null when watching. */
  get seat(): number | null {
    const i = this.state?.players.findIndex((p) => p.pid === this.pid) ?? -1;
    return i < 0 ? null : i;
  }
  /** Match time now, in ms (an estimate on clients). */
  now(): number {
    return this.state ? Math.max(this.state.now, Math.round(this.clock.now() - this.zero)) : 0;
  }
  /** The host has gone quiet and nobody has taken over yet. */
  get hostQuiet(): boolean {
    return this.role === 'client' && this.clock.now() - this.lastBeat > BEAT_MS * 2.2;
  }
  snapshot(): Saved | null {
    return this.room && this.state ? { room: this.room, sync: this.makeSync(), chat: this.chat, savedAt: Date.now() } : null;
  }

  act(a: Action): void {
    if (this.seat === null || !this.state) return;
    const id = ++this.actId;
    if (this.role === 'host') this.hostAct(this.pid, id, a, this.state.promptKey);
    else if (this.role === 'client') this.toHost({ t: 'act', id, a, key: this.state.promptKey });
  }
  say(text: string): void {
    const s = cleanChat(text);
    if (!s) return;
    if (this.role === 'host') this.hostSay(this.pid, s);
    else this.toHost({ t: 'say', text: s });
  }
  react(r: number): void {
    if (this.role === 'host') this.hostReact(this.pid, r);
    else this.toHost({ t: 'react', r });
  }
  typing(on: boolean): void {
    if (this.role === 'host') this.hostTyping(this.pid, on);
    else this.toHost({ t: 'typing', on });
  }
  setProfile(name: string, avatar: number, token: number): void {
    if (this.role === 'host') this.hostProfile(this.pid, name, avatar, token);
    else this.toHost({ t: 'profile', name, avatar, token });
  }
  setPlaying(play: boolean): void {
    if (this.role === 'host') this.hostSeat(this.pid, play);
    else this.toHost({ t: 'seat', play });
  }
  leave(): void {
    if (this.role === 'closed') return;
    if (this.role === 'host') {
      const next = this.room && successors(this.room)[0];
      if (next) this.handOver(next);
    }
    this.broadcast({ t: 'bye' });
    this.role = 'closed';
    this.emit({ t: 'role' });
    this.listeners.clear();
    // Let the goodbye out before the connection closes.
    this.clock.after(150, () => this.t.close());
  }

  // --- For the host only ------------------------------------------------------------------------

  setRules(rules: Rules): void {
    if (this.role !== 'host' || this.room!.phase !== 'lobby') return;
    this.room!.rules = cleanRules(rules);
    this.shareRoom();
  }
  setLocked(on: boolean): void {
    if (this.role !== 'host') return;
    this.room!.locked = on;
    this.shareRoom();
  }
  addBot(): void {
    const r = this.room!;
    if (this.role !== 'host' || r.phase !== 'lobby' || seatsLeft(r) < 1) return;
    const name = BOT_NAMES.find((n) => !r.members.some((m) => m.name === n)) ?? 'Bot';
    r.members.push({ ...this.looks(-1, r.nextOrder * 5 + 3), pid: `bot-${r.nextOrder}`, name, peer: null, bot: true, spectator: false, order: r.nextOrder++, auth: '', commit: '' });
    this.shareRoom();
  }
  remove(pid: string): void {
    const r = this.room!;
    const m = r.members.find((x) => x.pid === pid);
    if (this.role !== 'host' || !m || pid === this.pid || (r.phase === 'playing' && !m.spectator)) return;
    r.members = r.members.filter((x) => x !== m);
    if (!m.bot) {
      r.kicked = [...r.kicked, pid].slice(-50);
      if (m.peer) this.send(m.peer, { t: 'reject', reason: 'kicked' });
      this.notice(`${m.name} was removed from the room.`);
    }
    this.shareRoom();
  }
  assignToken(pid: string, token: number): void {
    const m = this.room?.members.find((x) => x.pid === pid);
    if (this.role !== 'host' || !m || this.room!.phase !== 'lobby' || token < 0 || token >= TOKENS) return;
    const other = playersIn(this.room!).find((x) => x.token === token && x !== m);
    if (other) other.token = m.token; // swap, so tokens stay different
    m.token = token;
    this.shareRoom();
  }
  makeHost(pid: string): void {
    const m = this.room?.members.find((x) => x.pid === pid);
    if (this.role !== 'host' || !m?.peer || pid === this.pid || this.pending) return;
    this.handOver(m);
    this.role = 'client';
    this.lastBeat = this.clock.now();
    this.emit({ t: 'role' });
    this.emit({ t: 'room' });
  }
  start(): void {
    const r = this.room;
    if (this.role !== 'host' || !r || r.phase !== 'lobby') return;
    const players = playersIn(r).filter((m) => m.bot || m.peer);
    if (players.length < MIN_PLAYERS) return this.emit({ t: 'refused', why: 'You need at least two players.' });
    r.members = r.members.filter((m) => m.spectator || players.includes(m));
    r.phase = 'playing';
    r.match++;
    this.state = createMatch(r.rules, players);
    this.seq = 0;
    this.feed = [];
    this.proofs = [];
    this.hash = hashState(this.state);
    this.zero = this.clock.now();
    this.busyUntil = 0;
    this.shareRoom();
    for (const m of connected(r)) if (m.pid !== this.pid) this.sendSync(m.peer!);
    this.emit({ t: 'sync' });
    this.hostRun(REFEREE, { t: 'begin' }, null);
  }
  toLobby(): void {
    if (this.role !== 'host' || this.room!.phase !== 'playing') return;
    this.pending = null;
    this.waiting = [];
    this.room!.phase = 'lobby';
    this.state = null;
    for (const m of this.room!.members) {
      if (!m.bot && !m.peer) this.goneAt.set(m.pid, this.clock.now());
      // People who came to watch can play the next one.
      else if (m.spectator && seatsLeft(this.room!) > 0) {
        m.token = this.looks(m.token, 0).token;
        m.spectator = false;
      }
    }
    this.shareRoom();
    this.emit({ t: 'sync' });
  }

  // --- Sending ----------------------------------------------------------------------------------

  private emit(e: TableEvent): void {
    for (const l of [...this.listeners]) l(e);
  }
  private send(to: string, m: Message): void {
    this.t.send(to, encode(m));
  }
  private toHost(m: Message): void {
    if (this.room && this.role === 'client') this.send(this.room.host, m);
  }
  /** To everyone the transport can reach: people still joining ignore what isn't for them. */
  private broadcast(m: Message): void {
    const data = encode(m);
    for (const p of this.t.peers()) this.t.send(p, data);
  }
  private toMembers(m: Message): void {
    const data = encode(m);
    for (const x of connected(this.room!)) if (x.peer !== this.t.selfId) this.t.send(x.peer!, data);
  }
  private shareRoom(): void {
    this.toMembers(this.roomMessage());
    this.emit({ t: 'room' });
  }
  private roomMessage(): Message {
    return { t: 'room', room: this.room!, seq: this.seq, backing: this.backing() };
  }
  /** How many people this host is really in touch with: decides which of two hosts stays. */
  private backing(): number {
    return this.clock.now() < this.doubtUntil ? 0 : connected(this.room!).length;
  }
  private hello(to: string): void {
    this.send(to, { t: 'hello', v: PROTOCOL_VERSION, build: this.o.build, pid: this.pid, auth: this.auth, name: this.o.name, avatar: this.o.avatar, token: this.o.token, commit: this.chain.commitment });
  }
  private ask(): void {
    const now = this.clock.now();
    if (now - this.lastAsk < 800) return;
    this.lastAsk = now;
    this.toHost({ t: 'ask' });
  }
  private makeSync(): Sync {
    return { match: this.room!.match, seq: this.seq, state: this.state!, draws: this.draws, chains: this.chains, feed: this.feed.slice(-FEED_SENT) };
  }
  private sendSync(to: string): void {
    this.send(to, { t: 'sync', term: this.room!.term, sync: this.state ? this.makeSync() : null, chat: this.chat.slice(-50), now: this.now() });
  }

  // --- The clock --------------------------------------------------------------------------------

  private readonly tick = (): void => {
    if (this.role === 'closed' || this.role === 'rejected') return;
    const now = this.clock.now();
    const gap = now - this.lastTick;
    this.lastTick = now;
    if (gap > SLEPT_MS) {
      this.zero += gap; // nobody's time runs while the host's device sleeps
      this.lastBeat = Math.max(this.lastBeat, now - SILENCE_MS + 3000);
      this.doubtUntil = now + 4000;
      for (const p of this.heard.keys()) this.heard.set(p, now);
    }
    if (this.role === 'joining') this.joinTick(now);
    else if (this.role === 'client') this.clientTick(now);
    else this.hostTick(now);
    this.clock.after(TICK_MS, this.tick);
  };

  private joinTick(now: number): void {
    if (now - this.lastHello > 2000) {
      this.lastHello = now;
      for (const p of this.t.peers()) this.hello(p);
    }
    if (now - this.joinSince < (this.o.joinMs ?? 20_000)) return;
    if (this.fallback) return this.resume(this.fallback);
    if (this.o.orCreate) {
      this.role = 'host';
      this.open(this.o.orCreate.rules);
      this.emit({ t: 'role' });
      this.emit({ t: 'room' });
      return;
    }
    this.reject('nobody');
  }

  private clientTick(now: number): void {
    const r = this.room!;
    const line = successors(r).filter((m) => m.pid === this.pid || this.t.peers().includes(m.peer!));
    const rank = line.findIndex((m) => m.pid === this.pid);
    // Cut off from a room where others were still playing: it's this device that is offline.
    const alone = line.length === 1 && successors(r).length > 1;
    const patience = alone ? ALONE_MS : SILENCE_MS + rank * RANK_MS;
    if (rank >= 0 && now - this.lastBeat > patience) this.takeOver();
  }

  private hostTick(now: number): void {
    if (now >= this.beatAt) {
      this.beatAt = now + BEAT_MS;
      this.broadcast({ t: 'beat', term: this.room!.term, seq: this.seq, hash: this.hash, now: this.now() });
    }
    for (const m of connected(this.room!)) {
      if (m.peer === this.t.selfId) continue;
      const last = this.heard.get(m.peer!);
      if (last === undefined) this.heard.set(m.peer!, now);
      else if (now - last > SILENCE_MS) this.lost(m.peer!);
    }
    if (this.room!.phase === 'lobby') {
      for (const [pid, at] of this.goneAt) {
        if (now - at < LOBBY_GRACE_MS) continue;
        this.goneAt.delete(pid);
        this.room!.members = this.room!.members.filter((m) => m.pid !== pid || m.peer);
        this.shareRoom();
      }
      return;
    }
    if (this.state && !this.pending && now >= this.recoverUntil && now >= this.doubtUntil) this.referee(now);
  }

  /** The host's duties during a match: who is away, whose time is up, and the bots. */
  private referee(now: number): void {
    const s = this.state!;
    if (s.over) return;
    if (!s.begun) return this.hostRun(REFEREE, { t: 'begin' }, null);
    for (const p of s.players) {
      if (p.bot || p.out) continue;
      const away = !this.room!.members.some((m) => m.pid === p.pid && m.peer);
      if (away !== (p.awaySince !== null)) return this.hostRun(REFEREE, { t: 'away', who: p.id, away }, null);
    }
    const q = prompt(s);
    const at = this.now();
    if (s.rules.dropRule === 'forfeit') {
      const gone = s.players.find((p) => !p.out && p.awaySince !== null && at >= dropDeadline(s, p.id)!);
      if (gone) return this.hostRun(REFEREE, { t: 'forfeit', who: gone.id }, null);
    }
    const botPlays = (p: number): boolean => {
      const who = s.players[p]!;
      return !who.out && (who.bot || (s.rules.dropRule === 'bot' && who.awaySince !== null && at >= dropDeadline(s, p)!));
    };
    const d = deadline(s);
    const skip = q.p !== null && s.rules.dropRule === 'skip' && s.players[q.p]!.awaySince !== null && at >= dropDeadline(s, q.p)!;
    if (((d !== null && at >= d + LATE_MS) || skip) && now >= this.busyUntil) return this.hostRun(REFEREE, { t: 'timeout' }, null);
    if (now >= this.botAt) {
      const start = s.turn.n % s.players.length;
      const seats = s.players.map((_, i) => (i + start) % s.players.length).filter(botPlays);
      for (const p of seats) {
        const a = decide(s, p, this.mind);
        if (a) return this.hostRun(p, a, null);
      }
    }
    if (s.rules.autoRoll && q.k === 'roll' && !s.players[q.p]!.jailed && !botPlays(q.p) && now >= this.autoAt) this.hostRun(q.p, { t: 'roll' }, null);
  }

  // --- Host: running the match ------------------------------------------------------------------

  private hostAct(pid: string, id: number, raw: unknown, key: string): void {
    const refuse = (why: string) => (pid === this.pid ? this.emit({ t: 'refused', why }) : this.sendTo(pid, { t: 'refuse', id, why }));
    if (pid !== this.pid) {
      // Each action counts once, however often it arrives.
      if (id <= (this.handled.get(pid) ?? 0)) return;
      this.handled.set(pid, id);
      if (!this.actLimit.ok(pid, this.clock.now())) return refuse('Slow down a little.');
    }
    const go = (): void => {
      const s = this.state;
      const p = s?.players.findIndex((x) => x.pid === pid) ?? -1;
      const a = cleanAction(raw);
      if (!s || p < 0 || !a) return refuse('You can\u2019t do that now.');
      if (MOMENTARY.has(a.t) && key !== s.promptKey) return refuse('The match has already moved on.');
      this.hostRun(p, a, { pid, id });
    };
    if (this.pending || this.clock.now() < this.recoverUntil) this.waiting.push(go);
    else go();
  }

  /** Runs one action: at once, or after a draw when it needs dice or cards. */
  private hostRun(p: number, a: Action, from: Pending['from']): void {
    const s = this.state!;
    if (this.pending) return;
    if (!needsDraw(s, a)) return this.commit(p, a, from);
    try {
      apply(s, p, a, this.now(), '00'.repeat(32)); // is it allowed at all?
    } catch (e) {
      return this.refused(e, from);
    }
    const own = this.chains[this.pid]!;
    const n = this.draws + 1;
    const host: Reveal = { pid: this.pid, k: own.used + 1, value: this.chain.reveal(own.used + 1) ?? '' };
    const k: Record<string, number> = {};
    const want = new Set<string>();
    for (const m of connected(this.room!)) {
      if (m.pid === this.pid || !this.chains[m.pid]) continue;
      k[m.pid] = this.chains[m.pid]!.used + 1;
      want.add(m.pid);
    }
    const pending: Pending = { n, p, a, from, want, reveals: new Map([[this.pid, host]]) };
    this.pending = pending;
    this.toMembers({ t: 'draw', term: this.room!.term, n, host, k });
    if (want.size === 0) return this.finishDraw(pending);
    this.clock.after(DRAW_MS, () => this.pending === pending && this.role === 'host' && this.finishDraw(pending));
  }

  private onReveal(pid: string, m: Extract<Message, { t: 'reveal' }>): void {
    const d = this.pending;
    if (!d || m.n !== d.n || !d.want.has(pid) || d.reveals.has(pid)) return;
    if (m.k !== this.chains[pid]!.used + 1 || !advance(this.chains[pid]!, m.value, m.k)) return;
    d.reveals.set(pid, { pid, k: m.k, value: m.value });
    if (d.reveals.size === d.want.size + 1) this.finishDraw(d);
  }

  private finishDraw(d: Pending): void {
    this.pending = null;
    this.commit(d.p, d.a, d.from, { n: d.n, reveals: [...d.reveals.values()], missing: [...d.want, ...this.gaveUp.splice(0)].filter((x) => !d.reveals.has(x)) });
    const next = this.waiting.splice(0);
    for (const f of next) f(); // each queues itself again if another draw has begun
  }

  private commit(p: number, a: Action, from: Pending['from'], draw?: Entry['draw']): void {
    const at = this.now();
    try {
      const r = apply(this.state!, p, a, at, draw && combine(draw.n, draw.reveals));
      const e: Entry = { seq: this.seq + 1, p, a, at, ...(draw && { draw }), hash: hashState(r.state) };
      this.toMembers({ t: 'entry', term: this.room!.term, e });
      this.record(e, r.state, r.events);
    } catch (e) {
      this.refused(e, from);
    }
  }
  private refused(e: unknown, from: Pending['from']): void {
    if (!(e instanceof RuleError)) console.error(e);
    const why = e instanceof RuleError ? e.message : 'Something went wrong. Try again.';
    if (from?.pid === this.pid) this.emit({ t: 'refused', why });
    else if (from) this.sendTo(from.pid, { t: 'refuse', id: from.id, why });
    else this.botAt = this.clock.now() + 1000; // a bot's idea that no longer fits: think again
  }
  private sendTo(pid: string, m: Message): void {
    const peer = this.room?.members.find((x) => x.pid === pid)?.peer;
    if (peer) this.send(peer, m);
  }

  /** Everyone: takes a checked step into this copy of the match. */
  private record(e: Entry, state: GameState, events: GameEvent[]): void {
    this.state = state;
    this.seq = e.seq;
    this.hash = e.hash;
    if (e.draw) {
      this.draws = e.draw.n;
      for (const r of e.draw.reveals) this.chains[r.pid] = { link: r.value, used: r.k };
      const who = e.p >= 0 ? state.players[e.p]!.name : null;
      this.proofs = [...this.proofs, {
        n: e.draw.n, seq: e.seq, what: who ? `${who}\u2019s roll` : e.a.t === 'begin' ? 'Turn order' : 'Timed roll', reveals: e.draw.reveals, missing: e.draw.missing, seed: combine(e.draw.n, e.draw.reveals),
        names: Object.fromEntries(this.room!.members.map((m) => [m.pid, m.name])),
      }].slice(-40);
    }
    this.feed.push(...events.map((x) => ({ seq: e.seq, at: e.at, e: x })));
    if (this.feed.length > FEED_KEPT) this.feed.splice(0, this.feed.length - FEED_KEPT);
    if (this.role === 'host') {
      const now = this.clock.now();
      this.busyUntil = Math.max(now, this.busyUntil) + (this.o.pace?.(events) ?? 0);
      const think = this.o.botDelay ?? 900;
      this.botAt = this.busyUntil + think * (0.7 + Math.random() * 0.9);
      this.autoAt = this.busyUntil + (this.o.botDelay ?? 1200);
    }
    this.emit({ t: 'step', events, state, seq: e.seq });
  }

  // --- Client: checking the host's work -----------------------------------------------------------

  private onEntry(e: Entry): void {
    if (!this.state || !Number.isInteger(e?.seq) || e.seq <= this.seq) return;
    if (e.seq > this.seq + 1) {
      if (this.early.size < 100) this.early.set(e.seq, e);
      return this.ask();
    }
    const wrong = this.check(e);
    if (wrong) {
      this.warn(wrong);
      this.early.clear();
      return this.ask();
    }
    const next = this.early.get(this.seq + 1);
    if (next) {
      this.early.delete(next.seq);
      this.onEntry(next);
    }
    this.answer();
  }

  /** Runs a step for ourselves. Returns what is wrong with it, or null once it is recorded. */
  private check(e: Entry): string | null {
    const s = this.state!;
    let seed: string | undefined;
    if (needsDraw(s, e.a)) {
      const d = e.draw;
      if (!d || d.n !== this.draws + 1 || !Array.isArray(d.reveals) || !d.reveals.every(isReveal) || d.reveals.length === 0) return 'A roll arrived without its proof.';
      if (new Set(d.reveals.map((r) => r.pid)).size !== d.reveals.length) return 'A roll\u2019s proof was invalid.';
      for (const r of d.reveals) if (!this.chains[r.pid] || !advance(this.chains[r.pid]!, r.value, r.k)) return 'A roll\u2019s proof was invalid.';
      if (this.promise && this.asked?.n === d.n && !d.reveals.some((r) => r.value === this.promise!.value)) return 'The host changed its part of a roll.';
      seed = combine(d.n, d.reveals);
    }
    try {
      const r = apply(s, e.p, e.a, e.at, seed);
      if (hashState(r.state) !== e.hash) return 'Your copy of the match and the host\u2019s didn\u2019t agree.';
      this.record(e, r.state, r.events);
      return null;
    } catch {
      return 'The host sent a move that isn\u2019t allowed.';
    }
  }

  private warn(text: string): void {
    if (this.warned.has(text)) return;
    this.warned.add(text);
    this.emit({ t: 'alert', text: `${text} The match was checked again with the host.` });
  }

  /** Gives our part of a draw, but only the very next one and only after the host has given its own. */
  private answer(): void {
    const d = this.asked;
    const mine = this.chains[this.pid];
    if (!d || !mine || d.n !== this.draws + 1 || this.promise) return;
    if (!isReveal(d.host) || !this.chains[d.host.pid] || !advance(this.chains[d.host.pid]!, d.host.value, d.host.k)) return;
    if (d.k[this.pid] !== mine.used + 1) return;
    const value = this.chain.reveal(mine.used + 1);
    if (!value) return;
    this.promise = d.host;
    this.toHost({ t: 'reveal', n: d.n, k: mine.used + 1, value });
  }

  private adopt(y: Sync): void {
    this.state = y.state;
    this.seq = y.seq;
    this.draws = y.draws;
    this.chains = y.chains;
    this.feed = y.feed;
    this.hash = hashState(y.state);
    this.early.clear();
  }

  // --- Host: who is here ------------------------------------------------------------------------

  /** An avatar and token that nobody else has, as close to the wish as possible. */
  private looks(token: number, avatar: number): { token: number; avatar: number } {
    return {
      token: firstFree(playersIn(this.room!).map((m) => m.token), TOKENS, token),
      avatar: firstFree(this.room!.members.map((m) => m.avatar), AVATARS, avatar % AVATARS),
    };
  }
  private admit(peer: string, pid: string, auth: string, name: unknown, avatar: unknown, token: unknown, commit: string): void {
    const r = this.room!;
    let nice = cleanName(name);
    for (let i = 2; r.members.some((m) => m.name.toLowerCase() === nice.toLowerCase()); i++) nice = `${cleanName(name).slice(0, 13)} ${i}`;
    r.members.push({ pid, name: nice, ...this.looks(Number(token) | 0, Math.abs(Number(avatar) | 0)), peer, bot: false, spectator: r.phase === 'playing' || seatsLeft(r) < 1, order: r.nextOrder++, auth, commit });
    this.chains[pid] ??= { link: commit, used: 0 }; // someone returning goes on from where their chain was
  }

  private onHello(from: string, m: Extract<Message, { t: 'hello' }>): void {
    const r = this.room!;
    const no = (reason: RejectReason) => this.send(from, { t: 'reject', reason });
    if (m.v !== PROTOCOL_VERSION || m.build !== this.o.build) return no('version');
    if (typeof m.pid !== 'string' || typeof m.auth !== 'string' || !/^[0-9a-f]{64}$/.test(m.auth) || !/^[0-9a-f]{64}$/.test(m.commit) || m.pid.length > 64 || m.pid.startsWith('bot-')) return;
    if (r.kicked.includes(m.pid)) return no('kicked');
    const known = r.members.find((x) => x.pid === m.pid);
    if (known) {
      if (known.auth !== hashHex(m.auth)) return no('taken');
      const back = known.peer !== from;
      known.peer = from;
      this.goneAt.delete(m.pid);
      this.handled.delete(m.pid); // a reloaded page counts its actions from 1 again
      if (back) this.notice(`${known.name} is back.`);
    } else {
      if (r.locked) return no('locked');
      if (r.members.filter((x) => !x.bot).length >= MAX_MEMBERS) return no('full');
      this.admit(from, m.pid, hashHex(m.auth), m.name, m.avatar, m.token, m.commit);
      this.notice(`${r.members.at(-1)!.name} joined.`);
    }
    this.heard.set(from, this.clock.now());
    this.ghosts.delete(from);
    this.shareRoom();
    this.sendSync(from);
  }

  private greet(peer: string): void {
    const pid = this.ghosts.get(peer);
    const m = this.room!.members.find((x) => x.pid === pid && !x.peer);
    if (!m) return;
    this.ghosts.delete(peer);
    this.goneAt.delete(m.pid);
    m.peer = peer;
    this.heard.set(peer, this.clock.now());
    this.notice(`${m.name} is back.`);
    this.shareRoom();
    this.sendSync(peer);
  }

  private lost(peer: string, said = false): void {
    const r = this.room;
    if (!r) return;
    if (this.role === 'client') {
      // Known to be gone, so don't wait out the whole silence.
      if (peer === r.host) this.lastBeat = Math.min(this.lastBeat, this.clock.now() - SILENCE_MS + (said ? 200 : 1500));
      return;
    }
    if (this.role !== 'host') return;
    this.heard.delete(peer);
    const m = r.members.find((x) => x.peer === peer);
    if (!m) return;
    m.peer = null;
    if (said && (r.phase === 'lobby' || m.spectator)) {
      r.members = r.members.filter((x) => x !== m);
      this.notice(`${m.name} left.`);
    } else {
      if (!said) this.ghosts.set(peer, m.pid);
      this.goneAt.set(m.pid, this.clock.now());
      this.notice(said ? `${m.name} left the table.` : `${m.name} lost connection.`);
    }
    const d = this.pending;
    if (d && !d.reveals.has(m.pid) && d.want.delete(m.pid)) {
      this.gaveUp.push(m.pid);
      if (d.reveals.size === d.want.size + 1) this.finishDraw(d);
    }
    this.shareRoom();
  }

  // --- Changing host ----------------------------------------------------------------------------

  private handOver(to: Member): void {
    this.room!.term++;
    this.room!.host = to.peer!;
    this.toMembers(this.roomMessage());
  }

  private becomeHost(): void {
    const now = this.clock.now();
    this.zero = now - this.now();
    this.role = 'host';
    this.pending = null;
    this.waiting = [];
    this.asked = this.promise = null;
    this.beatAt = 0;
    this.botAt = this.autoAt = now + 1500;
    this.chatId = Math.max(0, ...this.chat.map((c) => c.id));
    this.heard.clear();
    this.handled.clear();
    this.recoverUntil = connected(this.room!).length > 1 ? now + RECOVER_MS : 0;
    if (this.recoverUntil) this.clock.after(RECOVER_MS + 1, () => this.role === 'host' && !this.pending && this.waiting.splice(0).forEach((f) => f()));
    this.emit({ t: 'role' });
  }

  private takeOver(): void {
    const r = this.room!;
    const old = r.members.find((m) => m.peer === r.host);
    if (old) {
      old.peer = null;
      this.ghosts.set(r.host, old.pid);
      this.goneAt.set(old.pid, this.clock.now());
    }
    r.term++;
    r.host = this.t.selfId;
    this.becomeHost();
    this.notice(`${this.me!.name} is now the host.`);
    this.shareRoom();
  }

  /** Nobody is in the room: carry on from the copy this device kept. */
  private resume(saved: Saved): void {
    const r = structuredClone(saved.room);
    for (const m of r.members) m.peer = null;
    const me = r.members.find((m) => m.pid === this.pid);
    if (!me) return this.reject('nobody');
    me.peer = this.t.selfId;
    r.term++;
    r.host = this.t.selfId;
    this.room = r;
    this.chat = saved.chat;
    this.adopt(structuredClone(saved.sync));
    this.zero = this.clock.now() - this.state!.now;
    this.becomeHost();
    this.emit({ t: 'sync' });
    this.emit({ t: 'room' });
  }

  /** Two hosts have met (a network split healed). Both work out the same winner. */
  private rival(from: string, m: Extract<Message, { t: 'room' }>): void {
    const order = m.room.members.find((x) => x.peer === from)?.order ?? 0;
    const win = this.backing() - m.backing || this.seq - m.seq || order - this.me!.order;
    if (win > 0) {
      this.room!.term = Math.max(this.room!.term, m.room.term) + 1;
      this.broadcast(this.roomMessage());
      return;
    }
    this.send(from, this.roomMessage()); // so the other host knows it has won, and says so to everyone
    this.pending = null;
    this.waiting = [];
    this.fallback = this.snapshot() ?? undefined;
    this.role = 'joining';
    this.joinSince = this.clock.now();
    this.lastHello = this.joinSince;
    this.hello(from);
    this.emit({ t: 'role' });
  }

  // --- Host: talking ----------------------------------------------------------------------------

  private addLine(pid: string | null, text: string): void {
    const m = this.room!.members.find((x) => x.pid === pid);
    const line: ChatLine = { id: ++this.chatId, pid, name: m?.name ?? '', avatar: m?.avatar ?? 0, text, at: Date.now() };
    this.toMembers({ t: 'chat', line });
    this.keepLine(line);
  }
  private keepLine(line: ChatLine): void {
    this.chat = [...this.chat, line].slice(-CHAT_KEPT);
    this.emit({ t: 'chat', line });
  }
  private notice(text: string): void {
    this.addLine(null, text);
  }
  private hostSay(pid: string, text: unknown): void {
    const s = cleanChat(text);
    if (!s) return;
    if (this.sayLimit.ok(pid, this.clock.now())) this.addLine(pid, s);
    else if (pid === this.pid) this.emit({ t: 'refused', why: 'You\u2019re sending messages too quickly.' });
    else this.sendTo(pid, { t: 'refuse', id: 0, why: 'You\u2019re sending messages too quickly.' });
  }
  private hostReact(pid: string, r: number): void {
    if (!Number.isInteger(r) || r < 0 || r >= REACTIONS || !this.reactLimit.ok(pid, this.clock.now())) return;
    this.toMembers({ t: 'reacted', pid, r });
    this.emit({ t: 'react', pid, r });
  }
  private hostTyping(pid: string, on: boolean): void {
    this.toMembers({ t: 'typed', pid, on: on === true });
    this.emit({ t: 'typing', pid, on: on === true });
  }
  private hostProfile(pid: string, name: unknown, avatar: unknown, token: unknown): void {
    const r = this.room!;
    const m = r.members.find((x) => x.pid === pid);
    if (!m || r.phase !== 'lobby') return;
    const others = r.members.filter((x) => x !== m);
    const nice = cleanName(name);
    if (!others.some((x) => x.name.toLowerCase() === nice.toLowerCase())) m.name = nice;
    m.avatar = firstFree([], AVATARS, Number(avatar));
    // First come, first served: a token someone else has is refused.
    m.token = firstFree(others.filter((x) => !x.spectator).map((x) => x.token), TOKENS, others.some((x) => !x.spectator && x.token === Number(token)) ? m.token : Number(token));
    this.shareRoom();
  }
  private hostSeat(pid: string, play: boolean): void {
    const r = this.room!;
    const m = r.members.find((x) => x.pid === pid);
    if (!m || r.phase !== 'lobby' || m.spectator === !play || (play && seatsLeft(r) < 1)) return;
    if (play) m.token = this.looks(m.token, 0).token;
    m.spectator = !play;
    this.shareRoom();
  }

  private reject(reason: RejectReason | 'nobody'): void {
    this.role = 'rejected';
    this.reason = reason;
    this.emit({ t: 'role' });
    this.t.close();
  }

  // --- Receiving --------------------------------------------------------------------------------

  private receive(from: string, m: Message): void {
    if (this.role === 'host') return this.hostReceive(from, m);
    const now = this.clock.now();
    if (this.role === 'joining') {
      if (m.t === 'reject') this.reject(m.reason);
      else if (m.t === 'room' && m.room.host === from && m.room.members.some((x) => x.pid === this.pid && x.peer === this.t.selfId)) {
        this.room = m.room;
        this.role = 'client';
        this.lastBeat = now;
        this.state = null;
        this.emit({ t: 'role' });
        this.emit({ t: 'room' });
      }
      return;
    }
    const r = this.room!;
    if (m.t === 'bye') return this.lost(from, true);
    // A room message may come from a new host; everything else only from the current one.
    if (m.t === 'room' ? m.room.term < r.term || (m.room.term === r.term && from !== r.host) : from !== r.host && !(m.t === 'beat' && m.term > r.term)) return;
    if (from === r.host) this.lastBeat = now;
    switch (m.t) {
      case 'room': {
        const changed = m.room.host !== r.host;
        const newMatch = m.room.match !== r.match || m.room.phase !== r.phase;
        this.room = m.room;
        this.lastBeat = now;
        for (const x of m.room.members) if (x.commit && !this.chains[x.pid]) this.chains[x.pid] = { link: x.commit, used: 0 };
        if (newMatch) {
          this.state = null;
          this.seq = 0;
          this.early.clear();
          this.asked = this.promise = null;
          this.proofs = [];
          this.feed = [];
          this.emit({ t: 'sync' });
        }
        if (m.room.host === this.t.selfId) {
          this.becomeHost();
          this.shareRoom();
          return;
        }
        if (changed) {
          this.asked = this.promise = null;
          if (this.state && this.seq > m.seq) this.send(from, { t: 'ahead', sync: this.makeSync() });
          else this.ask();
        }
        if (!m.room.members.some((x) => x.pid === this.pid && x.peer === this.t.selfId)) this.hello(from);
        this.emit({ t: 'room' });
        return;
      }
      case 'sync':
        if (m.term !== r.term) return;
        this.chat = m.chat;
        this.zero = now - m.now;
        if (m.sync && m.sync.match === r.match && (!this.state || m.sync.seq >= this.seq)) {
          this.adopt(m.sync);
          this.emit({ t: 'sync' });
          this.answer();
        }
        this.emit({ t: 'room' });
        return;
      case 'beat':
        if (m.term > r.term) return this.hello(from); // we missed a change of host
        this.toHost({ t: 'alive' });
        this.zero = now - m.now;
        if (!this.state ? r.phase === 'playing' : m.seq > this.seq) this.ask();
        else if (this.state && m.seq === this.seq && m.hash !== this.hash) {
          this.warn('Your copy of the match and the host\u2019s didn\u2019t agree.');
          this.ask();
        }
        return;
      case 'entry':
        if (m.term === r.term) this.onEntry(m.e);
        return;
      case 'draw':
        if (m.term !== r.term || (this.asked && m.n < this.asked.n)) return;
        if (this.asked?.n !== m.n) this.promise = null;
        this.asked = m;
        return this.answer();
      case 'refuse':
        return this.emit({ t: 'refused', why: String(m.why).slice(0, 200) });
      case 'chat':
        return this.keepLine({ ...m.line, text: cleanChat(m.line.text) });
      case 'reacted':
        return this.emit({ t: 'react', pid: m.pid, r: m.r });
      case 'typed':
        return this.emit({ t: 'typing', pid: m.pid, on: m.on });
      case 'reject':
        // Once in, only being removed counts: other refusals are for people at the door.
        if (m.reason === 'kicked') this.reject(m.reason);
        return;
      default:
    }
  }

  private hostReceive(from: string, m: Message): void {
    const r = this.room!;
    if (m.t === 'hello') return this.onHello(from, m);
    // Another host: one of the two must step down.
    if (m.t === 'beat') {
      this.send(from, this.roomMessage());
      return;
    }
    if (m.t === 'room') {
      if (m.room.code !== r.code || m.room.host !== from) return;
      return this.rival(from, m);
    }
    if (this.ghosts.has(from)) this.greet(from);
    const who = r.members.find((x) => x.peer === from);
    if (!who) return;
    this.heard.set(from, this.clock.now());
    // Who it is comes from the connection, never from the message.
    switch (m.t) {
      case 'act': return this.hostAct(who.pid, m.id, m.a, m.key);
      case 'reveal': return this.onReveal(who.pid, m);
      case 'ask': return this.sendSync(from);
      case 'ahead':
        if (this.clock.now() < this.recoverUntil && m.sync.match === r.match && m.sync.seq > this.seq) {
          this.adopt(m.sync);
          this.zero = this.clock.now() - this.state!.now;
          this.emit({ t: 'sync' });
          for (const x of connected(r)) if (x.peer !== this.t.selfId) this.sendSync(x.peer!);
        }
        return;
      case 'say': return this.hostSay(who.pid, m.text);
      case 'react': return this.hostReact(who.pid, m.r);
      case 'typing': return this.hostTyping(who.pid, m.on);
      case 'profile': return this.hostProfile(who.pid, m.name, m.avatar, m.token);
      case 'seat': return this.hostSeat(who.pid, m.play === true);
      case 'bye': return this.lost(from, true);
      default:
    }
  }
}

