import { AlertTriangle, ArrowLeftRight, ArrowRight, Building2, Handshake, Minus, Scale } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import {
  assetValue, BOARD, BOARDS, buildCost, fullSets, groupBuilt, groupName, groupSpaces, housesLeft, JAIL, owned, ownerOf, priceOf, sellValue, siblings, spaceName, transferFee, unmortgageCost, whyNotBuild, whyNotMortgage, whyNotSell, whyNotTrade, whyNotUnmortgage, worth,
  type GameState, type Side, type Trade,
} from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { SpaceIcon } from '../art/SpaceIcon.tsx';
import { Token } from '../art/Token.tsx';
import { count, cx, list, money } from '../lib/format.ts';
import { useGame } from '../store/game.ts';
import { act } from '../store/session.ts';
import { closeDialog, openDialog } from '../store/ui.ts';
import { Buildings, Cash, HeldCards, Hotel, House, KEPT, setName, SETS, Swatch, Thumb } from './bits.tsx';
import { Deed, Place, rentNext, rentNow } from './Deed.tsx';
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
  const missing = siblings(i).filter((j) => ownerOf(s, j) !== seat).map((j) => spaceName(s.rules, j));
  const why = set && whyBuild ? whyBuild : o.mortgaged ? whyNotUnmortgage(s, seat, i) : street && !set && s.rules.building ? `To build houses here you need the whole colour. ${list(missing)} ${missing.length > 1 ? 'are' : 'is'} missing.` : null;
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {set && o.houses < 5 && <Do why={whyBuild} className={small ? size : 'btn btn-main'} onClick={() => act({ t: 'build', space: i })}>{o.houses === 4 ? <Hotel /> : <House />}Build {o.houses === 4 ? 'hotel' : 'house'} for {m(buildCost(s, i))}</Do>}
        {o.houses > 0 && <Do why={whySell} className={size} onClick={() => act({ t: 'sell', space: i })}><Minus />Sell for {m(sellValue(s, i))}</Do>}
        {!small && o.houses > 0 && <Do why={null} className={size} onClick={() => act({ t: 'sellGroup', space: i })}>Sell all buildings of this colour</Do>}
        {o.mortgaged ? <Do why={whyNotUnmortgage(s, seat, i)} className={size} onClick={() => act({ t: 'unmortgage', space: i })}>Pay off {m(unmortgageCost(s, i))}</Do>
          : o.houses === 0 && s.rules.mortgages && <Do why={whyNotMortgage(s, seat, i)} className={size} onClick={() => act({ t: 'mortgage', space: i })}>Mortgage for {m(BOARD[i]!.mortgage)}</Do>}
      </div>
      {!small && why && <p className="mt-2 text-[13px] text-faint">{why}</p>}
    </div>
  );
}

