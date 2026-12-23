/** Everything that flies over the screen: money, reactions, cards, announcements, notices. */
import { AlertTriangle, Handshake, Info, Lock, Skull, Sparkles, Ticket, Trophy, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BOARDS, DECK_NAMES, groupName, groupSpaces, spaceName } from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { inkOfGroup } from '../art/colors.ts';
import { Mark } from '../art/Emblem.tsx';
import { Icon } from '../art/SpaceIcon.tsx';
import { cx, money } from '../lib/format.ts';
import { EVENT_TEXT, sideText } from '../lib/describe.ts';
import { REACTION_EMOJI, skip } from '../present/presenter.ts';
import { reducedMotion } from '../store/prefs.ts';
import { useGame, type Flight } from '../store/game.ts';
import { openDialog } from '../store/ui.ts';
import { offersTo } from './Side.tsx';

const middle = (sel: string): { x: number; y: number } | null => {
  // Dialogs and sheets may show the same person again: the last visible one is on top.
  const el = [...document.querySelectorAll(sel)].reverse().find((e) => e.getBoundingClientRect().width > 0);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.min(innerWidth - 30, Math.max(30, r.left + r.width / 2)), y: r.top + r.height / 2 };
};
const purse = (p: number | null) => middle(p === null ? '[data-purse=bank]' : `[data-purse="${p}"]`);

