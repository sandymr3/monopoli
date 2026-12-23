/** What the match is waiting for, and the buttons that answer it. One of them is the main one, and the only one that is filled. */
import { ArrowRight, Building2, Dices, FastForward, Gavel, Handshake, KeyRound, Lock, ShoppingBag, Ticket, Trophy } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  BOARD, fullSets, groupName, groupSpaces, JAIL, minBid, mayAcquire, owned, priceOf, prompt, raisable, raiseNext, sellValue, siblings, spaceName, whyNotBid, whyNotMortgage, whyNotSell, worstRent, type GameState,
} from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { count, cx, list, money } from '../lib/format.ts';
import { skip } from '../present/presenter.ts';
import { useGame } from '../store/game.ts';
import { act } from '../store/session.ts';
import { openDialog } from '../store/ui.ts';
import { Buildings, House, Ring, setName, SETS, Swatch } from './bits.tsx';
import { Deed, Place } from './Deed.tsx';
import { useClock } from './hooks.ts';

function Frame({ children, className = '', gold, tall }: { children: ReactNode; className?: string; gold?: boolean; tall?: boolean }) {
  return <section className={cx('stage w-full rounded-2xl border bg-surface text-ink shadow-float', gold ? 'border-highlight' : 'border-line', className)} aria-label="Current decision" data-testid="stage" data-tall={tall}>{children}</section>;
}
/** Stops double presses while the answer is on its way. */
function useOnce(key: string): [boolean, (f: () => void) => () => void] {
  const [sent, set] = useState('');
  useEffect(() => {
    if (!sent) return;
    const id = setTimeout(() => set(''), 1500);
    return () => clearTimeout(id);
  }, [sent]);
  return [sent === key, (f) => () => { set(key); f(); }];
}

/** What else can be done on one's own turn. The buttons for it always have the same place: under one's cash, or at the foot of a phone. */
const also = (s: GameState): string => {
  const can = [s.rules.building && 'build', s.rules.mortgages && 'mortgage', s.rules.trading && 'trade'].filter(Boolean) as string[];
  return list(can, 'or') || 'look at your properties';
};

/** The colours someone has all of, and that aren't full of hotels yet. */
const sites = (s: GameState, p: number) => (s.rules.building ? fullSets(s, p).filter((g) => groupSpaces(g).some((i) => s.own[i]!.houses < 5)) : []);
/** Says so, while nothing stands on one of them: whoever has just completed a colour may not know what it is good for. */
function news(s: GameState, p: number): string | null {
  const bare = sites(s, p).filter((g) => groupSpaces(g).every((i) => s.own[i]!.houses === 0)).map((g) => groupName(s.rules, g));
  return bare.length ? `${list(bare)} ${bare.length > 1 ? 'are' : 'is'} complete: build houses there to raise the rent.` : null;
}
const BuildButton = ({ big }: { big?: boolean }) => <button type="button" className={cx('btn btn-line', big && 'btn-big')} onClick={() => openDialog({ k: 'build' })}><House className={big ? 'size-6' : 'size-5'} />Build</button>;

