import { Activity, ArrowLeftRight, BookOpen, Building2, ChevronDown, Eye, LogOut, MessageCircle, MoreHorizontal, Palette, ScrollText, Settings2, ShieldCheck, Sparkles, Timer, UsersRound, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { BOARD, BOARDS, DECK_NAMES, prompt, spaceName, type GameState } from '@meridian/game';
import { formatRoomCode } from '@meridian/net';
import { Emblem, Mark } from '../art/Emblem.tsx';
import { Icon, SpaceIcon } from '../art/SpaceIcon.tsx';
import { mixer } from '../audio/mixer.ts';
import { TITLE } from '../brand.ts';
import { clockTime, money } from '../lib/format.ts';
import { EVENT_TEXT } from '../lib/describe.ts';
import { useGame } from '../store/game.ts';
import { openDialog, useUi, type DialogState } from '../store/ui.ts';
import { Board, ZoomBoard } from './Board.tsx';
import { ChatPanel, ReactionBar } from './Chat.tsx';
import { Dialog } from './Dialog.tsx';
import { Dice } from './Dice.tsx';
import { useMedia, useSound } from './hooks.ts';
import { Centrepiece, Flights, OfferAlert } from './Overlays.tsx';
import { Swatch } from './bits.tsx';
import { rentNow } from './Deed.tsx';
import { Players, PlayerStrip } from './Players.tsx';
import { Assets, Feed, MyPosition, Offers, offersTo, SideTabs } from './Side.tsx';
import { Stage } from './Stage.tsx';

export function Match() {
  const s = useGame((g) => g.shown)!;
  const seat = useGame((g) => g.table?.seat ?? null);
  const over = useGame((g) => !!g.live?.over && !g.busy);
  const wide = useMedia('(min-width: 1200px)');
  const mid = useMedia('(min-width: 900px)');
  useTitle();
  // Shown once by itself; after that, from the button.
  useEffect(() => {
    if (!over) return;
    const id = setTimeout(() => openDialog({ k: 'summary' }), 900);
    return () => clearTimeout(id);
  }, [over]);
  const side = <>{seat !== null && <MyPosition s={s} seat={seat} />}<SideTabs s={s} seat={seat} /></>;
  return (
    <div className="table-top flex h-dvh flex-col overflow-hidden">
      <TopBar s={s} compact={!mid} />
      <HostNotice />
      {wide ? (
        <div className="grid min-h-0 flex-1 grid-cols-[clamp(17.5rem,19vw,23rem)_minmax(0,1fr)_clamp(20rem,21vw,26rem)] gap-4 px-3 pb-2">
          <div className="min-h-0 overflow-y-auto pr-0.5"><Players s={s} /></div>
          <Middle s={s} stage />
          <div className="flex min-h-0 flex-col gap-3">{side}</div>
        </div>
      ) : mid ? (
        <>
          <PlayerStrip s={s} />
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_18.5rem] gap-3 px-3 pb-2"><Middle s={s} stage /><div className="flex min-h-0 flex-col gap-3">{side}</div></div>
        </>
      ) : (
        <>
          <PlayerStrip s={s} />
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-20rem))] min-[600px]:px-3"><ZoomBoard><Board s={s}><Centre s={s} /></Board></ZoomBoard></div>
            <div className="mx-auto max-w-xl px-2 pt-2 pb-3"><Stage /><ReactionBar className="mt-2 justify-center" /></div>
          </div>
        </>
      )}
      {mid ? <BottomBar s={s} /> : <MobileNav s={s} seat={seat} />}
      <OfferAlert />
      <Flights />
    </div>
  );
}

/** The board as large as the space allows, always square. */
function Middle({ s, stage }: { s: GameState; stage: boolean }) {
  return (
    <div className="grid min-h-0 place-items-center" style={{ containerType: 'size' }}>
      <div style={{ width: 'min(100cqw - 8px, 100cqh - 8px)' }}><Board s={s}><Centre s={s} stage={stage} /></Board></div>
    </div>
  );
}

/** The middle of the board: the game's sign between the two decks, the dice, and what to decide now. */
function Centre({ s, stage }: { s: GameState; stage?: boolean }) {
  return (
    <>
      <span className="deck" style={{ '--tone': 'var(--chance)', left: '4.4cqw' } as React.CSSProperties} aria-hidden><Icon name="chance" />{DECK_NAMES.chance}</span>
      <span className="deck" style={{ '--tone': 'var(--chest)', right: '4.4cqw' } as React.CSSProperties} aria-hidden><Icon name="fund" />{DECK_NAMES.fund}</span>
      <div className="sign" data-purse="bank" aria-hidden><Emblem board={s.rules.board} /><span className="wordmark">{TITLE}</span><small>{BOARDS[s.rules.board].name}</small></div>
      <div className="dice-spot"><Dice /></div>
      {s.rules.parkingReward && <p className="jackpot num">Free Parking jackpot {money(s.pot, s.rules)}</p>}
      {stage ? <div className="absolute inset-x-0 bottom-[3%] mx-auto w-[min(94%,29rem)]"><Stage /></div> : <Here s={s} />}
      <Centrepiece />
    </>
  );
}

