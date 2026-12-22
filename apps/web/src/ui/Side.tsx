/** The panels beside the board: my position, the activity feed, my properties and the open offers. */
import { ArrowDown, ArrowLeftRight, Dices, Handshake, Home, Landmark as Bank, Lock, Skull, Sparkles, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOARD, fullSets, owned, prompt, spaceName, standings, whyNotTrade, worth, type GameState, type Trade } from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { inkOfToken } from '../art/colors.ts';
import { clockTime, count, cx, money } from '../lib/format.ts';
import { describe, FEED_KINDS, sideText, type FeedKind } from '../lib/describe.ts';
import { useGame } from '../store/game.ts';
import { act } from '../store/session.ts';
import { openDialog, useUi } from '../store/ui.ts';
import { Buildings, Cash, SETS, Swatch } from './bits.tsx';
import { rentNow } from './Deed.tsx';
import { Tabs } from './Dialog.tsx';

/** Cash, property and buildings as one bar. */
export function WorthBar({ s, p }: { s: GameState; p: number }) {
  const w = worth(s, p);
  const parts = [['Cash', w.cash, '#10b981'], ['Property', w.property, '#d4af37'], ['Buildings', w.buildings, '#7ea2d6']] as const;
  const sum = Math.max(1, w.cash + w.property + w.buildings);
  return (
    <div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>{parts.map(([k, v, c]) => v > 0 && <span key={k} style={{ width: `${(v / sum) * 100}%`, background: c }} />)}</div>
      <dl className="num mt-1.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-[12.5px]">
        {parts.map(([k, v, c]) => <div key={k} className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: c }} aria-hidden /><dt className="text-mist">{k}</dt><dd>{money(v, s.rules)}</dd></div>)}
        {w.owed > 0 && <div className="flex gap-1.5"><dt className="text-mist">Owed</dt><dd className="text-rust">{money(-w.owed, s.rules)}</dd></div>}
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
        <div><p className="text-[13px] text-mist">Your cash</p><p className="font-display text-[2rem] leading-none font-semibold"><Cash v={me.cash} s={s} /></p></div>
        <div className="text-right"><p className="text-[13px] text-mist">Net worth</p><p className="num mt-0.5 text-lg font-medium">{money(worth(s, seat).total, s.rules)}</p><p className="text-[12.5px] text-mist">{me.out ? 'Out of the match' : `${place}${['th', 'st', 'nd', 'rd'][place < 4 ? place : 0]} of ${s.players.length}`}</p></div>
      </div>
      <div className="mt-3"><WorthBar s={s} p={seat} /></div>
      {me.freeCards.length > 0 && <p className="mt-2 text-[12.5px] text-goldlit">You hold {count(me.freeCards.length, 'Get Out of Jail Free card')}.</p>}
      {!me.out && !s.over && (
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn btn-line btn-sm min-h-9 flex-1" onClick={() => openDialog({ k: 'portfolio', p: seat })}><Bank />Portfolio</button>
          {s.rules.trading && <button type="button" className="btn btn-line btn-sm min-h-9 flex-1" onClick={() => openDialog({ k: 'trade' })}><Handshake />Trade</button>}
        </div>
      )}
    </section>
  );
}

const ICONS: Record<FeedKind, LucideIcon> = { move: Dices, property: Home, money: Wallet, trade: ArrowLeftRight, jail: Lock, special: Sparkles, out: Skull };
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
      <div className="flex gap-1 px-3 pb-2" role="group" aria-label="Show">
        <button type="button" aria-pressed={only === 'all'} className={cx('rounded-md px-2 text-[13px]', only === 'all' ? 'bg-ridge' : 'text-mist hover:text-paper')} onClick={() => setOnly('all')}>All</button>
        {(Object.keys(FEED_KINDS) as FeedKind[]).map((k) => {
          const I = ICONS[k];
          return <button key={k} type="button" aria-pressed={only === k} aria-label={FEED_KINDS[k]} title={FEED_KINDS[k]} className={cx('grid h-8 flex-1 place-items-center rounded-md', only === k ? 'bg-ridge' : 'text-mist hover:text-paper')} onClick={() => setOnly(k)}><I className="size-4" /></button>;
        })}
      </div>
      <ol ref={list} data-testid="feed" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3 text-[13.5px]" tabIndex={0} aria-label="Activity" onScroll={(e) => { const el = e.currentTarget; setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}>
        {lines.length === 0 && <li className="text-mist">{only === 'all' ? 'The match is about to begin.' : `No ${FEED_KINDS[only].toLowerCase()} yet.`}</li>}
        {lines.map((l) => {
          const I = ICONS[l.kind];
          return (
            <li key={l.key} className={cx('flex gap-2 leading-snug', (l.kind === 'special' || l.kind === 'out') && 'text-goldlit')}>
              <I className="mt-[3px] size-3.5 flex-none" style={{ color: l.p === null ? '#94a3b8' : `color-mix(in oklab, ${inkOfToken(s.players[l.p]!.token)}, white 22%)` }} aria-hidden />
              <span className="min-w-0 flex-1">{l.text}</span>
              <time className="num flex-none text-[11.5px] text-mist">{clockTime(l.at)}</time>
            </li>
          );
        })}
      </ol>
      {!pinned && <button type="button" className="btn btn-line btn-sm absolute bottom-3 left-1/2 -translate-x-1/2 !bg-slate" onClick={() => { setPinned(true); down(); }}><ArrowDown />Latest</button>}
    </div>
  );
}

