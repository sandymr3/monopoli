import { Activity, Building2, ChevronDown, Eye, Handshake, MessageCircle, ScrollText, ShieldCheck, Sparkles, Timer, UsersRound, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { BOARD, BOARDS, DECK_NAMES, JAIL, prompt, spaceName, type GameState } from '@meridian/game';
import { formatRoomCode } from '@meridian/net';
import { Emblem, Mark } from '../art/Emblem.tsx';
import { Icon, SpaceIcon } from '../art/SpaceIcon.tsx';
import { mixer } from '../audio/mixer.ts';
import { TITLE } from '../brand.ts';
import { clockTime, cx, money } from '../lib/format.ts';
import { EVENT_TEXT } from '../lib/describe.ts';
import { roomLink } from '../net/connect.ts';
import { useGame } from '../store/game.ts';
import { openDialog, useUi } from '../store/ui.ts';
import { Board, ZoomBoard } from './Board.tsx';
import { ChatPanel, ReactionBar } from './Chat.tsx';
import { Dialog } from './Dialog.tsx';
import { Dice } from './Dice.tsx';
import { useLayout, useMedia, useSound } from './hooks.ts';
import { HELP, ItemButton, leaveItem, MenuButton, OPTIONS, THEME, type MenuItem } from './Menu.tsx';
import { Centrepiece, Flights, OfferAlert, OfferNotice } from './Overlays.tsx';
import { CopyButton, Thumb } from './bits.tsx';
import { rentNow } from './Deed.tsx';
import { Players, PlayerStrip } from './Players.tsx';
import { Feed, MyPosition, Offers, offersTo, SideTabs } from './Side.tsx';
import { Stage } from './Stage.tsx';

export function Match() {
  const s = useGame((g) => g.shown)!;
  const seat = useGame((g) => g.table?.seat ?? null);
  const over = useGame((g) => !!g.live?.over && !g.busy);
  const layout = useLayout();
  const cards = useMedia('(min-aspect-ratio: 7/4)') && s.players.length <= 4;
  useTitle();
  // Shown once by itself; after that, from the button.
  useEffect(() => {
    if (!over) return;
    const id = setTimeout(() => openDialog({ k: 'summary' }), 900);
    return () => clearTimeout(id);
  }, [over]);
  const mine = seat !== null && <MyPosition s={s} seat={seat} />;
  return (
    <div className="table-top h-dvh overflow-hidden" data-layout={layout}>
      {layout === 'three' ? (
        <div className="grid h-full grid-cols-[clamp(17.5rem,19vw,23rem)_minmax(0,1fr)_clamp(20rem,21vw,26rem)] gap-4 px-3 py-2">
          <div className="flex min-h-0 flex-col gap-2">
            <Brand s={s} />
            <Notices s={s} seat={seat} />
            <div className="min-h-0 overflow-y-auto"><Players s={s} /></div>
            <Chat docked />
          </div>
          <Middle s={s} />
          <div className="flex min-h-0 flex-col gap-2.5">
            <div className="@container flex h-11 flex-none items-center"><Buttons open /></div>
            {mine}
            <SideTabs s={s} seat={seat} />
            <ReactionBar className="flex-none" />
          </div>
        </div>
      ) : layout === 'two' ? (
        <div className="grid h-full grid-cols-[min(100dvh_-_16px,100vw_-_20rem)_minmax(0,1fr)] gap-3 px-3 py-2">
          <Middle s={s} />
          <div className="flex min-h-0 flex-col gap-2">
            <Bar s={s} />
            <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto">
              <Notices s={s} seat={seat} />
              {cards ? <Players s={s} pairs /> : <PlayerStrip s={s} wrap />}
              {mine}
              <SideTabs s={s} seat={seat} className="min-h-52" />
            </div>
            <div className="relative flex flex-none flex-wrap gap-x-3 gap-y-1.5"><Chat /><ReactionBar className="min-w-60 flex-[1.4]" /></div>
          </div>
        </div>
      ) : layout === 'side' ? (
        <div className="grid h-full gap-2 pt-1 pr-[max(4px,env(safe-area-inset-right))] pl-[max(4px,env(safe-area-inset-left))]" style={{ gridTemplateColumns: 'min(100dvh - 8px - env(safe-area-inset-bottom), 100vw - 19rem - env(safe-area-inset-left) - env(safe-area-inset-right)) minmax(0, 1fr)' }}>
          <div className="self-center"><SmallBoard s={s} /></div>
          <div className="flex min-h-0 flex-col">
            <Bar s={s} offers />
            <Notices s={s} seat={seat} />
            <PlayerStrip s={s} />
            <div className="min-h-0 flex-1 overflow-y-auto pr-1 pb-2"><Stage /><ReactionBar className="mt-1.5" /></div>
            <PhoneNav s={s} seat={seat} />
          </div>
        </div>
      ) : (
        <div className="flex h-full flex-col">
          <Bar s={s} offers className="px-3" />
          <Notices s={s} seat={seat} />
          <PlayerStrip s={s} />
          {layout === 'tall' ? (
            <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] px-1"><Middle s={s} /><ReactionBar className="py-1" /></div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-20rem))]"><SmallBoard s={s} /></div>
              {/* It keeps to the foot of the screen when there is no room for all of it under the board, so its buttons are always in view. */}
              <div className="sticky bottom-0 z-20 mx-auto max-w-xl px-2 py-2"><Stage /></div>
              <ReactionBar className="mx-auto max-w-xl px-2 pb-3" />
            </div>
          )}
          <PhoneNav s={s} seat={seat} />
        </div>
      )}
      {(layout === 'three' || layout === 'two') && <OfferAlert />}
      <Flights />
    </div>
  );
}

