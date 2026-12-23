import { BookOpen, Bot, Crown, Eye, Link2, Lock, LockOpen, LogOut, Palette, Play, QrCode as QrIcon, Settings2, UserMinus, UserPlus, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS } from '@meridian/game';
import { AVATARS, formatRoomCode, playersIn, TOKENS, type Member } from '@meridian/net';
import { Avatar } from '../art/Avatar.tsx';
import { Mark } from '../art/Emblem.tsx';
import { Token, TOKEN_NAMES } from '../art/Token.tsx';
import { TITLE } from '../brand.ts';
import { count, cx } from '../lib/format.ts';
import { roomLink } from '../net/connect.ts';
import { useGame } from '../store/game.ts';
import { openDialog } from '../store/ui.ts';
import { CopyButton } from './bits.tsx';
import { ChatPanel, ReactionBar } from './Chat.tsx';
import { Dialog, Tabs } from './Dialog.tsx';
import { QrCode } from './QrCode.tsx';
import { RulesPanel } from './RulesPanel.tsx';
import { useMedia } from './hooks.ts';

export function Lobby() {
  const room = useGame((g) => g.room)!;
  const table = useGame((g) => g.table)!;
  const host = useGame((g) => g.role) === 'host';
  const [tab, setTab] = useState<'people' | 'rules' | 'chat'>('people');
  const unread = useGame((g) => g.unread);
  const wide = useMedia('(min-width: 1024px)');
  const players = playersIn(room);
  const ready = players.filter((m) => m.bot || m.peer).length;
  const owner = room.members.find((m) => m.peer === room.host);

  const people = <People host={host} />;
  const rules = (
    <section className="panel p-5" aria-label="Rules">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-xl">House rules</h2>
        <p className="text-[13px] text-faint">{host ? 'Everyone sees your changes at once. They lock when the match starts.' : `Only the host${owner ? `, ${owner.name},` : ''} can change these.`}</p>
      </div>
      <RulesPanel rules={room.rules} edit={host} onChange={(r) => table.setRules(r)} />
    </section>
  );
  const chat = <ChatPanel className="panel h-full lg:h-80" />;
  return (
    <main className="table-top flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3">
        <Mark className="text-accent" />
        <h1 className="text-lg max-sm:sr-only">{TITLE}</h1>
        <div className="ml-auto flex items-center gap-1 max-sm:gap-0 max-sm:[&_.btn>svg]:hidden">
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => openDialog({ k: 'help' })}><BookOpen />How to play</button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => openDialog({ k: 'look' })}><Palette />Theme</button>
          <button type="button" className="icon-btn sm:hidden" aria-label="Options" onClick={() => openDialog({ k: 'prefs' })}><Settings2 /></button>
          <button type="button" className="btn btn-quiet btn-sm max-sm:hidden" onClick={() => openDialog({ k: 'prefs' })}><Settings2 />Options</button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => openDialog({ k: 'leave' })}><LogOut />Leave</button>
        </div>
      </header>
      {!wide && <Tabs label="Lobby" className="px-4 pb-3" at={tab} onPick={setTab} tabs={[{ id: 'people', name: `Players (${players.length})` }, { id: 'rules', name: 'Rules' }, { id: 'chat', name: <>Chat{unread > 0 && <span className="ml-1.5 rounded-full bg-accent px-1.5 text-[11px] text-on-accent">{unread}</span>}</> }]} />}
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28">
        {wide ? <div className="grid grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)] items-start gap-4"><div className="space-y-4">{people}{chat}</div>{rules}</div> : tab === 'people' ? people : tab === 'rules' ? rules : <div className="h-[calc(100dvh-15rem)]">{chat}</div>}
      </div>
      <footer className="hairline fixed inset-x-0 bottom-0 z-10 border-t bg-page pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <ReactionBar className="max-md:hidden" />
          <p className="min-w-0 flex-1 text-right text-soft max-sm:text-[13px]" role="status">
            {ready < MIN_PLAYERS ? (host ? 'Invite someone or add a bot to begin.' : 'Waiting for more players.') : host ? `${count(ready, 'player')} ready.` : 'Waiting for the host to start.'}
          </p>
          {host && <button type="button" className="btn btn-main btn-big" disabled={ready < MIN_PLAYERS} onClick={() => table.start()}><Play />Start match</button>}
        </div>
      </footer>
    </main>
  );
}