export function Assets({ s, seat }: { s: GameState; seat: number }) {
  const mine = new Set(owned(s, seat));
  if (mine.size === 0) return <p className="px-4 pb-4 text-mist">You own nothing yet. Land on a property to buy it.</p>;
  return (
    <ul className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-3">
      {SETS.filter((g) => g.spaces.some((i) => mine.has(i))).map((g) => {
        const have = g.spaces.filter((i) => mine.has(i));
        const full = have.length === g.spaces.length;
        return (
          <li key={g.key}>
            <p className="mb-0.5 flex justify-between px-1 text-[12.5px] text-mist"><span>{g.name}</span><span className={cx('num', full && 'font-medium text-goldlit')}>{full ? 'Complete' : `${have.length}/${g.spaces.length}`}</span></p>
            {have.map((i) => (
              <button key={i} type="button" className="flex min-h-9 w-full items-center gap-2 rounded-lg px-1.5 text-left hover:bg-slate" onClick={() => openDialog({ k: 'space', space: i })}>
                <Swatch i={i} className="h-5 w-2" /><span className={cx('min-w-0 flex-1 truncate', s.own[i]!.mortgaged && 'text-mist line-through')}>{spaceName(s.rules, i)}</span>
                <Buildings n={s.own[i]!.houses} /><span className="num text-[13px] text-fog">{s.own[i]!.mortgaged ? 'Mortgaged' : rentNow(s, i)}</span>
              </button>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

export const offersTo = (s: GameState | null, seat: number | null): Trade[] => (s && seat !== null ? s.trades.filter((t) => t.to === seat) : []);
export function Offers({ s, seat }: { s: GameState; seat: number }) {
  const rows = s.trades.filter((t) => t.to === seat || t.from === seat).sort((a, b) => b.id - a.id);
  const rest = s.trades.length - rows.length;
  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
      {rows.length === 0 && <p className="px-1 text-mist">No open offers.</p>}
      {rows.map((t) => {
        const mine = t.from === seat;
        const other = s.players[mine ? t.to : t.from]!;
        return (
          <div key={t.id} className={cx('rounded-xl border p-3', mine ? 'border-mist/20' : 'border-gold/45 bg-gold/6')}>
            <p className="flex items-center gap-2"><Avatar n={other.avatar} size="1.6rem" /><span>{mine ? <>Your offer to <b className="font-semibold">{other.name}</b></> : <><b className="font-semibold">{other.name}</b> offers you a trade</>}</span></p>
            <p className="mt-1.5 text-[13px] text-fog"><span className="text-mist">You get </span>{sideText(s, mine ? t.want : t.give)}<br /><span className="text-mist">You give </span>{sideText(s, mine ? t.give : t.want)}</p>
            <div className="mt-2 flex gap-2">{mine ? <button type="button" className="btn btn-line btn-sm" onClick={() => act({ t: 'cancel', id: t.id })}>Withdraw</button> : <button type="button" className="btn btn-gold btn-sm" onClick={() => openDialog({ k: 'offer', id: t.id })}>Review</button>}</div>
          </div>
        );
      })}
      {rest > 0 && <p className="px-1 text-[13px] text-mist">{count(rest, 'offer')} between other players.</p>}
    </div>
  );
}

export function SideTabs({ s, seat }: { s: GameState; seat: number | null }) {
  const tab = useUi((u) => u.tab);
  const n = offersTo(s, seat).length;
  const at = seat === null ? 'activity' : tab;
  return (
    <section className="panel flex min-h-0 flex-1 flex-col pt-2.5" aria-label="Match details">
      <Tabs label="Match details" className="px-2.5 pb-2" at={at} onPick={(t) => useUi.setState({ tab: t })}
        tabs={seat === null ? [{ id: 'activity', name: 'Activity' }] : [{ id: 'activity', name: 'Activity' }, { id: 'assets', name: 'My assets' }, { id: 'trades', name: <>Offers{n > 0 && <span className="ml-1.5 rounded-full bg-gold px-1.5 text-[11px] font-semibold text-abyss">{n}</span>}</> }]} />
      {at === 'activity' ? <Feed s={s} className="flex-1" /> : at === 'assets' ? <Assets s={s} seat={seat!} /> : <Offers s={s} seat={seat!} />}
    </section>
  );
}

/** What could be done with a property set right now: used to mark what can be developed. */
export const developable = (s: GameState, p: number): number[] => (s.rules.building ? fullSets(s, p).flatMap((g) => BOARD.filter((x) => x.group === g).map((x) => x.i)).filter((i) => (s.own[i]?.houses ?? 5) < 5) : []);
export const canManage = (s: GameState, p: number): boolean => { const q = prompt(s); return q.p === p && (q.k === 'roll' || q.k === 'end'); };
export const tradeProblem = (s: GameState, t: Trade): string | null => whyNotTrade(s, t);