/** The board as large as the space allows, always square, with the decision in its middle. */
function Middle({ s }: { s: GameState }) {
  return (
    <div className="grid min-h-0 place-items-center" style={{ containerType: 'size' }}>
      <div style={{ width: 'min(100cqw - 8px, 100cqh - 8px)' }}><Board s={s}><Centre s={s} stage /></Board></div>
    </div>
  );
}
/** One that can be zoomed, with the decision outside it. */
const SmallBoard = ({ s }: { s: GameState }) => <ZoomBoard><Board s={s}><Centre s={s} /></Board></ZoomBoard>;

/** The middle of the board: the game's sign between the two decks, the dice, and what to decide now. */
function Centre({ s, stage }: { s: GameState; stage?: boolean }) {
  return (
    <>
      <span className="deck" style={{ '--tone': 'var(--chance)', left: '4.4cqw' } as React.CSSProperties} aria-hidden><Icon name="chance" />{DECK_NAMES.chance}</span>
      <span className="deck" style={{ '--tone': 'var(--chest)', right: '4.4cqw' } as React.CSSProperties} aria-hidden><Icon name="fund" />{DECK_NAMES.fund}</span>
      <div className="sign" data-purse="bank" aria-hidden><Emblem board={s.rules.board} /><span className="wordmark">{TITLE}</span><small>{BOARDS[s.rules.board].name}</small></div>
      <div className="dice-spot"><Dice /></div>
      {s.rules.parkingReward && <p className="jackpot num">Free Parking jackpot {money(s.pot, s.rules)}</p>}
      {stage ? <div className="absolute inset-x-0 bottom-[4.6%] mx-auto w-[min(90%,29rem)]"><Stage onBoard /></div> : <Here s={s} />}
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
  const { price, group } = BOARD[i]!;
  const region = group && BOARDS[s.rules.board].regions?.[group];
  return (
    <button type="button" className="here" onClick={() => openDialog({ k: 'space', space: i })}>
      {price > 0 ? <Thumb i={i} rules={s.rules} /> : <SpaceIcon i={i} board={s.rules.board} className="size-7 flex-none text-soft" />}
      <span className="min-w-0">
        <b className="here-name font-display leading-tight font-semibold">{i === JAIL && !s.players[s.turn.p]!.jailed && 'Just visiting '}{spaceName(s.rules, i)}{region && <span className="here-region font-sans text-[13px] font-normal text-soft"> {region}</span>}</b>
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

/** What stays true for a while, in words: an event, only watching, a host who has gone quiet. */
function Notices({ s, seat }: { s: GameState; seat: number | null }) {
  useGame((g) => g.pulse);
  const quiet = useGame((g) => g.table?.hostQuiet ?? false);
  const say = (icon: ReactNode, text: string) => <p className="flex flex-none items-center gap-2 bg-highlight/15 px-3 py-1.5 text-[13px] leading-snug text-note [&_svg]:size-4 [&_svg]:flex-none rounded-lg" role="status">{icon}{text}</p>;
  return (
    <>
      {quiet && say(<WifiOff />, 'The host has gone quiet. Another player will take over in a moment.')}
      {s.event && say(<Sparkles />, `${EVENT_TEXT[s.event.kind].title}: ${EVENT_TEXT[s.event.kind].text}`)}
      {seat === null && say(<Eye />, 'You are watching this match.')}
    </>
  );
}

function Round({ s }: { s: GameState }) {
  useGame((g) => g.pulse);
  const table = useGame((g) => g.table);
  const now = s.over ? s.now : (table?.now() ?? 0);
  const cap = s.rules.maxMinutes * 60_000;
  return (
    <p className="num flex min-w-0 items-center gap-3 text-[14px] whitespace-nowrap text-soft">
      <span>Round {Math.max(1, s.round)}{s.rules.maxTurns > 0 && ` of ${s.rules.maxTurns}`}</span>
      <span className="inline-flex items-center gap-1.5" title={cap ? 'Time left' : 'Time played'}><Timer className="size-4 text-faint" aria-hidden />{clockTime(cap ? cap - now : now)}{cap > 0 && ' left'}</span>
    </p>
  );
}

const RULES: MenuItem = { d: { k: 'rules' }, name: 'Rules of this match', about: 'What the host chose, and what differs from the classic rules', icon: <ScrollText /> };
const PROOFS: MenuItem = { d: { k: 'proofs' }, name: 'Check the dice', about: 'See that every roll and card was fair', icon: <ShieldCheck /> };

/** `open`: help and the theme are always shown beside the menu; otherwise only where they fit. */
function Buttons({ open }: { open?: boolean }) {
  const code = useGame((g) => g.code);
  const solo = useGame((g) => g.solo);
  const sound = useSound();
  const label = sound.muted ? 'Turn sound on' : 'Mute sound';
  return (
    <div className="ml-auto flex flex-none items-center gap-1">
      <ItemButton item={HELP} className={open ? '@max-[22.5rem]:px-2 @max-[22.5rem]:[&_svg]:hidden' : '@max-[34rem]:hidden'} />
      <ItemButton item={THEME} className={open ? '@max-[22.5rem]:px-2 @max-[22.5rem]:[&_svg]:hidden' : '@max-[25rem]:hidden'} />
      <button type="button" className="icon-btn" aria-label={label} title={label} onClick={() => mixer.set({ muted: !sound.muted })}>{sound.muted ? <VolumeX /> : <Volume2 />}</button>
      <MenuButton items={[HELP, RULES, THEME, OPTIONS, PROOFS, leaveItem('match', solo ? 'It is saved, so you can carry on later' : 'Your seat is kept, so you can come back')]}>
        {!solo && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-raised px-3.5 py-2.5">
            <p className="text-[13px] text-soft">Room code<b className="num block font-display text-xl leading-tight font-semibold tracking-wide text-ink">{formatRoomCode(code)}</b></p>
            <CopyButton text={roomLink(code)} label="Copy invite link" />
          </div>
        )}
      </MenuButton>
    </div>
  );
}
/** Where the match is at, and the buttons, in one row. With `offers`, a new trade offer is shown there too, on a phone in the place of the clock. */
function Bar({ s, offers, className = '' }: { s: GameState; offers?: boolean; className?: string }) {
  return (
    <header className={cx('group/bar @container flex h-12 flex-none items-center gap-3', className)}>
      <h1 className="sr-only">{TITLE}</h1>
      <div className="@max-[34rem]:group-has-data-offer/bar:hidden"><Round s={s} /></div>
      {offers && <OfferNotice />}
      <Buttons />
    </header>
  );
}
function Brand({ s }: { s: GameState }) {
  const code = useGame((g) => g.code);
  const solo = useGame((g) => g.solo);
  return (
    <header className="flex-none px-1">
      <div className="flex h-11 items-center gap-2.5">
        <Mark className="text-accent" size="1.6rem" />
        <h1 className="text-[17px]">{TITLE}</h1>
        {!solo && <span className="ml-auto text-[14px] text-soft">Room <b className="num font-display font-semibold tracking-wide text-ink">{formatRoomCode(code)}</b></span>}
      </div>
      <Round s={s} />
    </header>
  );
}

/** Closed, it is one button with the last message on it. Open, it lies over what is beside it, or is `docked` in the rest of its column. */
function Chat({ docked }: { docked?: boolean }) {
  const [open, setOpen] = useState(false);
  const unread = useGame((g) => g.unread);
  const last = useGame((g) => g.chat.findLast((l) => l.pid !== null));
  return (
    <div className={!docked ? 'min-w-40 flex-1' : cx('flex flex-col gap-2', open ? 'min-h-72 flex-1' : 'mt-auto flex-none')}>
      {open && docked && <ChatPanel className="panel flex-1" />}
      <button type="button" className="btn btn-line w-full !justify-start" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="chat-toggle">
        {open ? <ChevronDown /> : <MessageCircle />}
        <span className="min-w-0 truncate">{open ? 'Close chat' : last ? <><span className="text-faint">{last.name}: </span>{last.text}</> : 'Chat'}</span>
        {unread > 0 && <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-[13px] font-semibold text-on-accent">{unread}<span className="sr-only"> unread</span></span>}
      </button>
      {open && !docked && <ChatPanel className="absolute inset-x-0 bottom-[calc(100%+8px)] z-30 h-[min(30rem,70dvh)] rounded-2xl border border-line bg-surface shadow-float" />}
    </div>
  );
}

function PhoneNav({ s, seat }: { s: GameState; seat: number | null }) {
  const sheet = useUi((u) => u.sheet);
  const unread = useGame((g) => g.unread);
  const show = (id: typeof sheet) => () => useUi.setState({ sheet: id });
  const items: { name: string; icon: ReactNode; go: () => void; n?: number }[] = [
    { name: 'Players', icon: <UsersRound />, go: show('players') },
    ...(seat === null ? [] : [{ name: 'My properties', icon: <Building2 />, go: () => openDialog({ k: 'portfolio', p: seat }) }]),
    ...(seat === null || !s.rules.trading ? [] : [{ name: 'Trade', icon: <Handshake />, go: show('trades'), n: offersTo(s, seat).length }]),
    { name: 'Activity', icon: <Activity />, go: show('activity') },
    { name: 'Chat', icon: <MessageCircle />, go: show('chat'), n: unread },
  ];
  return (
    <>
      <nav className="hairline flex flex-none border-t bg-page pb-[env(safe-area-inset-bottom)]" aria-label="Panels">
        {items.map((x) => (
          <button key={x.name} type="button" className="relative flex h-14 flex-auto flex-col items-center justify-center gap-0.5 px-1 text-[13px] whitespace-nowrap text-soft [&_svg]:size-5" onClick={x.go}>
            {x.icon}{x.name}{!!x.n && <span className="absolute top-1 left-1/2 ml-2 rounded-full bg-accent px-1.5 text-[13px] leading-snug font-semibold text-on-accent">{x.n}<span className="sr-only"> new</span></span>}
          </button>
        ))}
      </nav>
      {sheet && (
        <Dialog id={`sheet-${sheet}`} title={{ players: 'Players', activity: 'Activity', trades: 'Trade', chat: 'Chat' }[sheet]} onClose={show(null)} bare>
          {sheet === 'players' ? <div className="px-3 pb-4"><Players s={s} /></div>
            : sheet === 'activity' ? <Feed s={s} className="h-[70dvh]" />
            : sheet === 'chat' ? <ChatPanel untitled className="h-[74dvh]" />
            : seat !== null && <div className="flex flex-col gap-1 pb-4"><Offers s={s} seat={seat} />{!s.over && <button type="button" className="btn btn-main mx-3" onClick={() => openDialog({ k: 'trade' })}><Handshake />New trade</button>}</div>}
        </Dialog>
      )}
    </>
  );
}