export function Flights() {
  const flights = useGame((g) => g.flights);
  return createPortal(<div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>{flights.map((f) => <Money key={f.key} f={f} />)}</div>, document.body);
}
function Money({ f }: { f: Flight }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cur = useGame((g) => g.shown?.rules);
  useEffect(() => {
    const el = ref.current!;
    const a = purse(f.from);
    const b = purse(f.to);
    if (!a || !b || reducedMotion()) return;
    const lift = Math.min(120, Math.hypot(b.x - a.x, b.y - a.y) / 4);
    const go = (x: number, y: number, k: number) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${k})`;
    el.style.visibility = 'visible';
    el.animate(
      [{ transform: go(a.x, a.y, 0.5), opacity: 0 }, { transform: go(a.x, a.y - 12, 1.05), opacity: 1, offset: 0.18 }, { transform: go((a.x + b.x) / 2, (a.y + b.y) / 2 - lift, 1.1), opacity: 1, offset: 0.55 }, { transform: go(b.x, b.y, 0.75), opacity: 0.9, offset: 0.92 }, { transform: go(b.x, b.y, 0.4), opacity: 0 }],
      { duration: 1000, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' },
    );
  }, [f]);
  return (
    <span ref={ref} className="num invisible absolute top-0 left-0 bill px-2.5 py-1 font-display text-[15px] font-semibold">{money(f.amount, cur)}</span>
  );
}

export function Reactions() {
  const list = useGame((g) => g.reactions);
  const players = useGame((g) => g.shown?.players);
  const name = (pid: string) => useGame.getState().room?.members.find((m) => m.pid === pid)?.name ?? '';
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {list.map((r) => {
        const seat = players?.findIndex((p) => p.pid === r.pid) ?? -1;
        return <Float key={r.key} k={r.key} emoji={REACTION_EMOJI[r.r] ?? ''} name={name(r.pid)} from={seat >= 0 ? purse(seat) : null} />;
      })}
    </div>,
    document.body,
  );
}
function Float({ k, emoji, name, from }: { k: number; emoji: string; name: string; from: { x: number; y: number } | null }) {
  const [at] = useState(() => ({ x: (from?.x ?? innerWidth / 2) + ((k * 37) % 60) - 30, y: from ? Math.max(90, from.y - 10) : innerHeight - 150 }));
  return (
    <span className="absolute flex flex-col items-center" style={{ left: at.x, top: at.y, translate: '-50% -50%' }}>
      <span className="flex flex-col items-center" style={{ animation: 'floatup 2.5s ease-out both' }}>
        <span className="text-5xl drop-shadow-lg" role="img" aria-label={`${name} reacts`}>{emoji}</span>
        <span className="mt-1 rounded-full border border-line bg-raised px-2 text-[13px] shadow-panel">{name}</span>
      </span>
    </span>
  );
}

/** A drawn card or an announcement, over the middle of the board. */
export function Centrepiece() {
  const card = useGame((g) => g.card);
  const banner = useGame((g) => g.banner);
  const s = useGame((g) => g.shown);
  if (!s) return null;
  if (card) {
    const p = s.players[card.p]!;
    return (
      <button type="button" className="card-veil" onClick={skip} aria-label="Continue">
        <span key={card.key} className="block w-[min(86%,21rem)] rounded-2xl p-1.5 text-left shadow-float @max-[35rem]/board:w-[96%] @max-[35rem]/board:p-1" style={{ background: `var(--${card.deck === 'chance' ? 'chance' : 'chest'})`, animation: 'spin3 .5s cubic-bezier(.2,1.3,.4,1) both' }}>
          <span className="flex items-center gap-2 px-3 pt-1 pb-1.5 font-display text-[16px] font-semibold whitespace-nowrap @max-[35rem]/board:px-2 @max-[35rem]/board:pt-0.5 @max-[35rem]/board:pb-1 @max-[35rem]/board:text-[15px]" style={{ color: 'var(--on-deck)' }}><Icon name={card.deck} className="size-5" />{DECK_NAMES[card.deck]}</span>
          <span className="flex min-h-38 flex-col rounded-xl bg-raised p-4 @max-[35rem]/board:min-h-28 @max-[35rem]/board:p-2.5" role="status">
            <span className="my-auto py-2 text-center font-display text-[19px] leading-snug font-medium text-balance @max-[35rem]/board:py-1 @max-[35rem]/board:text-[15.5px]">{card.text}</span>
            <span className="flex items-center gap-1.5 text-[13.5px] text-soft"><Avatar n={p.avatar} size="1.25rem" />{p.name} {card.kept ? 'keeps this card' : 'drew this card'}</span>
          </span>
        </span>
      </button>
    );
  }
  if (!banner) return null;
  const n = (p: number) => s.players[p]!.name;
  let icon: ReactNode = <Sparkles />;
  let title = '';
  let text: ReactNode = '';
  let tone = 'var(--highlight)';
  switch (banner.k) {
    case 'order': title = 'Turn order'; text = <span className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-2 [--face:1.7rem] @max-[35rem]/board:grid @max-[35rem]/board:grid-cols-[repeat(2,minmax(0,auto))] @max-[35rem]/board:gap-x-3 @max-[35rem]/board:[--face:1.35rem]">{banner.order.map((p, k) => <span key={p} className="flex min-w-0 items-center gap-1.5" style={{ animation: `rise .4s ${0.25 + k * 0.18}s both` }}><b className="num text-note">{k + 1}</b><Avatar n={s.players[p]!.avatar} size="var(--face)" /><span className="truncate">{n(p)}</span></span>)}</span>; icon = <Mark size="2rem" />; break;
    case 'event': title = EVENT_TEXT[banner.event].title; text = EVENT_TEXT[banner.event].text; break;
    case 'set': title = `${groupName(s.rules, banner.group)} complete`; text = `${n(banner.p)} owns ${groupSpaces(banner.group).length === 2 ? 'both' : 'all three'} ${BOARDS[s.rules.board].streets.toLowerCase()}${s.rules.building ? ' and can build houses' : ''}.`; icon = <Trophy />; tone = inkOfGroup(banner.group); break;
    case 'jail': title = 'Go to Jail'; text = banner.why === 'doubles' ? `${s.rules.doublesLimit === 3 ? 'Three doubles in a row' : 'Too many doubles'}. ${n(banner.p)} is locked up.` : `${n(banner.p)} is locked up.`; icon = <Lock />; tone = 'var(--soft)'; break;
    case 'pardon': title = 'Rent Pardon'; text = `${n(banner.p)} pays ${n(banner.to)} nothing for ${spaceName(s.rules, banner.space)}, and saves ${money(banner.amount, s.rules)}.`; icon = <Ticket />; tone = 'var(--good)'; break;
    case 'out': title = banner.why === 'forfeit' ? `${n(banner.p)} has left` : `${n(banner.p)} is bankrupt`; text = banner.by === null ? 'Everything goes back to the Bank.' : `${n(banner.by)} takes everything.`; icon = <Skull />; tone = 'var(--bad)'; break;
    case 'turn': title = 'Your turn'; icon = <Sparkles />; break;
  }
  return (
    <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center p-3 @max-[35rem]/board:p-1" role="status">
      <div key={banner.key} className="max-w-[94%] rounded-2xl border bg-surface px-7 py-5 text-center text-ink shadow-float @max-[35rem]/board:max-w-full @max-[35rem]/board:px-4 @max-[35rem]/board:py-3" style={{ borderColor: tone, borderTopWidth: 8, animation: 'rise .35s cubic-bezier(.2,1.4,.4,1)' }}>
        <span className="mx-auto mb-2 grid size-10 place-items-center text-soft @max-[35rem]/board:hidden [&_svg]:size-8">{icon}</span>
        <p className="font-display text-2xl font-semibold @max-[35rem]/board:text-xl">{title}</p>
        {text && <div className="mt-1 text-[14px] text-soft">{text}</div>}
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((g) => g.toasts);
  // In a popover, so notices are seen above an open dialog too.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  return (
    <div ref={ref} popover="manual" className="pointer-events-none fixed inset-x-0 top-14 bottom-auto m-0 w-full border-0 bg-transparent p-0 text-ink" aria-live="polite">
      <div className="flex flex-col items-center gap-2 px-3">
        {toasts.map((t) => (
          <p key={t.key} className={cx('flex max-w-md items-start gap-2 rounded-xl border px-4 py-2.5 shadow-float', t.tone === 'bad' ? 'border-bad bg-raised' : t.tone === 'warn' ? 'border-highlight bg-raised' : 'border-edge bg-raised')} style={{ animation: 'rise .2s' }}>
            {t.tone === 'info' ? <Info className="mt-0.5 size-4 flex-none text-faint" /> : <AlertTriangle className={cx('mt-0.5 size-4 flex-none', t.tone === 'bad' ? 'text-bad' : 'text-note')} />}{t.text}
          </p>
        ))}
      </div>
    </div>
  );
}

/** The newest offer to me that I haven't put aside. */
function useNewOffer() {
  const s = useGame((g) => g.live);
  const seat = useGame((g) => g.table?.seat ?? null);
  const [aside, set] = useState<number[]>([]);
  const t = offersTo(s, seat).filter((x) => !aside.includes(x.id)).at(-1);
  return s && t && !s.over ? { s, t, from: s.players[t.from]!, later: () => set([...aside, t.id]), review: () => openDialog({ k: 'offer', id: t.id }) } : null;
}
/** In the corner, over the activity. */
export function OfferAlert() {
  const o = useNewOffer();
  if (!o) return null;
  const { s, t, from } = o;
  return (
    <aside key={t.id} className="fixed right-3 bottom-3 z-30 w-88 rounded-2xl border border-highlight bg-surface p-3.5 shadow-float" style={{ animation: 'rise .3s' }} aria-label="Trade offer" data-testid="offer-alert">
      <div className="flex items-center gap-2.5">
        <Avatar n={from.avatar} size="2.1rem" />
        <p className="flex-1"><Handshake className="mr-1 inline size-4 text-note" /><b className="font-semibold">{from.name}</b> offers a trade</p>
        <button type="button" className="icon-btn" aria-label="Decide later" onClick={o.later}><X /></button>
      </div>
      <p className="mt-1.5 text-[14px] text-soft"><span className="text-faint">You get </span>{sideText(s, t.give)}<br /><span className="text-faint">You give </span>{sideText(s, t.want)}</p>
      <button type="button" className="btn btn-line btn-sm mt-2.5 w-full" onClick={o.review}>Review offer</button>
    </aside>
  );
}
/** On phones and tablets, in the top bar, where it covers neither the board nor a button. Once looked at, only the Trade button counts it. */
export function OfferNotice() {
  const o = useNewOffer();
  if (!o) return null;
  const { s, t, from } = o;
  return (
    <button key={t.id} type="button" className="flex h-11 min-w-0 items-center gap-2 rounded-xl border border-highlight bg-highlight/14 px-2.5 text-left leading-tight" style={{ animation: 'rise .3s' }} onClick={() => { o.review(); o.later(); }} data-offer data-testid="offer-alert">
      <Handshake className="size-5 flex-none text-note" />
      <span className="min-w-0">
        <span className="block truncate text-[14px]"><b className="font-semibold">{from.name}</b><span className="@max-[34rem]:hidden"> offers a trade</span></span>
        <span className="block truncate text-[13px] text-soft"><span className="@min-[34rem]:hidden">offers a trade</span><span className="@max-[34rem]:hidden">You get {sideText(s, t.give)}. You give {sideText(s, t.want)}.</span></span>
      </span>
    </button>
  );
}
