import { AlertTriangle, ArrowLeftRight, Building2, Handshake, KeyRound, Minus, Plus, Scale } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import {
  assetValue, BOARD, buildCost, fullSets, groupBuilt, housesLeft, JAIL, owned, ownerOf, priceOf, sellValue, siblings, spaceName, transferFee, unmortgageCost, whyNotBuild, whyNotMortgage, whyNotSell, whyNotTrade, whyNotUnmortgage, worth,
  type GameState, type Side, type Trade,
} from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { inkOf } from '../art/colors.ts';
import { Landmark } from '../art/Landmark.tsx';
import { Token } from '../art/Token.tsx';
import { count, cx, money } from '../lib/format.ts';
import { useGame } from '../store/game.ts';
import { act } from '../store/session.ts';
import { closeDialog, openDialog } from '../store/ui.ts';
import { Buildings, Cash, SETS, Swatch } from './bits.tsx';
import { Deed, rentNow } from './Deed.tsx';
import { Dialog } from './Dialog.tsx';
import { WorthBar } from './Side.tsx';

/** A button that explains why it can't be used. */
function Do({ why, onClick, children, className = 'btn btn-line' }: { why: string | null; onClick: () => void; children: ReactNode; className?: string }) {
  return <button type="button" className={className} disabled={why !== null} title={why ?? undefined} onClick={onClick}>{children}</button>;
}

export function PropertyActions({ s, seat, i, small }: { s: GameState; seat: number; i: number; small?: boolean }) {
  const o = s.own[i]!;
  const m = (n: number) => money(n, s.rules);
  const street = BOARD[i]!.kind === 'street';
  const whyBuild = whyNotBuild(s, seat, i);
  const whySell = whyNotSell(s, seat, i);
  const size = small ? 'btn btn-line btn-sm' : 'btn btn-line';
  const set = street && siblings(i).every((j) => ownerOf(s, j) === seat);
  const why = set && whyBuild ? whyBuild : o.mortgaged ? whyNotUnmortgage(s, seat, i) : null;
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {set && o.houses < 5 && <Do why={whyBuild} className={small ? 'btn btn-main btn-sm' : 'btn btn-main'} onClick={() => act({ t: 'build', space: i })}><Plus />{o.houses === 4 ? 'Hotel' : 'House'} {m(buildCost(s, i))}</Do>}
        {o.houses > 0 && <Do why={whySell} className={size} onClick={() => act({ t: 'sell', space: i })}><Minus />Sell +{m(sellValue(s, i))}</Do>}
        {!small && o.houses > 0 && <Do why={null} className={size} onClick={() => act({ t: 'sellGroup', space: i })}>Sell all buildings of this colour</Do>}
        {o.mortgaged ? <Do why={whyNotUnmortgage(s, seat, i)} className={size} onClick={() => act({ t: 'unmortgage', space: i })}>Pay off {m(unmortgageCost(s, i))}</Do>
          : o.houses === 0 && s.rules.mortgages && <Do why={whyNotMortgage(s, seat, i)} className={size} onClick={() => act({ t: 'mortgage', space: i })}>Mortgage +{m(BOARD[i]!.mortgage)}</Do>}
      </div>
      {!small && why && <p className="mt-2 text-[13px] text-mist">{why}</p>}
    </div>
  );
}

const ABOUT: Partial<Record<string, (s: GameState) => string>> = {
  go: (s) => `Collect ${money(s.rules.goSalary, s.rules)} each time you pass${s.rules.goDouble ? ', and twice that for landing here' : ' or land here'}.`,
  chance: () => 'Draw a Chance card and do what it says.',
  fund: () => 'Draw a Community Fund card and do what it says.',
  jail: (s) => `Landing here is just a visit. A player sent to Jail leaves by rolling doubles within ${count(s.rules.jailTries, 'try', 'tries')}${s.rules.jailPayAnytime ? `, by paying ${money(s.rules.jailFee, s.rules)}` : ''}${s.rules.jailCards ? ', or with a Get Out of Jail Free card' : ''}.`,
  parking: (s) => (s.rules.parkingReward ? `Land here to win the jackpot: ${money(s.pot, s.rules)}.` : s.rules.eventSpaces ? 'Land here to start a random event.' : 'A free rest. Nothing happens here.'),
  gotojail: () => 'Go directly to Jail. You don’t pass GO or collect a salary.',
};

