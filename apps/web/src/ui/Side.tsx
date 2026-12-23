/** The panels beside the board: my position, the activity feed and the open offers. */
import { ArrowDown, Building2, Dices, Handshake, Home, Lock, Skull, Sparkles, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { standings, worth, type GameState, type Trade } from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { inkOfToken } from '../art/colors.ts';
import { clockTime, count, cx, money } from '../lib/format.ts';
import { describe, FEED_KINDS, sideText, type FeedKind } from '../lib/describe.ts';
import { useGame } from '../store/game.ts';
import { act } from '../store/session.ts';
import { openDialog, useUi } from '../store/ui.ts';
import { Cash, HeldCards, SetBars } from './bits.tsx';
import { Tabs } from './Dialog.tsx';

/** Cash, property and buildings as one bar. */
export function WorthBar({ s, p }: { s: GameState; p: number }) {
  const w = worth(s, p);
  const parts = [['Cash', w.cash, 'var(--good)'], ['Property', w.property, 'var(--highlight)'], ['Buildings', w.buildings, 'var(--focus)']] as const;
  const sum = Math.max(1, w.cash + w.property + w.buildings);
  return (
    <div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>{parts.map(([k, v, c]) => v > 0 && <span key={k} style={{ width: `${(v / sum) * 100}%`, background: c }} />)}</div>
      <dl className="num mt-1.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-[13px]">
        {parts.map(([k, v, c]) => <div key={k} className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: c }} aria-hidden /><dt className="text-faint">{k}</dt><dd>{money(v, s.rules)}</dd></div>)}
        {w.owed > 0 && <div className="flex gap-1.5"><dt className="text-faint">Owed</dt><dd className="text-bad">{money(-w.owed, s.rules)}</dd></div>}
      </dl>
    </div>
  );
}

export function MyPosition({ s, seat }: { s: GameState; seat: number }) {
  const me = s.players[seat]!;
  const place = standings(s).indexOf(seat) + 1;
  return (
    <section className="panel p-4" aria-label="Your position">
      <div className="flex items-start justify-between">
        <div><p className="text-[13px] text-faint">Your cash</p><p className="font-display text-[2rem] leading-none font-semibold"><Cash v={me.cash} s={s} /></p></div>
        <div className="text-right"><p className="text-[13px] text-faint">Net worth</p><p className="num mt-0.5 text-lg leading-tight font-medium">{money(worth(s, seat).total, s.rules)}</p><p className="text-[13px] text-soft">{me.out ? 'Out of the match' : `${place}${['th', 'st', 'nd', 'rd'][place < 4 ? place : 0]} of ${s.players.length}`}</p></div>
      </div>
      {!me.out && <SetBars s={s} p={seat} large className="mt-3" />}
      <HeldCards s={s} p={seat} className="mt-3" />
      {!me.out && !s.over && (
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn btn-line btn-sm flex-auto" onClick={() => openDialog({ k: 'portfolio', p: seat })}><Building2 />My properties</button>
          {s.rules.trading && <button type="button" className="btn btn-line btn-sm flex-auto" onClick={() => openDialog({ k: 'trade' })}><Handshake />Trade</button>}
        </div>
      )}
    </section>
  );
}

