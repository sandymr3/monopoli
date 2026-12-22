/** Everything that flies over the screen: money, reactions, cards, announcements, notices. */
import { AlertTriangle, Handshake, Info, Lock, Skull, Sparkles, Trophy, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DECK_NAMES, GROUP_NAMES } from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { GROUP_INK } from '../art/colors.ts';
import { Mark } from '../art/Globe.tsx';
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
    <span ref={ref} className="num invisible absolute top-0 left-0 rounded-md border border-[#0b5f43] bg-[#e4f3e6] px-2.5 py-1 font-display text-[15px] font-semibold text-[#0b4a35] shadow-lg" style={{ boxShadow: 'inset 0 0 0 2px #e4f3e6, inset 0 0 0 3px #0b5f4355, 3px 3px 0 #bcd9c2, 0 10px 20px -6px #000a' }}>{money(f.amount, cur)}</span>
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
        <span className="mt-1 rounded-full bg-navy/90 px-2 text-[12px]">{name}</span>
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
      <button type="button" className="absolute inset-0 z-20 grid place-items-center bg-[#f8f7f2b8] backdrop-blur-[2px]" onClick={skip} aria-label="Continue" style={{ perspective: 900, animation: 'fade .2s' }}>
        <span key={card.key} className="block w-[min(84%,21rem)] rounded-2xl p-2 text-left shadow-2xl shadow-black/50" style={{ background: card.deck === 'chance' ? '#c0651d' : '#20518a', animation: 'spin3 .5s cubic-bezier(.2,1.3,.4,1) both' }}>
          <span className="skin-paper flex min-h-40 flex-col rounded-xl p-4 max-sm:min-h-28 max-sm:p-3" role="status">
            <span className="flex items-center justify-between font-display text-[15px] font-semibold" style={{ color: card.deck === 'chance' ? '#a14f10' : '#20518a' }}>{DECK_NAMES[card.deck]}<Mark size="1.4rem" /></span>
            <span className="my-auto py-2 text-center font-display text-[19px] leading-snug font-medium max-sm:text-[16px]">{card.text}</span>
            <span className="flex items-center gap-1.5 text-[13px] text-[#46536a]"><Avatar n={p.avatar} size="1.25rem" />{p.name}{card.kept && ' keeps this card'}</span>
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
  let tone = '#d4af37';
  switch (banner.k) {
    case 'order': title = 'Turn order'; text = <span className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-2">{banner.order.map((p, k) => <span key={p} className="flex items-center gap-1.5" style={{ animation: `rise .4s ${0.25 + k * 0.18}s both` }}><b className="num text-goldlit">{k + 1}</b><Avatar n={s.players[p]!.avatar} size="1.7rem" />{n(p)}</span>)}</span>; icon = <Mark size="2rem" />; break;
    case 'event': title = EVENT_TEXT[banner.event].title; text = EVENT_TEXT[banner.event].text; break;
    case 'set': title = `${GROUP_NAMES[banner.group]} complete`; text = `${n(banner.p)} owns every ${GROUP_NAMES[banner.group].toLowerCase()} street and can build.`; icon = <Trophy />; tone = GROUP_INK[banner.group]; break;
    case 'jail': title = 'Go to Jail'; text = banner.why === 'doubles' ? `${s.rules.doublesLimit === 3 ? 'Three doubles in a row' : 'Too many doubles'}. ${n(banner.p)} is locked up.` : `${n(banner.p)} is locked up.`; icon = <Lock />; tone = '#dd8427'; break;
    case 'out': title = banner.why === 'forfeit' ? `${n(banner.p)} has left` : `${n(banner.p)} is bankrupt`; text = banner.by === null ? 'Everything goes back to the Bank.' : `${n(banner.by)} takes everything.`; icon = <Skull />; tone = '#c23a30'; break;
    case 'turn': title = 'Your turn'; icon = <Sparkles />; break;
  }
  return (
    <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center p-3" role="status">
      <div key={banner.key} className="max-w-[94%] rounded-2xl border bg-navy px-7 py-5 text-center text-paper shadow-2xl shadow-black/60 max-sm:px-4 max-sm:py-3" style={{ borderColor: tone, animation: 'rise .35s cubic-bezier(.2,1.4,.4,1)' }}>
        <span className="mx-auto mb-2 grid size-12 place-items-center rounded-full max-sm:hidden [&_svg]:size-6" style={{ background: tone, color: '#fff' }}>{icon}</span>
        <p className="font-display text-2xl font-semibold max-sm:text-xl">{title}</p>
        {text && <div className="mt-1 text-[14px] text-fog">{text}</div>}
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
    <div ref={ref} popover="manual" className="pointer-events-none fixed inset-x-0 top-14 bottom-auto m-0 w-full border-0 bg-transparent p-0 text-paper" aria-live="polite">
      <div className="flex flex-col items-center gap-2 px-3">
        {toasts.map((t) => (
          <p key={t.key} className={cx('flex max-w-md items-start gap-2 rounded-xl border px-4 py-2.5 shadow-xl shadow-black/50', t.tone === 'bad' ? 'border-rust/50 bg-[#33191d]' : t.tone === 'warn' ? 'border-gold/60 bg-[#2c2613]' : 'border-mist/30 bg-slate')} style={{ animation: 'rise .2s' }}>
            {t.tone === 'info' ? <Info className="mt-0.5 size-4 flex-none text-mist" /> : <AlertTriangle className={cx('mt-0.5 size-4 flex-none', t.tone === 'bad' ? 'text-rust' : 'text-goldlit')} />}{t.text}
          </p>
        ))}
      </div>
    </div>
  );
}

/** A new offer for me: shown beside the game, never in the way of the dice. */
export function OfferAlert() {
  const s = useGame((g) => g.live);
  const seat = useGame((g) => g.table?.seat ?? null);
  const [closed, setClosed] = useState<number[]>([]);
  const t = offersTo(s, seat).filter((x) => !closed.includes(x.id)).at(-1);
  if (!t || !s || s.over) return null;
  const from = s.players[t.from]!;
  return (
    <aside key={t.id} className="fixed right-3 bottom-20 z-30 max-[899px]:top-28 max-[899px]:bottom-auto w-[min(22rem,calc(100vw-24px))] rounded-2xl border border-gold/60 bg-navy p-3.5 shadow-2xl shadow-black/70" style={{ animation: 'rise .3s' }} aria-label="Trade offer" data-testid="offer-alert">
      <div className="flex items-center gap-2.5">
        <Avatar n={from.avatar} size="2.1rem" />
        <p className="flex-1"><Handshake className="mr-1 inline size-4 text-goldlit" /><b className="font-semibold">{from.name}</b> offers a trade</p>
        <button type="button" className="icon-btn" aria-label="Decide later" onClick={() => setClosed([...closed, t.id])}><X /></button>
      </div>
      <p className="mt-1.5 text-[13px] text-fog"><span className="text-mist">You get </span>{sideText(s, t.give)}<br /><span className="text-mist">You give </span>{sideText(s, t.want)}</p>
      <button type="button" className="btn btn-gold btn-sm mt-2.5 min-h-9 w-full" onClick={() => openDialog({ k: 'offer', id: t.id })}>Review offer</button>
    </aside>
  );
}