export function SpaceDialog({ i }: { i: number }) {
  const s = useGame((g) => g.shown)!;
  const seat = useGame((g) => g.table?.seat ?? null);
  const sp = BOARD[i]!;
  const name = spaceName(s.rules, i);
  if (!sp.price) {
    const text = sp.kind === 'tax' ? `Pay ${money(i === 4 ? s.rules.incomeTax : s.rules.luxuryTax, s.rules)} ${s.rules.parkingReward && s.rules.parkingPot ? 'into the Free Parking jackpot' : 'to the Bank'}.` : ABOUT[sp.kind]?.(s);
    return <Dialog id="space" title={name} width="24rem" onClose={closeDialog}><div className="flex items-center gap-4"><Landmark i={i} className="size-14 flex-none text-goldlit" /><p className="text-[15px] text-fog">{text}</p></div></Dialog>;
  }
  const o = s.own[i];
  const owner = o ? s.players[o.owner]! : null;
  const price = priceOf(s, i);
  return (
    <Dialog id="space" title={name} width="26rem" onClose={closeDialog}>
      <Deed i={i} s={s} />
      {owner && o ? (
        <>
          <button type="button" className="mt-4 flex w-full items-center gap-3 rounded-xl border border-mist/20 p-2.5 text-left hover:border-mist/50" onClick={() => openDialog({ k: 'portfolio', p: owner.id })}>
            <span className="relative"><Avatar n={owner.avatar} size="2.4rem" /><Token token={owner.token} size="1.2rem" className="absolute -right-1.5 -bottom-1.5" /></span>
            <span className="flex-1">{owner.id === seat ? 'You own this' : `Owned by ${owner.name}`}<span className="block text-[13px] text-mist">Has earned {money(o.earned, s.rules)} in rent</span></span>
            <span className="text-right"><span className="num font-display text-lg font-semibold">{o.mortgaged ? 'Mortgaged' : rentNow(s, i)}</span><span className="flex items-center justify-end gap-1 text-[12.5px] text-mist">{o.houses > 0 ? <Buildings n={o.houses} /> : o.mortgaged ? 'no rent' : 'rent now'}</span></span>
          </button>
          <div className="mt-3">
            {owner.id === seat ? <PropertyActions s={s} seat={seat} i={i} /> : seat !== null && !s.players[seat]!.out && s.rules.trading && !s.over ? (
              <Do why={sp.group && groupBuilt(s, i) ? 'Buildings of this colour must be sold before it can be traded.' : null} className="btn btn-main w-full" onClick={() => openDialog({ k: 'trade', to: owner.id, want: [i] })}><Handshake />Offer a trade for it</Do>
            ) : null}
          </div>
        </>
      ) : <p className="num mt-4 flex items-baseline justify-between rounded-xl border border-mist/20 px-4 py-3"><span className="text-fog">Not owned. Price</span><span className="font-display text-xl font-semibold">{money(price, s.rules)}</span></p>}
    </Dialog>
  );
}