const ICONS: Record<FeedKind, LucideIcon> = { move: Dices, property: Home, money: Wallet, trade: Handshake, jail: Lock, special: Sparkles, out: Skull };
export function Feed({ s, className = '' }: { s: GameState; className?: string }) {
  const feed = useGame((g) => g.feed);
  const [only, setOnly] = useState<FeedKind | 'all'>('all');
  const list = useRef<HTMLOListElement>(null);
  const [pinned, setPinned] = useState(true);
  const lines = useMemo(() => feed.flatMap((f, k) => {
    const l = describe(f.e, s);
    return l && (only === 'all' || l.kind === only) ? [{ ...l, at: f.at, key: `${f.seq}.${k}` }] : [];
  }).slice(-250), [feed, only, s.players.length]);
  const down = () => { if (list.current) list.current.scrollTop = list.current.scrollHeight; };
  useEffect(() => { if (pinned) down(); }, [lines, pinned]);
  return (
    <div className={cx('relative flex min-h-0 flex-col', className)}>
      <label className="flex items-center gap-2 px-3 pb-2 text-[14px] text-soft">
        Show
        <select className="field field-sm min-w-0 flex-1" value={only} onChange={(e) => setOnly(e.target.value as FeedKind | 'all')}>
          <option value="all">Everything</option>
          {(Object.keys(FEED_KINDS) as FeedKind[]).map((k) => <option key={k} value={k}>{FEED_KINDS[k]}</option>)}
        </select>
      </label>
      <ol ref={list} data-testid="feed" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3 text-[14px]" tabIndex={0} aria-label="Activity" onScroll={(e) => { const el = e.currentTarget; setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}>
        {lines.length === 0 && <li className="text-faint">{only === 'all' ? 'The match is about to begin.' : 'Nothing like this yet.'}</li>}
        {lines.map((l) => {
          const I = ICONS[l.kind];
          return (
            <li key={l.key} className={cx('flex gap-2 leading-snug', (l.kind === 'special' || l.kind === 'out') && 'text-note')}>
              <I className="mt-[3px] size-3.5 flex-none" style={{ color: l.p === null ? 'var(--faint)' : inkOfToken(s.players[l.p]!.token) }} aria-hidden />
              <span className="min-w-0 flex-1">{l.text}</span>
              <time className="num flex-none text-[13px] text-faint">{clockTime(l.at)}</time>
            </li>
          );
        })}
      </ol>
      {!pinned && <button type="button" className="btn btn-line btn-sm absolute bottom-3 left-1/2 -translate-x-1/2 !bg-raised" onClick={() => { setPinned(true); down(); }}><ArrowDown />Latest</button>}
    </div>
  );
}

export const offersTo = (s: GameState | null, seat: number | null): Trade[] => (s && seat !== null ? s.trades.filter((t) => t.to === seat) : []);
export function Offers({ s, seat }: { s: GameState; seat: number }) {
  const rows = s.trades.filter((t) => t.to === seat || t.from === seat).sort((a, b) => b.id - a.id);
  const rest = s.trades.length - rows.length;
  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
      {rows.length === 0 && <p className="px-1 pb-2 text-soft">No open offers. When someone offers you a trade, it shows up here.</p>}
      {rows.map((t, k) => {
        const mine = t.from === seat;
        const other = s.players[mine ? t.to : t.from]!;
        return (
          <div key={t.id} className={cx('rounded-xl border p-3', mine ? 'border-line' : 'border-highlight bg-highlight/6')}>
            <p className="flex items-center gap-2"><Avatar n={other.avatar} size="1.6rem" /><span>{mine ? <>Your offer to <b className="font-semibold">{other.name}</b></> : <><b className="font-semibold">{other.name}</b> offers you a trade</>}</span></p>
            <p className="mt-1.5 text-[14px] text-soft"><span className="text-faint">You get </span>{sideText(s, mine ? t.want : t.give)}<br /><span className="text-faint">You give </span>{sideText(s, mine ? t.give : t.want)}</p>
            <div className="mt-2 flex gap-2">{mine ? <button type="button" className="btn btn-line btn-sm" onClick={() => act({ t: 'cancel', id: t.id })}>Withdraw</button> : <button type="button" className={cx('btn btn-sm', k ? 'btn-line' : 'btn-main')} onClick={() => openDialog({ k: 'offer', id: t.id })}>Review</button>}</div>
          </div>
        );
      })}
      {rest > 0 && <p className="px-1 text-[13px] text-faint">{count(rest, 'offer')} between other players.</p>}
    </div>
  );
}

export function SideTabs({ s, seat, className = '' }: { s: GameState; seat: number | null; className?: string }) {
  const tab = useUi((u) => u.tab);
  const n = offersTo(s, seat).length;
  const trades = seat !== null && s.rules.trading;
  const at = trades ? tab : 'activity';
  return (
    <section className={cx('panel flex min-h-0 flex-1 flex-col pt-2.5', className)} aria-label="Match details">
      <Tabs label="Match details" className="px-2.5 pb-2" at={at} onPick={(t) => useUi.setState({ tab: t })}
        tabs={[{ id: 'activity', name: 'Activity' }, ...(trades ? [{ id: 'trades' as const, name: <>Offers{n > 0 && <span className="ml-1.5 rounded-full bg-accent px-1.5 text-[13px] font-semibold text-on-accent">{n}</span>}</> }] : [])]} />
      {at === 'activity' ? <Feed s={s} className="flex-1" /> : <Offers s={s} seat={seat!} />}
    </section>
  );
}

