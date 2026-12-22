/** Connects a Table to the store: the only place that starts, follows and leaves rooms. */
import type { Action } from '@meridian/game';
import type { Table, TableEvent } from '@meridian/net';
import { sfx } from '../audio/sfx.ts';
import { forgetMatch, keepMatch, openTable, rememberMade, showRoom, type Plan } from '../net/connect.ts';
import { saveMe, type Me } from '../net/identity.ts';
import { present, reset } from '../present/presenter.ts';
import { nextKey, START, toast, useGame } from './game.ts';
import { usePrefs } from './prefs.ts';
import { recordMatch } from './profile.ts';
import { clearDialogs } from './ui.ts';

const { getState: get, setState: set } = useGame;
let attempt = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let lastKept = 0;

export async function enter(plan: Plan, me: Me): Promise<void> {
  const mine = ++attempt;
  saveMe(me);
  sfx.warm();
  set({ ...START, screen: 'connecting', code: plan.kind === 'join' ? plan.code : plan.kind === 'resume' ? plan.kept.code : '' });
  try {
    const { table, solo } = await openTable(plan, me, () => mine === attempt && set({ blocked: true }));
    if (mine !== attempt) return table.leave();
    follow(table, solo);
  } catch (e) {
    console.error(e);
    if (mine === attempt) set({ screen: 'home', failure: 'network' });
  }
}

function follow(table: Table, solo: boolean): void {
  set({ table, solo, role: table.role, code: table.room?.code ?? get().code });
  table.on((e) => get().table === table && heard(table, e));
  if (table.room) entered(table);
  clearInterval(timer);
  // The clock, a quiet host and typing marks change without an event.
  timer = setInterval(() => {
    const now = Date.now();
    const typing = Object.fromEntries(Object.entries(get().typing).filter(([, until]) => until > now));
    set((g) => ({ pulse: g.pulse + 1, ...(Object.keys(typing).length !== Object.keys(g.typing).length && { typing }) }));
  }, 500);
}
function entered(table: Table): void {
  const { room } = table;
  set({ screen: 'room', room, code: room!.code, role: table.role, failure: null, blocked: false, chat: table.chat, live: table.state });
  if (table.state) reset(table.state, table.feed);
  if (!get().solo) showRoom(room!.code);
  if (table.isHost && !get().solo) rememberMade(room!.code, room!.rules);
}

function heard(table: Table, e: TableEvent): void {
  switch (e.t) {
    case 'role':
      set({ role: table.role });
      if (table.role === 'rejected') {
        const failure = table.reason;
        leave(false);
        set({ failure });
      } else if (table.role !== 'joining' && table.room && get().screen !== 'room') entered(table);
      return;
    case 'room':
      set({ room: { ...table.room! }, role: table.role, chat: table.chat });
      if (get().screen !== 'room') entered(table);
      if (table.isHost && !get().solo) rememberMade(table.room!.code, table.room!.rules);
      return;
    case 'sync':
      set({ live: table.state, chat: table.chat });
      reset(table.state, table.feed);
      return;
    case 'step': {
      set({ live: e.state });
      present(e);
      if (e.state.over) {
        const seat = table.seat;
        keepMatch(table, get().solo);
        if (seat !== null) recordMatch(matchId(table), e.state, seat);
      } else if (Date.now() - lastKept > 1500) {
        lastKept = Date.now();
        keepMatch(table, get().solo);
      }
      return;
    }
    case 'chat': {
      const own = e.line.pid === table.pid;
      const quiet = e.line.pid === null || own || usePrefs.getState().hideChat;
      set((g) => ({ chat: table.chat, unread: g.chatOpen || quiet ? g.unread : g.unread + 1, typing: { ...g.typing, [e.line.pid ?? '']: 0 } }));
      if (!quiet) sfx.chat();
      if (e.line.pid === null && table.state) toast(e.line.text);
      return;
    }
    case 'react': {
      const key = nextKey();
      set((g) => ({ reactions: [...g.reactions, { key, pid: e.pid, r: e.r }].slice(-16) }));
      setTimeout(() => set((g) => ({ reactions: g.reactions.filter((x) => x.key !== key) })), 2600);
      return;
    }
    case 'typing':
      if (e.pid !== table.pid) set((g) => ({ typing: { ...g.typing, [e.pid]: e.on ? Date.now() + 5000 : 0 } }));
      return;
    case 'refused':
      sfx.no();
      return toast(e.why, 'bad');
    case 'alert':
      return toast(e.text, 'warn');
    default:
  }
}
export const matchId = (t: Table): string => `${t.room!.code}-${t.room!.match}-${t.state?.players.map((p) => p.pid.slice(0, 4)).join('')}`;

export const act = (a: Action): void => get().table?.act(a);

export function leave(say = true): void {
  attempt++;
  clearInterval(timer);
  const { table } = get();
  if (table && say) {
    keepMatch(table, get().solo);
    table.leave();
  }
  reset(null, []);
  clearDialogs();
  showRoom(null);
  set(START, true);
}
/** Leaves for good: out of the match, and not kept for later. */
export function forfeit(): void {
  const { table, solo } = get();
  if (table?.state && table.seat !== null && !table.state.over && !solo) table.act({ t: 'resign' });
  const code = table?.room?.code;
  // A moment for the resignation to reach the host.
  setTimeout(() => {
    leave();
    if (table && code) forgetMatch(code, table.pid);
  }, solo ? 0 : 350);
}
addEventListener('pagehide', () => {
  const { table, solo } = get();
  if (table) keepMatch(table, solo);
});
if (new URLSearchParams(location.search).has('fast')) Object.assign(window, { game: useGame });