/** A small board has no room for names, so it names the space that matters now in its middle. */
function Here({ s }: { s: GameState }) {
  const seat = useGame((g) => g.table?.seat ?? null);
  const dest = useGame((g) => g.dest);
  const i = dest ?? s.auction?.space ?? s.buy ?? s.players[s.turn.p]!.pos;
  const o = s.own[i];
  const price = BOARD[i]!.price;
  return (
    <button type="button" className="here" onClick={() => openDialog({ k: 'space', space: i })}>
      {BOARD[i]!.group ? <Swatch i={i} className="h-7 w-3.5" /> : <SpaceIcon i={i} board={s.rules.board} className="size-7 flex-none text-soft" />}
      <span className="min-w-0">
        <b className="block truncate font-display text-[15px] leading-tight font-semibold">{spaceName(s.rules, i)}</b>
        {price > 0 && <span className="num block truncate text-[13px] leading-tight text-soft">{o ? `${o.owner === seat ? 'Yours' : s.players[o.owner]!.name}, ${o.mortgaged ? 'mortgaged' : `rent ${rentNow(s, i)}`}` : `For sale, ${money(price, s.rules)}`}</span>}
      </span>
    </button>
  );
}

function useTitle() {
  const s = useGame((g) => g.live);
  const seat = useGame((g) => g.table?.seat ?? null);
  const mine = !!s && s.rules.turnNotices && seat !== null && prompt(s).p === seat;
  useEffect(() => {
    document.title = mine ? `Your turn \u2013 ${TITLE}` : TITLE;
    return () => { document.title = TITLE; };
  }, [mine]);
}

function HostNotice() {
  useGame((g) => g.pulse);
  const quiet = useGame((g) => g.table?.hostQuiet ?? false);
  if (!quiet) return null;
  return <p className="flex items-center justify-center gap-2 bg-highlight/15 px-3 py-1.5 text-[13px] text-note" role="status"><WifiOff className="size-4" />The host has gone quiet. Another player will take over in a moment.</p>;
}

const MENU: { d: DialogState; name: string; icon: ReactNode }[] = [
  { d: { k: 'look' }, name: 'Theme', icon: <Palette /> },
  { d: { k: 'rules' }, name: 'Rules of this match', icon: <ScrollText /> },
  { d: { k: 'proofs' }, name: 'Check the dice', icon: <ShieldCheck /> },
  { d: { k: 'help' }, name: 'How to play', icon: <BookOpen /> },
  { d: { k: 'prefs' }, name: 'Options', icon: <Settings2 /> },
];
function Clock({ s }: { s: GameState }) {
  useGame((g) => g.pulse);
  const table = useGame((g) => g.table);
  const now = s.over ? s.now : (table?.now() ?? 0);
  const cap = s.rules.maxMinutes * 60_000;
  return <span className="num inline-flex items-center gap-1.5 text-[13px] text-soft" title={cap ? 'Time left' : 'Time played'}><Timer className="size-4 text-faint" />{clockTime(cap ? cap - now : now)}</span>;
}
function TopBar({ s, compact }: { s: GameState; compact: boolean }) {
  const code = useGame((g) => g.code);
  const solo = useGame((g) => g.solo);
  const seat = useGame((g) => g.table?.seat ?? null);
  const sound = useSound();
  const [more, setMore] = useState(false);
  return (
    <header className="flex h-12 flex-none items-center gap-3 px-3">
      <Mark className="text-accent" size="1.6rem" />
      <h1 className="font-display text-[17px] font-semibold max-[1000px]:sr-only">{TITLE}</h1>
      {!solo && <span className="num font-display text-[14px] tracking-wide text-soft" title="Room code">{formatRoomCode(code)}</span>}
      <span className="text-[13px] text-soft">Round {Math.max(1, s.round)}{s.rules.maxTurns > 0 && ` of ${s.rules.maxTurns}`}</span>
      <Clock s={s} />
      {s.event && <span className="chip bg-highlight/18 text-note" title={EVENT_TEXT[s.event.kind].text}><Sparkles />{EVENT_TEXT[s.event.kind].title}</span>}
      {seat === null && <span className="chip"><Eye />Watching</span>}
      <div className="ml-auto flex items-center">
        {!compact && MENU.map((m) => <button key={m.name} type="button" className="icon-btn" aria-label={m.name} title={m.name} onClick={() => openDialog(m.d)}>{m.icon}</button>)}
        <button type="button" className="icon-btn" aria-label={sound.muted ? 'Turn sound on' : 'Mute sound'} title={sound.muted ? 'Turn sound on' : 'Mute sound'} onClick={() => mixer.set({ muted: !sound.muted })}>{sound.muted ? <VolumeX /> : <Volume2 />}</button>
        {compact ? <button type="button" className="icon-btn" aria-label="More" onClick={() => setMore(true)}><MoreHorizontal /></button> : <button type="button" className="icon-btn" aria-label="Leave" title="Leave" onClick={() => openDialog({ k: 'leave' })}><LogOut /></button>}
      </div>
      {more && (
        <Dialog id="more" title="Menu" width="22rem" onClose={() => setMore(false)}>
          <div className="grid gap-1.5">
            {[...MENU, { d: { k: 'leave' } as DialogState, name: 'Leave the match', icon: <LogOut /> }].map((m) => <button key={m.name} type="button" className="btn btn-line btn-big !justify-start" onClick={() => { setMore(false); openDialog(m.d); }}>{m.icon}{m.name}</button>)}
          </div>
        </Dialog>
      )}
    </header>
  );
}