/** Every colour of mine that is complete, one property under the other, and what the next house does to its rent. */
export function BuildDialog() {
  const s = useGame((g) => g.live)!;
  const seat = useGame((g) => g.table?.seat ?? null)!;
  const m = (n: number) => money(n, s.rules);
  const bank = housesLeft(s);
  const { street, streets, region } = BOARDS[s.rules.board];
  const sets = fullSets(s, seat);
  return (
    <Dialog id="build" title="Build houses and hotels" width="36rem" onClose={closeDialog}
      footer={
        <>
          <p className="num mr-auto text-[14px] text-soft">You have <b className="font-semibold text-ink">{m(s.players[seat]!.cash)}</b>. The Bank has {count(bank.houses, 'house')} and {count(bank.hotels, 'hotel')} left.</p>
          <button type="button" className="btn btn-line" onClick={closeDialog}>Done</button>
        </>
      }>
      <p className="text-soft">Every house raises the rent, and after four comes a hotel.{s.rules.evenBuilding && ` Build evenly: each ${street.toLowerCase()} of a colour gets a house before one of them gets the next.`}</p>
      {sets.length === 0 && <p className="mt-4 rounded-xl border border-dashed border-line p-6 text-center text-soft">First you need all the {streets.toLowerCase()} of a {region ?? 'colour'}.</p>}
      {sets.map((g) => (
        <section key={g} className="mt-4 overflow-hidden rounded-xl border border-line" aria-label={groupName(s.rules, g)}>
          <header className="hairline flex items-center gap-2 border-b bg-raised px-3 py-2"><Swatch i={groupSpaces(g)[0]!} /><h3 className="text-[15px]">{groupName(s.rules, g)}</h3></header>
          <ul className="divide-y divide-line">
            {groupSpaces(g).map((i) => {
              const o = s.own[i]!;
              const name = spaceName(s.rules, i);
              const next = o.houses === 4 ? 'hotel' : 'house';
              const why = whyNotBuild(s, seat, i);
              const whySell = whyNotSell(s, seat, i);
              return (
                <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3" data-testid="site">
                  <Thumb i={i} rules={s.rules} />
                  <div className="min-w-0 flex-1 basis-36">
                    <p className="flex flex-wrap items-center gap-x-2 leading-tight font-semibold">{name}<Buildings n={o.houses} /></p>
                    <p className="num mt-0.5 flex items-center gap-1 text-[14px] text-soft">{o.mortgaged ? 'Mortgaged' : <>Rent {rentNow(s, i)}{o.houses < 5 && <><ArrowRight className="size-3.5" aria-label="then" /><b className="font-semibold text-ink">{rentNext(s, i)}</b></>}</>}</p>
                  </div>
                  <div className="ml-auto flex gap-2">
                    {o.houses > 0 && <button type="button" className="btn btn-line px-3" disabled={!!whySell} title={whySell ?? undefined} aria-label={`Sell a ${o.houses === 5 ? 'hotel' : 'house'} in ${name} for ${m(sellValue(s, i))}`} onClick={() => act({ t: 'sell', space: i })}><Minus /></button>}
                    {o.houses < 5 && <button type="button" className="btn btn-main px-3.5" disabled={!!why} aria-label={`Build a ${next} in ${name} for ${m(buildCost(s, i))}`} onClick={() => act({ t: 'build', space: i })}>{next === 'hotel' ? <Hotel /> : <House />}{next === 'hotel' ? 'Hotel' : 'House'} for {m(buildCost(s, i))}</button>}
                  </div>
                  {why && o.houses < 5 && <p className="basis-full text-[13px] text-faint">{why}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}

const ABOUT: Partial<Record<string, (s: GameState) => string>> = {
  go: (s) => `Collect ${money(s.rules.goSalary, s.rules)} each time you pass${s.rules.goDouble ? ', and twice that for landing here' : ' or land here'}.`,
  chance: () => 'Draw a Chance card and do what it says.',
  fund: () => 'Draw a Community Chest card and do what it says.',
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
    return <Dialog id="space" title={name} width="24rem" onClose={closeDialog}><div className="flex items-center gap-4"><SpaceIcon i={i} board={s.rules.board} className="size-14 flex-none text-soft" /><p className="text-[15px] text-soft">{text}</p></div></Dialog>;
  }
  const o = s.own[i];
  const owner = o ? s.players[o.owner]! : null;
  const price = priceOf(s, i);
  return (
    <Dialog id="space" title={name} cover={<Place i={i} s={s} />} width="26rem" onClose={closeDialog}>
      <Deed i={i} s={s} />
      {owner && o ? (
        <>
          <button type="button" className="mt-4 flex w-full items-center gap-3 rounded-xl border border-line p-2.5 text-left hover:border-edge" onClick={() => openDialog({ k: 'portfolio', p: owner.id })}>
            <span className="relative"><Avatar n={owner.avatar} size="2.4rem" /><Token token={owner.token} size="1.2rem" className="absolute -right-1.5 -bottom-1.5" /></span>
            <span className="flex-1">{owner.id === seat ? 'You own this' : `Owned by ${owner.name}`}<span className="block text-[13px] text-faint">Has earned {money(o.earned, s.rules)} in rent</span></span>
            <span className="text-right"><span className="num font-display text-lg font-semibold">{o.mortgaged ? 'Mortgaged' : rentNow(s, i)}</span><span className="flex items-center justify-end gap-1 text-[13px] text-faint">{o.houses > 0 ? <Buildings n={o.houses} /> : o.mortgaged ? 'no rent' : 'rent now'}</span></span>
          </button>
          <div className="mt-3">
            {owner.id === seat ? <PropertyActions s={s} seat={seat} i={i} /> : seat !== null && !s.players[seat]!.out && s.rules.trading && !s.over ? (
              <Do why={sp.group && groupBuilt(s, i) ? 'Buildings of this colour must be sold before it can be traded.' : null} className="btn btn-main w-full" onClick={() => openDialog({ k: 'trade', to: owner.id, want: [i] })}><Handshake />Offer a trade for it</Do>
            ) : null}
          </div>
        </>
      ) : <p className="num mt-4 flex items-baseline justify-between rounded-xl border border-line px-4 py-3"><span className="text-soft">Not owned. Price</span><span className="font-display text-xl font-semibold">{money(price, s.rules)}</span></p>}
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
  const facts: [string, string][] = [['Properties', String(mine.length)], ['Complete colours', String(fullSets(s, p).length)], ['Mortgaged', String(mine.filter((i) => s.own[i]!.mortgaged).length)], ['Rent collected', m(me.stats.rentIn)]];
  const bank = housesLeft(s);
  const groups = SETS.filter((g) => all || g.spaces.some((i) => have.has(i)));
  return (
    <Dialog id="portfolio" title={p === seat ? 'My properties' : `${me.name}’s properties`} width="54rem" onClose={closeDialog}
      heading={
        <div className="flex items-center gap-3">
          <span className="relative"><Avatar n={me.avatar} size="3rem" /><Token token={me.token} size="1.5rem" className="absolute -right-2 -bottom-1.5" /></span>
          <div className="ml-1 min-w-0"><h2 className="truncate text-xl leading-tight">{p === seat ? 'My properties' : `${me.name}’s properties`}</h2><p className="truncate text-[13px] text-soft">{me.out ? 'Out of the match' : `${me.jailed ? 'In Jail' : me.pos === JAIL ? 'Visiting Jail' : `On ${spaceName(s.rules, me.pos)}`}`}</p></div>
        </div>
      }
      footer={p !== seat && seat !== null && !me.out && !s.players[seat]!.out && s.rules.trading && !s.over && <button type="button" className="btn btn-main" onClick={() => openDialog({ k: 'trade', to: p })}><Handshake />Propose a trade</button>}>
      <div className="grid gap-x-8 gap-y-3.5 rounded-xl border border-line bg-field p-4 sm:grid-cols-2">
        <div className="flex items-end justify-between gap-3">
          <p className="text-[13px] text-soft">Cash<span className="block font-display text-3xl leading-tight font-semibold text-ink"><Cash v={me.cash} s={s} /></span></p>
          <p className="text-right text-[13px] text-soft">Net worth<span className="num block font-display text-xl leading-snug font-medium text-ink">{m(worth(s, p).total)}</span></p>
        </div>
        <WorthBar s={s} p={p} />
        <dl className="num grid grid-cols-2 gap-x-4 gap-y-2.5 min-[480px]:grid-cols-4 sm:col-span-2">{facts.map(([k, v]) => <div key={k}><dt className="text-[13px] leading-tight text-soft">{k}</dt><dd className="font-display text-[17px] font-medium">{v}</dd></div>)}</dl>
      </div>
      <HeldCards s={s} p={p} className="mt-3" />
      <div className="mt-4 mb-2 flex items-center justify-between gap-3">
        <p className="text-[13px] text-soft">{own && s.rules.building ? `Own a whole colour to build on it. The Bank has ${count(bank.houses, 'house')} and ${count(bank.hotels, 'hotel')} left.` : ''}</p>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setAll(!all)}>{all ? `Only ${p === seat ? 'mine' : 'theirs'}` : 'Show every set'}</button>
      </div>
      {groups.length === 0 && <p className="rounded-xl border border-dashed border-line p-6 text-center text-faint">{p === seat ? 'You own' : `${me.name} owns`} no properties yet.</p>}
      <div className="grid items-start gap-3 md:grid-cols-2">
        {groups.map((g) => {
          const n = g.spaces.filter((i) => have.has(i)).length;
          const full = n === g.spaces.length;
          return (
            <section key={g.key} className={cx('overflow-hidden rounded-xl border', full ? 'border-highlight' : 'border-line')} aria-label={setName(s.rules, g.key)}>
              <header className="hairline flex items-center gap-2 border-b bg-raised px-3 py-2">
                <Swatch i={g.spaces[0]!} className="h-4 w-2.5" /><h3 className="flex-1 text-[15px]">{setName(s.rules, g.key)}</h3>
                <span className={cx('num text-[13px] font-medium', full && 'text-note')}>{full ? 'Complete' : `${n} of ${g.spaces.length}`}</span>
              </header>
              <ul className="divide-y divide-line">
                {g.spaces.map((i) => {
                  const o = s.own[i];
                  const holder = o ? s.players[o.owner]! : null;
                  return (
                    <li key={i} className={cx('px-3 py-2', !have.has(i) && 'text-faint')}>
                      <div className="flex items-center gap-2.5">
                        <Thumb i={i} rules={s.rules} className={have.has(i) ? '' : 'opacity-55'} />
                        <button type="button" className={cx('min-h-8 min-w-0 flex-1 truncate text-left underline pointer-coarse:min-h-11 decoration-transparent underline-offset-4 hover:decoration-edge', have.has(i) && 'font-semibold')} onClick={() => openDialog({ k: 'space', space: i })}>{spaceName(s.rules, i)}</button>
                        {o && <Buildings n={o.houses} />}
                        <span className="num text-[13px] text-soft">{!o ? `For sale, ${m(BOARD[i]!.price)}` : holder!.id !== p ? holder!.name : o.mortgaged ? 'Mortgaged' : `Rent ${rentNow(s, i)}`}</span>
                      </div>
                      {own && have.has(i) && <div className="mt-1"><PropertyActions s={s} seat={p} i={i} small /></div>}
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

const EMPTY: Side = { cash: 0, spaces: [], cards: 0, pardons: 0 };
const valueOf = (s: GameState, x: Side): number => x.cash + x.spaces.reduce((n, i) => n + assetValue(s, i), 0) + x.cards * s.rules.jailFee;
/** What the two sides come to. A pardon has no price: it is worth whatever rent it will save. */
const byPrice = (s: GameState, give: Side, get: Side): string =>
  `By list price you give ${money(valueOf(s, give), s.rules)} and get ${money(valueOf(s, get), s.rules)}${give.pardons + get.pardons ? ', not counting Rent Pardon cards' : ''}.`;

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
  const fee = transferFee(s, want.spaces);
  const pick = (p: number) => { setTo(p); setWant(EMPTY); setReview(false); };
  return (
    <Dialog id="trade" title={d.counter ? `Counteroffer to ${them.name}` : 'Propose a trade'} width="52rem" onClose={closeDialog}
      footer={
        <>
          <p className="mr-auto min-w-0 flex-1 basis-60 text-[13px] text-faint" role="status">{why ?? (review ? 'Sending it confirms your side. It goes through if they accept.' : byPrice(s, give, want))}</p>
          {review ? <><button type="button" className="btn btn-line" onClick={() => setReview(false)}>Change</button><button type="button" className="btn btn-main" disabled={!!why} onClick={() => { act({ t: 'offer', to, give, want, ...(d.counter && { counterTo: d.counter.id }) }); closeDialog(); }}><Handshake />Send offer</button></>
            : <button type="button" className="btn btn-main" disabled={!!why} onClick={() => setReview(true)}>Review offer</button>}
        </>
      }>
      {!d.counter && others.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Trade with">
          {others.map((p) => <button key={p} type="button" role="radio" aria-checked={p === to} className="choice flex min-h-11 items-center gap-2 py-1 pr-3.5 pl-1.5 font-medium" onClick={() => pick(p)}><Avatar n={s.players[p]!.avatar} size="1.75rem" />{s.players[p]!.name}</button>)}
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
  const locked = (i: number) => !!BOARD[i]!.group && groupBuilt(s, i);
  return (
    <section className="rounded-xl border border-line p-3.5" aria-label={title}>
      <h3 className="flex items-center gap-2 text-[16px]"><Avatar n={me.avatar} size="1.6rem" />{title}</h3>
      <label className="mt-3 flex items-center gap-3">
        <span className="text-[13px] text-faint">Cash</span>
        <input type="range" aria-label={`${title}: cash`} min={0} max={max} step={max > 400 ? 10 : 1} value={Math.min(side.cash, max)} style={{ '--at': `${max ? (Math.min(side.cash, max) / max) * 100 : 0}%` } as React.CSSProperties} onChange={(e) => onChange({ ...side, cash: Number(e.target.value) })} />
        <span className="relative flex-none"><span className="absolute top-1/2 left-2.5 -translate-y-1/2 text-faint">{s.rules.currency}</span><input type="number" inputMode="numeric" aria-label={`${title}: exact cash`} className="field field-sm num !w-25 !pl-6" min={0} max={max} value={side.cash || ''} placeholder="0" onChange={(e) => onChange({ ...side, cash: Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))) })} /></span>
      </label>
      {KEPT.map(({ key, name, Icon, of }) => of(s, p) > 0 && (
        <label key={key} className="mt-2 flex items-center gap-2 rounded-lg px-1 py-1"><Icon className="size-4 text-note" /><span className="flex-1">{name} cards</span>
          <select className="field field-sm num !w-18" value={side[key]} onChange={(e) => onChange({ ...side, [key]: Number(e.target.value) })}>{Array.from({ length: of(s, p) + 1 }, (_, n) => <option key={n}>{n}</option>)}</select></label>
      ))}
      <ul className="mt-2 space-y-0.5 overflow-y-auto md:max-h-[min(24rem,45dvh)]">
        {mine.length === 0 && <li className="px-1 py-3 text-faint">No properties.</li>}
        {SETS.flatMap((g) => g.spaces.filter((i) => mine.includes(i))).map((i) => {
          const on = side.spaces.includes(i);
          return (
            <li key={i}>
              <label className={cx('flex min-h-10 items-center gap-2.5 rounded-lg px-2 pointer-coarse:min-h-11', on ? 'bg-accent/14' : 'hover:bg-lift', locked(i) && 'text-faint')}>
                <input type="checkbox" checked={on} disabled={locked(i)} onChange={() => flip(i)} />
                <Swatch i={i} className="h-5 w-2.5" /><span className="min-w-0 flex-1 truncate">{spaceName(s.rules, i)}</span>
                {s.own[i]!.mortgaged && <span className="chip">Mortgaged</span>}<Buildings n={s.own[i]!.houses} /><span className="num text-[13px] text-faint">{money(BOARD[i]!.price, s.rules)}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {mine.some(locked) && <p className="mt-2 text-[13px] text-soft">Grey: a colour with buildings can only be traded after they are sold.</p>}
    </section>
  );
}

function Terms({ s, give, want, name, fee }: { s: GameState; give: Side; want: Side; name: string; fee: number }) {
  const rows = (x: Side) => (
    <ul className="mt-2 space-y-1.5">
      {x.cash > 0 && <li className="num font-display text-2xl font-semibold">{money(x.cash, s.rules)}</li>}
      {x.spaces.map((i) => <li key={i} className="flex items-center gap-2"><Swatch i={i} className="h-5 w-2" /><span className="flex-1">{spaceName(s.rules, i)}</span>{s.own[i]?.mortgaged && <span className="chip">Mortgaged</span>}<span className="num text-[13px] text-faint">{money(BOARD[i]!.price, s.rules)}</span></li>)}
      {KEPT.map(({ key, name, Icon }) => x[key] > 0 && <li key={key} className="flex items-center gap-2"><Icon className="size-4 text-note" />{count(x[key], `${name} card`)}</li>)}
      {x.cash + x.spaces.length + x.cards + x.pardons === 0 && <li className="text-faint">Nothing</li>}
    </ul>
  );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <section className="self-stretch rounded-xl border border-bad p-4"><h3 className="text-[15px] text-bad">You give {name}</h3>{rows(give)}</section>
        <ArrowLeftRight className="mx-auto size-6 text-faint max-sm:rotate-90" aria-hidden />
        <section className="self-stretch rounded-xl border border-good p-4"><h3 className="text-[15px] text-good">You get</h3>{rows(want)}</section>
      </div>
      {fee > 0 && <p className="num mt-3 flex gap-2 text-[13.5px] text-note"><AlertTriangle className="mt-0.5 size-4 flex-none" />You pay {money(fee, s.rules)} interest at once for the mortgaged {want.spaces.length > 1 ? 'properties' : 'property'} you receive.</p>}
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
  return (
    <Dialog id="offer" title={`Offer from ${from.name}`} width="40rem" onClose={closeDialog}
      heading={<div className="flex items-center gap-3"><Avatar n={from.avatar} size="2.5rem" /><h2 className="text-xl">{from.name} offers a trade</h2></div>}
      footer={t && (sure ? (
        <><p className="mr-auto text-[13px] text-soft">This can’t be undone.</p><button type="button" className="btn btn-line" onClick={() => setSure(false)}>Back</button><button type="button" className="btn btn-main" disabled={!!why} onClick={() => { act({ t: 'accept', id }); closeDialog(); }}><Handshake />Confirm trade</button></>
      ) : (
        <><button type="button" className="btn btn-bad mr-auto" onClick={() => { act({ t: 'reject', id }); closeDialog(); }}>Reject</button>
          <button type="button" className="btn btn-line" onClick={() => { closeDialog(); openDialog({ k: 'trade', to: from.id, counter: { id, give: shown.want, want: shown.give } }); }}>Counter</button>
          <button type="button" className="btn btn-main" disabled={!!why} onClick={() => setSure(true)}>Accept</button></>
      ))}>
      <Terms s={s} give={shown.want} want={shown.give} name={from.name} fee={transferFee(s, shown.give.spaces)} />
      <p className="num mt-3 flex items-center gap-2 text-[13.5px] text-faint"><Scale className="size-4 flex-none" />{byPrice(s, shown.want, shown.give)}</p>
      {sets.map((x) => <p key={x} className="mt-1 flex items-center gap-2 text-[13.5px] text-note"><Building2 className="size-4" />{x}</p>)}
      {why && <p className="mt-2 text-[13.5px] text-bad" role="status">{why}</p>}
    </Dialog>
  );
}
/** Who would complete a set with this trade: worth knowing before saying yes. */
function completes(s: GameState, t: Trade, seat: number): string[] {
  const own = s.own.map((o) => o?.owner ?? null);
  for (const i of t.give.spaces) own[i] = t.to;
  for (const i of t.want.spaces) own[i] = t.from;
  return SETS.flatMap((g) => [t.from, t.to].filter((p) => g.spaces.every((i) => own[i] === p) && !g.spaces.every((i) => s.own[i]?.owner === p)).map((p) => `${p === seat ? 'You would' : `${s.players[p]!.name} would`} complete ${setName(s.rules, g.key)}.`));
}