export function PortfolioDialog({ p }: { p: number }) {
  const s = useGame((g) => g.shown)!;
  const seat = useGame((g) => g.table?.seat ?? null);
  const [all, setAll] = useState(false);
  const me = s.players[p]!;
  const mine = owned(s, p);
  const have = new Set(mine);
  const own = p === seat && !me.out && !s.over;
  const m = (n: number) => money(n, s.rules);
  const spent = mine.reduce((n, i) => n + BOARD[i]!.price, 0);
  const sets = fullSets(s, p);
  const grow = mine.filter((i) => BOARD[i]!.group && sets.includes(BOARD[i]!.group!) && s.own[i]!.houses < 5 && s.rules.building).length;
  const facts: [string, string][] = [
    ['Properties', String(mine.length)], ['Complete colours', String(sets.length)], ['Can be developed', String(grow)], ['Mortgaged', String(mine.filter((i) => s.own[i]!.mortgaged).length)],
    ['Purchase value', m(spent)], ['In buildings', m(worth(s, p).buildings)], ['Portfolio value', m(mine.reduce((n, i) => n + assetValue(s, i), 0))], ['Rent collected', m(me.stats.rentIn)],
  ];
  const bank = housesLeft(s);
  const groups = SETS.filter((g) => all || g.spaces.some((i) => have.has(i)));
  return (
    <Dialog id="portfolio" title={`${me.name}’s portfolio`} width="54rem" onClose={closeDialog}
      heading={
        <div className="flex items-center gap-3">
          <span className="relative"><Avatar n={me.avatar} size="3rem" /><Token token={me.token} size="1.5rem" className="absolute -right-2 -bottom-1.5" /></span>
          <div className="ml-1 min-w-0"><h2 className="truncate text-xl leading-tight">{p === seat ? 'Your portfolio' : me.name}</h2><p className="truncate text-[13px] text-mist">{me.out ? 'Out of the match' : `${me.jailed ? 'In Jail' : me.pos === JAIL ? 'Visiting Jail' : `On ${spaceName(s.rules, me.pos)}`}${me.freeCards.length ? `, holds ${count(me.freeCards.length, 'jail card')}` : ''}`}</p></div>
        </div>
      }
      footer={p !== seat && seat !== null && !me.out && !s.players[seat]!.out && s.rules.trading && !s.over && <button type="button" className="btn btn-main" onClick={() => openDialog({ k: 'trade', to: p })}><Handshake />Propose a trade</button>}>
      <div className="grid gap-4 rounded-xl border border-mist/15 bg-abyss/50 p-4 sm:grid-cols-[13rem_1fr]">
        <div><p className="text-[13px] text-mist">Cash</p><p className="font-display text-3xl leading-tight font-semibold"><Cash v={me.cash} s={s} /></p><p className="num text-[13px] text-mist">Net worth {m(worth(s, p).total)}</p><div className="mt-2"><WorthBar s={s} p={p} /></div></div>
        <dl className="num grid grid-cols-2 gap-x-4 gap-y-2.5 min-[480px]:grid-cols-4">{facts.map(([k, v]) => <div key={k}><dt className="text-[12.5px] leading-tight text-mist">{k}</dt><dd className="font-display text-[17px] font-medium">{v}</dd></div>)}</dl>
      </div>
      <div className="mt-4 mb-2 flex items-center justify-between gap-3">
        <p className="text-[13px] text-mist">{own && s.rules.building ? `The Bank has ${count(bank.houses, 'house')} and ${count(bank.hotels, 'hotel')} left.` : ''}</p>
        <button type="button" className="btn btn-quiet btn-sm" aria-pressed={all} onClick={() => setAll(!all)}>{all ? 'Only what is owned' : 'Show every set'}</button>
      </div>
      {groups.length === 0 && <p className="rounded-xl border border-dashed border-mist/25 p-6 text-center text-mist">{p === seat ? 'You own' : `${me.name} owns`} no properties yet.</p>}
      <div className="grid items-start gap-3 md:grid-cols-2">
        {groups.map((g) => {
          const n = g.spaces.filter((i) => have.has(i)).length;
          const full = n === g.spaces.length;
          return (
            <section key={g.key} className={cx('overflow-hidden rounded-xl border', full ? 'border-gold/55' : 'border-mist/18')} aria-label={g.name}>
              <header className="flex items-center gap-2 px-3 py-2" style={{ background: `color-mix(in oklab, ${inkOf(g.spaces[0]!)}, #101827 55%)` }}>
                <Swatch i={g.spaces[0]!} className="h-4 w-2.5" /><h3 className="flex-1 text-[15px]">{g.name}</h3>
                <span className="num text-[13px] font-medium">{n}/{g.spaces.length}{full && ' complete'}</span>
              </header>
              <ul className="divide-y divide-mist/12">
                {g.spaces.map((i) => {
                  const o = s.own[i];
                  const holder = o ? s.players[o.owner]! : null;
                  return (
                    <li key={i} className={cx('px-3 py-2', !have.has(i) && 'opacity-60')}>
                      <div className="flex min-h-8 items-center gap-2">
                        <Landmark i={i} className="size-6 flex-none text-fog" />
                        <button type="button" className="min-w-0 flex-1 truncate text-left font-medium underline decoration-transparent underline-offset-4 hover:decoration-mist" onClick={() => openDialog({ k: 'space', space: i })}>{spaceName(s.rules, i)}</button>
                        {o && <Buildings n={o.houses} />}
                        <span className="num text-[13px] text-fog">{!o ? m(BOARD[i]!.price) : holder!.id !== p ? holder!.name : o.mortgaged ? 'Mortgaged' : `Rent ${rentNow(s, i)}`}</span>
                      </div>
                      {own && have.has(i) && <div className="mt-1 pl-8"><PropertyActions s={s} seat={p} i={i} small /></div>}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </Dialog>
  );
}

// --- Trading ------------------------------------------------------------------------------------

const EMPTY: Side = { cash: 0, spaces: [], cards: 0 };
const valueOf = (s: GameState, x: Side): number => x.cash + x.spaces.reduce((n, i) => n + assetValue(s, i), 0) + x.cards * s.rules.jailFee;

export function TradeDialog({ d }: { d: { to?: number; want?: number[]; give?: number[]; counter?: { id: number; give: Side; want: Side } } }) {
  const s = useGame((g) => g.live)!;
  const seat = useGame((g) => g.table?.seat ?? null)!;
  const others = s.order.filter((p) => p !== seat && !s.players[p]!.out);
  const [to, setTo] = useState(d.to ?? others[0] ?? 0);
  const [give, setGive] = useState<Side>(d.counter?.give ?? { ...EMPTY, spaces: d.give ?? [] });
  const [want, setWant] = useState<Side>(d.counter?.want ?? { ...EMPTY, spaces: d.want ?? [] });
  const [review, setReview] = useState(false);
  const them = s.players[to]!;
  const why = whyNotTrade(s, { from: seat, to, give, want });
  const out = valueOf(s, give);
  const back = valueOf(s, want);
  const fee = transferFee(s, want.spaces);
  const pick = (p: number) => { setTo(p); setWant(EMPTY); setReview(false); };
  return (
    <Dialog id="trade" title={d.counter ? `Counteroffer to ${them.name}` : 'Propose a trade'} width="52rem" onClose={closeDialog}
      footer={
        <>
          <p className="mr-auto min-w-0 flex-1 basis-60 text-[13px] text-mist" role="status">{why ?? (review ? 'Sending it confirms your side. It goes through if they accept.' : `By list price you give ${money(out, s.rules)} and get ${money(back, s.rules)}.`)}</p>
          {review ? <><button type="button" className="btn btn-line" onClick={() => setReview(false)}>Change</button><button type="button" className="btn btn-gold" disabled={!!why} onClick={() => { act({ t: 'offer', to, give, want, ...(d.counter && { counterTo: d.counter.id }) }); closeDialog(); }}><Handshake />Send offer</button></>
            : <button type="button" className="btn btn-main" disabled={!!why} onClick={() => setReview(true)}>Review offer</button>}
        </>
      }>
      {!d.counter && others.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Trade with">
          {others.map((p) => <button key={p} type="button" role="radio" aria-checked={p === to} className={cx('flex items-center gap-2 rounded-xl border py-1.5 pr-3 pl-1.5', p === to ? 'border-gold bg-gold/12' : 'border-mist/20 hover:border-mist/50')} onClick={() => pick(p)}><Avatar n={s.players[p]!.avatar} size="1.75rem" />{s.players[p]!.name}</button>)}
        </div>
      )}
      {review ? <Terms s={s} give={give} want={want} name={them.name} fee={fee} /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <SidePicker s={s} p={seat} title="You give" side={give} onChange={setGive} />
          <SidePicker s={s} p={to} title={`${them.name} gives`} side={want} onChange={setWant} />
        </div>
      )}
    </Dialog>
  );
}

function SidePicker({ s, p, title, side, onChange }: { s: GameState; p: number; title: string; side: Side; onChange: (x: Side) => void }) {
  const me = s.players[p]!;
  const mine = owned(s, p);
  const flip = (i: number) => onChange({ ...side, spaces: side.spaces.includes(i) ? side.spaces.filter((x) => x !== i) : [...side.spaces, i] });
  const max = Math.max(0, me.cash);
  return (
    <section className="rounded-xl border border-mist/20 p-3.5" aria-label={title}>
      <h3 className="flex items-center gap-2 text-[16px]"><Avatar n={me.avatar} size="1.6rem" />{title}</h3>
      <label className="mt-3 flex items-center gap-3">
        <span className="text-[13px] text-mist">Cash</span>
        <input type="range" aria-label={`${title}: cash`} min={0} max={max} step={max > 400 ? 10 : 1} value={Math.min(side.cash, max)} style={{ '--at': `${max ? (Math.min(side.cash, max) / max) * 100 : 0}%` } as React.CSSProperties} onChange={(e) => onChange({ ...side, cash: Number(e.target.value) })} />
        <span className="relative flex-none"><span className="absolute top-1/2 left-2.5 -translate-y-1/2 text-mist">{s.rules.currency}</span><input type="number" inputMode="numeric" aria-label={`${title}: exact cash`} className="field num !min-h-9 !w-25 !pl-6 !text-[15px]" min={0} max={max} value={side.cash || ''} placeholder="0" onChange={(e) => onChange({ ...side, cash: Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))) })} /></span>
      </label>
      {me.freeCards.length > 0 && (
        <label className="mt-2 flex items-center gap-2 rounded-lg px-1 py-1"><KeyRound className="size-4 text-goldlit" /><span className="flex-1">Get Out of Jail Free cards</span>
          <select className="field num !min-h-9 !w-18" value={side.cards} onChange={(e) => onChange({ ...side, cards: Number(e.target.value) })}>{Array.from({ length: me.freeCards.length + 1 }, (_, n) => <option key={n}>{n}</option>)}</select></label>
      )}
      <ul className="mt-2 max-h-72 space-y-0.5 overflow-y-auto">
        {mine.length === 0 && <li className="px-1 py-3 text-mist">No properties.</li>}
        {SETS.flatMap((g) => g.spaces.filter((i) => mine.includes(i))).map((i) => {
          const locked = !!BOARD[i]!.group && groupBuilt(s, i);
          const on = side.spaces.includes(i);
          return (
            <li key={i}>
              <label className={cx('flex min-h-10 items-center gap-2.5 rounded-lg px-2', on ? 'bg-emerald/14' : 'hover:bg-slate', locked && 'opacity-45')} title={locked ? 'Sell the buildings of this colour first' : undefined}>
                <input type="checkbox" className="size-4.5 accent-[#10b981]" checked={on} disabled={locked} onChange={() => flip(i)} />
                <Swatch i={i} className="h-5 w-2" /><span className="min-w-0 flex-1 truncate">{spaceName(s.rules, i)}</span>
                {s.own[i]!.mortgaged && <span className="chip">Mortgaged</span>}<Buildings n={s.own[i]!.houses} /><span className="num text-[13px] text-mist">{money(BOARD[i]!.price, s.rules)}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Terms({ s, give, want, name, fee }: { s: GameState; give: Side; want: Side; name: string; fee: number }) {
  const rows = (x: Side) => (
    <ul className="mt-2 space-y-1.5">
      {x.cash > 0 && <li className="num font-display text-2xl font-semibold">{money(x.cash, s.rules)}</li>}
      {x.spaces.map((i) => <li key={i} className="flex items-center gap-2"><Swatch i={i} className="h-5 w-2" /><span className="flex-1">{spaceName(s.rules, i)}</span>{s.own[i]?.mortgaged && <span className="chip">Mortgaged</span>}<span className="num text-[13px] text-mist">{money(BOARD[i]!.price, s.rules)}</span></li>)}
      {x.cards > 0 && <li className="flex items-center gap-2"><KeyRound className="size-4 text-goldlit" />{count(x.cards, 'Get Out of Jail Free card')}</li>}
      {x.cash === 0 && x.spaces.length === 0 && x.cards === 0 && <li className="text-mist">Nothing</li>}
    </ul>
  );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <section className="self-stretch rounded-xl border border-rust/35 p-4"><h3 className="text-[15px] text-rust">You give {name}</h3>{rows(give)}</section>
        <ArrowLeftRight className="mx-auto size-6 text-mist max-sm:rotate-90" aria-hidden />
        <section className="self-stretch rounded-xl border border-emerald/45 p-4"><h3 className="text-[15px] text-mint">You get</h3>{rows(want)}</section>
      </div>
      {fee > 0 && <p className="num mt-3 flex gap-2 text-[13.5px] text-goldlit"><AlertTriangle className="mt-0.5 size-4 flex-none" />You pay {money(fee, s.rules)} interest at once for the mortgaged {want.spaces.length > 1 ? 'properties' : 'property'} you receive.</p>}
    </>
  );
}

export function OfferDialog({ id }: { id: number }) {
  const s = useGame((g) => g.live)!;
  const seat = useGame((g) => g.table?.seat ?? null);
  const t = s.trades.find((x) => x.id === id);
  const [kept] = useState<Trade | undefined>(t);
  const [sure, setSure] = useState(false);
  const shown = t ?? kept;
  const sets = useMemo(() => (shown ? completes(s, shown, seat!) : []), [s, shown, seat]);
  if (!shown || seat === null) return null;
  const from = s.players[shown.from]!;
  const why = t ? whyNotTrade(s, t) : 'This offer is no longer open.';
  const get = valueOf(s, shown.give);
  const give = valueOf(s, shown.want);
  return (
    <Dialog id="offer" title={`Offer from ${from.name}`} width="40rem" onClose={closeDialog}
      heading={<div className="flex items-center gap-3"><Avatar n={from.avatar} size="2.5rem" /><h2 className="text-xl">{from.name} offers a trade</h2></div>}
      footer={t && (sure ? (
        <><p className="mr-auto text-[13px] text-fog">This can’t be undone.</p><button type="button" className="btn btn-line" onClick={() => setSure(false)}>Back</button><button type="button" className="btn btn-gold" disabled={!!why} onClick={() => { act({ t: 'accept', id }); closeDialog(); }}><Handshake />Confirm trade</button></>
      ) : (
        <><button type="button" className="btn btn-bad mr-auto" onClick={() => { act({ t: 'reject', id }); closeDialog(); }}>Reject</button>
          <button type="button" className="btn btn-line" onClick={() => { closeDialog(); openDialog({ k: 'trade', to: from.id, counter: { id, give: shown.want, want: shown.give } }); }}>Counter</button>
          <button type="button" className="btn btn-main" disabled={!!why} onClick={() => setSure(true)}>Accept</button></>
      ))}>
      <Terms s={s} give={shown.want} want={shown.give} name={from.name} fee={transferFee(s, shown.give.spaces)} />
      <p className="num mt-3 flex items-center gap-2 text-[13.5px] text-mist"><Scale className="size-4" />By list price you give {money(give, s.rules)} and get {money(get, s.rules)}.</p>
      {sets.map((x) => <p key={x} className="mt-1 flex items-center gap-2 text-[13.5px] text-goldlit"><Building2 className="size-4" />{x}</p>)}
      {why && <p className="mt-2 text-[13.5px] text-rust" role="status">{why}</p>}
    </Dialog>
  );
}
/** Who would complete a set with this trade: worth knowing before saying yes. */
function completes(s: GameState, t: Trade, seat: number): string[] {
  const own = s.own.map((o) => o?.owner ?? null);
  for (const i of t.give.spaces) own[i] = t.to;
  for (const i of t.want.spaces) own[i] = t.from;
  return SETS.flatMap((g) => [t.from, t.to].filter((p) => g.spaces.every((i) => own[i] === p) && !g.spaces.every((i) => s.own[i]?.owner === p)).map((p) => `${p === seat ? 'You would' : `${s.players[p]!.name} would`} complete ${g.name}.`));
}