function People({ host }: { host: boolean }) {
  const room = useGame((g) => g.room)!;
  const table = useGame((g) => g.table)!;
  const [qr, setQr] = useState(false);
  const [seat, setSeat] = useState<Member | null>(null);
  const players = playersIn(room);
  const watching = room.members.filter((m) => m.spectator);
  const link = roomLink(room.code);
  const open = MAX_PLAYERS - players.length;
  const me = table.me;
  return (
    <section className="panel overflow-hidden" aria-label="Room">
      <div className="hairline border-b bg-raised px-5 py-4">
        <p className="text-[14px] font-semibold text-soft">Room code</p>
        <p className="num font-display text-[2.6rem] leading-none font-semibold tracking-[0.06em]" data-testid="room-code">{formatRoomCode(room.code)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <CopyButton text={link} label="Copy invite link" className="btn btn-sm btn-main" />
          {'share' in navigator && <button type="button" className="btn btn-sm btn-line" onClick={() => void navigator.share({ title: TITLE, url: link }).catch(() => {})}><Link2 />Share</button>}
          <button type="button" className="btn btn-sm btn-line" onClick={() => setQr(true)}><QrIcon />QR code</button>
          {host && <button type="button" className="btn btn-sm btn-line" aria-pressed={room.locked} onClick={() => table.setLocked(!room.locked)}>{room.locked ? <Lock /> : <LockOpen />}{room.locked ? 'Unlock room' : 'Lock room'}</button>}
        </div>
        {room.locked && <p className="mt-2 text-[13px] text-soft"><Lock className="mr-1 inline size-3.5" />{'Locked. New people can\u2019t join.'}</p>}
      </div>
      <ul className="divide-y divide-line">
        {players.map((m) => (
          <li key={m.pid} className="flex items-center gap-3 px-4 py-2.5" data-testid="member">
            <span className="relative"><Avatar n={m.avatar} size="2.75rem" /><Token token={m.token} size="1.35rem" className="absolute -right-1.5 -bottom-1.5" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{m.name}{m.pid === table.pid && <span className="text-faint"> (you)</span>}</p>
              <p className="flex items-center gap-1.5 text-[12.5px] text-faint">
                {m.bot ? <><Bot className="size-3.5" />Bot</> : m.peer ? <><span className="size-1.5 rounded-full bg-accent" />{m.peer === room.host ? 'Host' : 'Connected'}</> : <><WifiOff className="size-3.5" />Reconnecting</>}
                <span aria-hidden>·</span>{TOKEN_NAMES[m.token]}
              </p>
            </div>
            {m.peer === room.host && <Crown className="size-4.5 text-accent" aria-label="Host" />}
            {(host || m.pid === table.pid) && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setSeat(m)}>{m.pid === table.pid ? 'Edit' : 'Manage'}<span className="sr-only"> {m.name}</span></button>}
          </li>
        ))}
        {open > 0 && (
          <li className="flex items-center gap-3 px-4 py-2.5 text-faint">
            <span className="grid size-11 place-items-center rounded-xl border border-dashed border-line"><UserPlus className="size-4.5" /></span>
            <span className="flex-1">{count(open, 'open seat')}</span>
            {host && <button type="button" className="btn btn-line btn-sm" onClick={() => table.addBot()}><Bot />Add bot</button>}
          </li>
        )}
      </ul>
      {watching.length > 0 && <p className="hairline border-t px-4 py-3 text-[13px] text-faint"><Eye className="mr-1.5 inline size-4" />Watching: {watching.map((m) => m.name).join(', ')}</p>}
      {me && (me.spectator ? open > 0 : true) && (
        <div className="hairline border-t px-4 py-2.5">
          <button type="button" className="btn btn-quiet btn-sm -ml-2" onClick={() => table.setPlaying(me.spectator)}><Eye />{me.spectator ? 'Take a seat' : 'Watch instead of playing'}</button>
        </div>
      )}
      {qr && <Dialog id="qr" title="Scan to join" width="22rem" onClose={() => setQr(false)}><div className="[&_svg]:mb-3 [&_svg]:rounded-xl"><QrCode text={link} name="Invite link" /></div></Dialog>}
      {seat && <SeatDialog member={room.members.find((m) => m.pid === seat.pid) ?? seat} host={host} onClose={() => setSeat(null)} />}
    </section>
  );
}

function SeatDialog({ member: m, host, onClose }: { member: Member; host: boolean; onClose: () => void }) {
  const table = useGame((g) => g.table)!;
  const room = useGame((g) => g.room)!;
  const mine = m.pid === table.pid;
  const [name, setName] = useState(m.name);
  const [avatar, setAvatar] = useState(m.avatar);
  const taken = (t: number) => playersIn(room).find((x) => x.token === t && x.pid !== m.pid);
  const act = (f: () => void) => () => { f(); onClose(); };
  return (
    <Dialog id="seat" title={mine ? 'Your seat' : m.name} width="26rem" onClose={onClose}
      footer={mine ? <button type="button" className="btn btn-main" onClick={act(() => table.setProfile(name, avatar, m.token))}>Save</button> : undefined}>
      {mine && (
        <>
          <label htmlFor="seat-name" className="eyebrow">Name</label>
          <input id="seat-name" className="field mt-1.5" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
          <p className="eyebrow mt-4">Avatar</p>
          <div className="mt-1.5 grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="Avatar">
            {Array.from({ length: AVATARS }, (_, n) => <button key={n} type="button" role="radio" aria-checked={avatar === n} aria-label={`Avatar ${n + 1}`} className={cx('rounded-[28%] p-0.5', avatar === n && 'ring-2 ring-highlight')} onClick={() => setAvatar(n)}><Avatar n={n} size="100%" /></button>)}
          </div>
        </>
      )}
      <p className="eyebrow mt-4">Token</p>
      <div className="mt-1.5 grid grid-cols-8 justify-items-center gap-1.5" role="radiogroup" aria-label="Token">
        {Array.from({ length: TOKENS }, (_, t) => {
          const who = taken(t);
          return (
            <button key={t} type="button" role="radio" aria-checked={m.token === t} disabled={!!who && !host} aria-label={`${TOKEN_NAMES[t]}${who ? `, ${who.name} has it` : ''}`} title={who ? `${who.name} has this one` : TOKEN_NAMES[t]}
              className={cx('rounded-full p-0.5 disabled:opacity-25', m.token === t && 'ring-2 ring-highlight', who && 'opacity-50')}
              onClick={() => (host ? table.assignToken(m.pid, t) : table.setProfile(name, avatar, t))}><Token token={t} size="2.1rem" /></button>
          );
        })}
      </div>
      {host && <p className="mt-2 text-[13px] text-faint">Picking a token someone has swaps the two.</p>}
      {host && !mine && (
        <div className="mt-5 flex flex-wrap gap-2">
          {m.peer && <button type="button" className="btn btn-line" onClick={act(() => table.makeHost(m.pid))}><Crown />Make host</button>}
          <button type="button" className="btn btn-bad" onClick={act(() => table.remove(m.pid))}><UserMinus />Remove</button>
        </div>
      )}
    </Dialog>
  );
}