function BottomBar({ s }: { s: GameState }) {
  const [chat, setChat] = useState(false);
  const unread = useGame((g) => g.unread);
  const last = useGame((g) => g.chat.findLast((l) => l.pid !== null));
  const suggest = useGame((g) => g.suggest);
  const p = s.players[s.turn.p]!;
  return (
    <footer className="hairline relative flex h-14 flex-none items-center gap-3 border-t bg-page px-3">
      <button type="button" className="btn btn-line min-w-0 max-w-[17.5rem] flex-1 !justify-start" aria-expanded={chat} onClick={() => setChat(!chat)} data-testid="chat-toggle">
        {chat ? <ChevronDown /> : <MessageCircle />}
        <span className="min-w-0 truncate">{chat ? 'Close chat' : last ? <><span className="text-faint">{last.name}: </span>{last.text}</> : 'Chat'}</span>
        {unread > 0 && <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-[12px] font-semibold text-on-accent">{unread}<span className="sr-only"> unread</span></span>}
      </button>
      {chat && <ChatPanel className="absolute bottom-[calc(100%+8px)] left-3 z-30 h-[min(30rem,70dvh)] w-88 rounded-2xl border border-line bg-surface shadow-float" />}
      <ReactionBar className="mx-auto" />
      <p className="w-[20rem] truncate text-right text-[14px] text-soft max-[1100px]:w-auto max-[1100px]:max-w-52" role="status">{suggest ? suggest.text : s.over ? 'Match over' : s.begun ? <><b className="font-semibold text-ink">{p.name}</b> is playing</> : ''}</p>
    </footer>
  );
}

function MobileNav({ s, seat }: { s: GameState; seat: number | null }) {
  const sheet = useUi((u) => u.sheet);
  const unread = useGame((g) => g.unread);
  const offers = offersTo(s, seat).length;
  const close = () => useUi.setState({ sheet: null });
  const items = [
    { id: 'players', name: 'Players', icon: <UsersRound /> },
    ...(seat !== null ? ([{ id: 'assets', name: 'Assets', icon: <Building2 /> }, { id: 'trades', name: 'Offers', icon: <ArrowLeftRight />, n: offers }] as const) : []),
    { id: 'activity', name: 'Activity', icon: <Activity /> },
    { id: 'chat', name: 'Chat', icon: <MessageCircle />, n: unread },
  ] as { id: NonNullable<typeof sheet>; name: string; icon: ReactNode; n?: number }[];
  return (
    <>
      <nav className="hairline flex flex-none border-t bg-page pb-[env(safe-area-inset-bottom)]" aria-label="Panels">
        {items.map((x) => (
          <button key={x.id} type="button" className="relative flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11.5px] text-soft [&_svg]:size-5" onClick={() => useUi.setState({ sheet: x.id })}>
            {x.icon}{x.name}{!!x.n && <span className="absolute top-1.5 left-1/2 ml-2 rounded-full bg-accent px-1.5 text-[10.5px] font-semibold text-on-accent">{x.n}</span>}
          </button>
        ))}
      </nav>
      {sheet && (
        <Dialog id={`sheet-${sheet}`} title={items.find((x) => x.id === sheet)?.name ?? ''} onClose={close} bare>
          {sheet === 'players' ? <div className="px-3 pb-4"><Players s={s} /></div>
            : sheet === 'activity' ? <Feed s={s} className="h-[70dvh]" />
            : sheet === 'chat' ? <ChatPanel untitled className="h-[74dvh]" />
            : seat === null ? null
            : sheet === 'assets' ? <div className="flex flex-col gap-3 px-1 pb-4"><div className="px-2"><MyPosition s={s} seat={seat} /></div><Assets s={s} seat={seat} /></div>
            : <div className="flex flex-col pb-4"><Offers s={s} seat={seat} />{s.rules.trading && !s.over && <button type="button" className="btn btn-main mx-3" onClick={() => openDialog({ k: 'trade' })}><ArrowLeftRight />New trade</button>}</div>}
        </Dialog>
      )}
    </>
  );
}