/** `onBoard`: it lies on the middle of the board, instead of under or beside it. */
export function Stage({ onBoard }: { onBoard?: boolean }) {
  const live = useGame((g) => g.live)!;
  const busy = useGame((g) => g.busy);
  const seat = useGame((g) => g.table?.seat ?? null);
  const clock = useClock(live);
  const [sent, once] = useOnce(live.promptKey + (live.auction?.bid ?? ''));
  const q = prompt(live);

  // An auction can't wait for the animations: everyone gets the same clock.
  if (q.k === 'auction' && !(busy && live.auction!.bidder === null && live.auction!.passed.length === 0)) return <AuctionStage s={live} seat={seat} clock={clock} />;
  if (busy) return <Watching seat={seat} />;
  if (q.k === 'over') return (
    <Frame gold className="text-center">
      <Trophy className="mx-auto size-7 text-note" />
      <h2 className="mt-1 text-xl">{live.players[live.over!.winner]!.name} wins</h2>
      <button type="button" className="btn btn-main mt-3 w-full" onClick={() => openDialog({ k: 'summary' })}>See the summary</button>
    </Frame>
  );
  if (q.p === null) return <Frame className="text-center text-soft">Drawing the turn order</Frame>;
  const me = live.players[q.p]!;
  const ring = clock && <Ring {...clock} />;
  if (q.p !== seat) {
    const doing = { roll: me.jailed ? 'is deciding how to leave Jail' : 'is about to roll', rent: 'is deciding whether to use a Rent Pardon', buy: `is deciding on ${live.buy !== null ? spaceName(live.rules, live.buy) : ''}`, end: 'is finishing the turn', debt: `must raise ${money(live.debts[0]?.amount ?? 0, live.rules)}` }[q.k];
    return (
      <Frame>
        <div className="flex items-center gap-3">
          <Avatar n={me.avatar} size="2.5rem" />
          <p className="min-w-0 flex-1 text-[15px] leading-snug" role="status"><b className="font-semibold">{me.name}</b> <span className="text-soft">{doing}{me.awaySince !== null ? '. Waiting for them to reconnect' : ''}</span></p>
          {ring}
        </div>
      </Frame>
    );
  }
  const m = (n: number) => money(n, live.rules);

  if (q.k === 'debt') return <DebtStage s={live} seat={q.p} ring={ring} onBoard={onBoard} />;
  if (q.k === 'rent') {
    const { to, amount, space } = live.rent!;
    const worst = worstRent(live, q.p);
    return (
      <Frame gold>
        <div className="flex items-center gap-3">
          <Ticket className="size-6 flex-none text-note" />
          <h2 className="num min-w-0 flex-1 text-lg leading-tight">You owe {live.players[to]!.name} {m(amount)} rent for {spaceName(live.rules, space)}</h2>
          {ring}
        </div>
        <p className="num mt-1.5 text-[14px] leading-snug text-soft">
          Use your Rent Pardon and pay nothing, or pay and keep the card.{' '}
          {me.cash < amount ? `You have ${m(me.cash)}, so to pay you must sell or mortgage something.` : amount >= worst ? 'No rent on the board is higher right now.' : `The highest rent on the board is now ${m(worst)}.`}
        </p>
        <div className="mt-3 grid auto-cols-fr grid-flow-col gap-2">
          <button type="button" className="btn btn-main" disabled={sent} onClick={once(() => act({ t: 'pardon' }))}><Ticket />Use pardon card</button>
          <button type="button" className="btn btn-line" disabled={sent} onClick={once(() => act({ t: 'payRent' }))}>Pay {m(amount)}</button>
        </div>
      </Frame>
    );
  }
  if (q.k === 'buy') {
    const i = live.buy!;
    const price = priceOf(live, i);
    const short = me.cash < price;
    const reach = raisable(live, q.p) + me.cash >= price;
    const set = SETS.find((g) => g.spaces.includes(i))!;
    const mine = set.spaces.filter((x) => live.own[x]?.owner === q.p).length + 1;
    return (
      <Frame gold>
        <div className="buy">
          <Place i={i} s={live} />
          <div className="buy-deed"><Deed i={i} s={live} small /></div>
          <div className="flex min-w-0 flex-col">
            <div className="buy-top">
              <div className="buy-head">
                <p className="buy-tag text-[14px] text-soft">For sale</p>
                <h2 className="buy-name text-lg leading-tight">{spaceName(live.rules, i)}</h2>
                <p className="buy-price num font-display leading-tight font-semibold">{m(price)}{price < BOARD[i]!.price && <s className="ml-2 text-base font-normal text-faint">{m(BOARD[i]!.price)}</s>}</p>
              </div>
              {ring}
              <p className="buy-say num text-[14px] text-soft">
              {!short ? `Leaves you ${m(me.cash - price)}. ${mine === set.spaces.length ? `It completes ${setName(live.rules, set.key)}!` : `${setName(live.rules, set.key)}: ${mine} of ${set.spaces.length} would be yours.`}` : reach ? `You have ${m(me.cash)}. Sell or mortgage something and you can afford it.` : `You have ${m(me.cash)}, and can\u2019t raise enough.`}{' '}
              <button type="button" className="buy-more underline decoration-edge underline-offset-3 pointer-coarse:-my-3 pointer-coarse:py-3" onClick={() => openDialog({ k: 'space', space: i })}>See the deed</button>
              </p>
            </div>
            <div className="buy-do mt-auto pt-3">
              {!short ? <button type="button" className="btn btn-main" disabled={sent} onClick={once(() => act({ t: 'buy' }))}><ShoppingBag />Buy for {m(price)}</button>
                : reach && <button type="button" className="btn btn-main" onClick={() => openDialog({ k: 'portfolio', p: q.p! })}><Building2 />Raise cash</button>}
              <button type="button" className={cx('btn', short && !reach ? 'btn-main' : 'btn-line')} disabled={sent} onClick={once(() => act({ t: 'decline' }))}>{live.rules.auctions ? <><Gavel />Auction it</> : 'Don\u2019t buy'}</button>
            </div>
          </div>
        </div>
      </Frame>
    );
  }
  if (q.k === 'roll') {
    if (me.jailed) {
      const left = live.rules.jailTries - me.tries;
      return (
        <Frame gold>
          <div className="flex items-center gap-3">
            <Lock className="size-6 flex-none text-note" />
            <div className="min-w-0 flex-1"><h2 className="text-lg leading-tight">You are in Jail</h2><p className="text-[14px] text-soft">{left === 1 ? 'Roll doubles to get out. This is the last try: without them you pay the fee.' : `Roll doubles to get out. You have ${count(left, 'try', 'tries')} left.`}</p></div>
            {ring}
          </div>
          <div className="mt-3 flex flex-wrap gap-2 [&>*]:flex-auto [&>*]:px-3">
            <button type="button" className="btn btn-main" disabled={sent} onClick={once(() => act({ t: 'roll' }))}><Dices />Roll dice</button>
            {live.rules.jailPayAnytime && <button type="button" className="btn btn-line" disabled={sent || me.cash < live.rules.jailFee} onClick={once(() => act({ t: 'payJail' }))}>Pay {m(live.rules.jailFee)}</button>}
            {me.freeCards.length > 0 && <button type="button" className="btn btn-line" disabled={sent} onClick={once(() => act({ t: 'useCard' }))}><KeyRound />Use jail card</button>}
            {sites(live, q.p).length > 0 && <BuildButton />}
          </div>
        </Frame>
      );
    }
    const again = live.turn.doubles > 0;
    return (
      <Frame gold>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1"><h2 className="text-lg leading-tight">{again ? 'Doubles! Roll again' : 'Your turn'}</h2><p className="text-[14px] text-soft">{again && live.turn.doubles === live.rules.doublesLimit - 1 ? 'Careful: another double sends you to Jail.' : (news(live, q.p) ?? `You can ${also(live)} first.`)}</p></div>
          {ring}
        </div>
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn btn-main btn-big flex-1" data-testid="roll" disabled={sent} onClick={once(() => act({ t: 'roll' }))}><Dices />{live.turn.forced ? `Move ${live.turn.forced} spaces` : 'Roll dice'}</button>
          {sites(live, q.p).length > 0 && <BuildButton big />}
        </div>
      </Frame>
    );
  }
  return (
    <Frame gold>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1"><h2 className="text-lg leading-tight">You are {me.jailed ? 'in Jail' : me.pos === JAIL ? 'just visiting Jail' : `on ${spaceName(live.rules, me.pos)}`}</h2><p className="text-[14px] text-soft">{news(live, q.p) ?? `You can still ${also(live)}.`}</p></div>
        {ring}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-main btn-big flex-1" data-testid="end" disabled={sent} onClick={once(() => act({ t: 'end' }))}>End turn<ArrowRight /></button>
        {sites(live, q.p).length > 0 && <BuildButton big />}
      </div>
    </Frame>
  );
}

function Watching({ seat }: { seat: number | null }) {
  const s = useGame((g) => g.shown)!;
  const dice = useGame((g) => g.dice);
  const [late, set] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => set(true), 900);
    return () => clearTimeout(id);
  }, []);
  const p = s.players[s.turn.p]!;
  const mine = p.id === seat;
  const roll = dice?.p === p.id ? dice : null;
  return (
    <div className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-ink" data-testid="watching">
      <p className="truncate"><b className="font-semibold">{mine ? 'You' : p.name}</b> <span className="num text-soft">{!roll ? (mine ? 'are playing' : 'is playing') : !roll.rolling ? `rolled ${roll.values[0] + roll.values[1]}` : mine ? 'are rolling' : 'is rolling'}</span></p>
      <button type="button" className={cx('btn btn-quiet btn-sm -mr-2 transition-opacity', !late && 'opacity-0')} onClick={skip}>Skip<FastForward /></button>
    </div>
  );
}

function AuctionStage({ s, seat, clock }: { s: GameState; seat: number | null; clock: ReturnType<typeof useClock> }) {
  const a = s.auction!;
  const i = a.space;
  const least = minBid(s);
  const [text, setText] = useState('');
  const m = (n: number) => money(n, s.rules);
  const top = a.bidder === null ? null : s.players[a.bidder]!;
  const me = seat === null ? null : s.players[seat]!;
  const passed = seat !== null && a.passed.includes(seat);
  const canBid = !!me && !me.out && mayAcquire(s, seat!) && !passed;
  const own = Number(text);
  const step = s.rules.auctionStep;
  const quick = [...new Set([least, least + Math.max(step, 10), least + Math.max(step, 50)])];
  return (
    <Frame gold tall>
      <div className="lot">
        <Gavel className="lot-icon size-6 text-note" />
        <div className="lot-name">
          <p className="num truncate text-[13px] text-soft">Auction, listed at {m(BOARD[i]!.price)}</p>
          <button type="button" className="flex max-w-full items-center gap-2 font-display text-lg leading-tight font-semibold underline decoration-edge underline-offset-4 pointer-coarse:-my-3 pointer-coarse:py-3" onClick={() => openDialog({ k: 'space', space: i })}><Swatch i={i} /><span className="truncate">{spaceName(s.rules, i)}</span></button>
        </div>
        {clock && <Ring {...clock} />}
        <div className="lot-bid" aria-live="polite">
          <p className="text-[13px] text-soft">{top ? 'Highest bid' : 'No bids yet. Start at'}</p>
          <p className="lot-sum num font-display leading-tight font-semibold" data-testid="bid">{m(top ? a.bid : least)}</p>
          {top && <p className="lot-top"><span className={cx('truncate font-medium', a.bidder === seat && 'text-good')}>{a.bidder === seat ? 'You lead' : top.name}</span><Avatar n={top.avatar} size="1.6rem" /></p>}
        </div>
      </div>
      {canBid ? (
        <>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {quick.map((n, k) => <button key={n} type="button" className={cx('btn', k ? 'btn-line' : 'btn-main')} disabled={whyNotBid(s, seat!, n) !== null} onClick={() => act({ t: 'bid', amount: n })}>Bid {m(n)}</button>)}
          </div>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (whyNotBid(s, seat!, own) === null) { act({ t: 'bid', amount: own }); setText(''); } }}>
            <input className="field num min-w-0 flex-1" type="number" inputMode="numeric" min={least} max={me!.cash} aria-label="Your own bid" placeholder={`Your bid, up to ${m(me!.cash)}`} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn btn-line" disabled={!text || whyNotBid(s, seat!, own) !== null}>Bid</button>
            <button type="button" className="btn btn-line" disabled={a.bidder === seat} onClick={() => act({ t: 'pass' })}>Pass</button>
          </form>
        </>
      ) : <p className="mt-2.5 text-center text-[14px] text-soft">{passed ? 'You passed. The others can still bid.' : seat === null || me?.out ? 'You are watching.' : 'You can’t bid yet.'}</p>}
      {a.passed.length > 0 && <p className="mt-2 truncate text-[13px] text-faint">Passed: {a.passed.map((p) => s.players[p]!.name).join(', ')}</p>}
    </Frame>
  );
}

function DebtStage({ s, seat, ring, onBoard }: { s: GameState; seat: number; ring: ReactNode; onBoard: boolean | undefined }) {
  const d = s.debts[0]!;
  const me = s.players[seat]!;
  const m = (n: number) => money(n, s.rules);
  const reach = me.cash + raisable(s, seat);
  const [sure, setSure] = useState(false);
  const [sent, once] = useOnce(String(me.cash));
  const mine = owned(s, seat);
  const lost = reach < d.amount;
  // One step at a time, so nobody has to know what is best to give up. Anything else can be chosen from the list.
  const next = lost ? null : raiseNext(s, seat);
  const advice = next?.t === 'mortgage' ? [`Mortgage ${spaceName(s.rules, next.space)}`, BOARD[next.space]!.mortgage]
    : next?.t === 'sell' ? [`Sell a ${s.own[next.space]!.houses === 5 ? 'hotel' : 'house'}: ${spaceName(s.rules, next.space)}`, sellValue(s, next.space)]
    : next?.t === 'sellGroup' ? [`Sell all ${groupName(s.rules, BOARD[next.space]!.group!)} buildings`, siblings(next.space).reduce((n, i) => n + s.own[i]!.houses * sellValue(s, i), 0)] : null;
  return (
    <Frame className="!border-bad" tall>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight">You owe {d.to === null ? 'the Bank' : s.players[d.to]!.name} {m(d.amount)}</h2>
          <p className="num text-[14px] text-soft">{lost ? `Everything you own raises only ${m(reach)}.${s.rules.trading ? ' Now only a good trade can save you.' : ''}` : `You have ${m(me.cash)}. Raise ${m(d.amount - me.cash)} more.`}</p>
        </div>
        {ring}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-page"><div className="h-full rounded-full bg-highlight transition-[width]" style={{ width: `${Math.min(100, (me.cash / d.amount) * 100)}%` }} /></div>
      {next && advice && (
        <>
          <button type="button" className="btn btn-main mt-3 w-full" disabled={sent} onClick={once(() => act(next))}><span className="truncate">{advice[0]}</span><span className="num">+{m(advice[1] as number)}</span></button>
          {onBoard && <p className="mt-2.5 text-[13px] text-soft">Or choose for yourself:</p>}
        </>
      )}
      {!lost && onBoard && <ul className="mt-1 max-h-[clamp(5rem,13.5cqw,10rem)] space-y-1 overflow-y-auto pr-1" tabIndex={0} aria-label="What you can sell or mortgage">
        {mine.map((i) => {
          const o = s.own[i]!;
          const sell = whyNotSell(s, seat, i) === null;
          const mort = whyNotMortgage(s, seat, i) === null;
          return (
            <li key={i} className="flex items-center gap-2 py-px">
              <Swatch i={i} /><span className="min-w-0 flex-1 truncate">{spaceName(s.rules, i)}</span><Buildings n={o.houses} />
              {o.houses > 0 ? <button type="button" className="btn btn-line btn-sm" disabled={!sell} title={whyNotSell(s, seat, i) ?? undefined} onClick={() => act({ t: 'sell', space: i })}>Sell +{m(sellValue(s, i))}</button>
                : o.mortgaged ? <span className="flex min-h-9 items-center text-[13px] text-faint">Mortgaged</span>
                : <button type="button" className="btn btn-line btn-sm" disabled={!mort} title={whyNotMortgage(s, seat, i) ?? undefined} onClick={() => act({ t: 'mortgage', space: i })}>Mortgage +{m(BOARD[i]!.mortgage)}</button>}
            </li>
          );
        })}
      </ul>}
      <div className={cx('flex flex-wrap gap-2 [&>*]:flex-auto [&>*]:px-3', lost ? 'mt-3' : 'mt-2.5')}>
        {!lost && !onBoard && <button type="button" className="btn btn-line" onClick={() => openDialog({ k: 'portfolio', p: seat })}><Building2 />Other choices</button>}
        {s.rules.trading && <button type="button" className={cx('btn', lost ? 'btn-main' : 'btn-line')} onClick={() => openDialog({ k: 'trade' })}><Handshake />Trade</button>}
        {sure ? <button type="button" className="btn btn-bad" onClick={() => act({ t: 'bankrupt' })}>Yes, go bankrupt</button> : <button type="button" className={cx('btn', lost ? 'btn-bad' : 'btn-quiet')} onClick={() => setSure(true)}>Declare bankruptcy</button>}
      </div>
    </Frame>
  );
}
