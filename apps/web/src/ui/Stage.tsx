/** What the match is waiting for, and the buttons that answer it. */
import { ArrowRight, Dices, FastForward, Gavel, Handshake, KeyRound, Landmark as Bank, Lock, ShoppingBag, Ticket, Trophy } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  BOARD, minBid, mayAcquire, owned, priceOf, prompt, raisable, sellValue, spaceName, whyNotBid, whyNotMortgage, whyNotSell, worstRent, type GameState,
} from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { count, cx, money } from '../lib/format.ts';
import { skip } from '../present/presenter.ts';
import { useGame } from '../store/game.ts';
import { act } from '../store/session.ts';
import { openDialog } from '../store/ui.ts';
import { Buildings, Ring, Swatch } from './bits.tsx';
import { Deed } from './Deed.tsx';
import { useClock } from './hooks.ts';

function Frame({ children, className = '', gold, tall }: { children: ReactNode; className?: string; gold?: boolean; tall?: boolean }) {
  return <section className={cx('w-full rounded-2xl border bg-surface p-3.5 text-ink shadow-float', gold ? 'border-highlight' : 'border-line', className)} aria-label="Current decision" data-testid="stage" data-tall={tall}>{children}</section>;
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

export function Stage() {
  const live = useGame((g) => g.live)!;
  const busy = useGame((g) => g.busy);
  const seat = useGame((g) => g.table?.seat ?? null);
  const clock = useClock(live);
  const [sent, once] = useOnce(live.promptKey + (live.auction?.bid ?? ''));
  const q = prompt(live);

  // An auction can't wait for the animations: everyone gets the same clock.
  if (q.k === 'auction' && !(busy && live.auction!.bidder === null && live.auction!.passed.length === 0)) return <AuctionStage s={live} seat={seat} clock={clock} />;
  if (busy) return <Watching />;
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

  if (q.k === 'debt') return <DebtStage s={live} seat={q.p} ring={ring} />;
  if (q.k === 'rent') {
    const { to, amount, space } = live.rent!;
    const worst = worstRent(live, q.p);
    return (
      <Frame gold>
        <div className="flex items-start gap-3">
          <Ticket className="size-6 flex-none text-note" />
          <div className="min-w-0 flex-1">
            <h2 className="num text-lg leading-tight">You owe {live.players[to]!.name} {m(amount)} rent for {spaceName(live.rules, space)}</h2>
            <p className="num mt-1 text-[14px] leading-snug text-soft">
              Use your Rent Pardon and pay nothing, or pay and keep the card.{' '}
              {me.cash < amount ? `You have ${m(me.cash)}, so to pay you must sell or mortgage something.` : amount >= worst ? 'No rent on the board is higher right now.' : `The highest rent on the board is now ${m(worst)}.`}
            </p>
          </div>
          {ring}
        </div>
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
    return (
      <Frame gold>
        <div className="buy">
          <div className="buy-deed"><Deed i={i} s={live} small /></div>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="buy-tag text-[14px] text-soft">For sale</p>
                <h2 className="buy-name text-lg leading-tight">{spaceName(live.rules, i)}</h2>
                <p className="num font-display text-3xl leading-tight font-semibold">{m(price)}{price < BOARD[i]!.price && <s className="ml-2 text-base font-normal text-faint">{m(BOARD[i]!.price)}</s>}</p>
              </div>
              {ring}
            </div>
            <p className="num text-[13.5px] text-soft">
              {!short ? `Leaves you ${m(me.cash - price)}.` : reach ? `You have ${m(me.cash)}. Sell or mortgage something and you can afford it.` : `You have ${m(me.cash)}, and can\u2019t raise enough.`}{' '}
              <button type="button" className="buy-more underline decoration-edge underline-offset-3" onClick={() => openDialog({ k: 'space', space: i })}>See the deed</button>
            </p>
            <div className="buy-do mt-auto pt-3">
              {!short ? <button type="button" className="btn btn-main" disabled={sent} onClick={once(() => act({ t: 'buy' }))}><ShoppingBag />Buy for {m(price)}</button>
                : reach && <button type="button" className="btn btn-main" onClick={() => openDialog({ k: 'portfolio', p: q.p! })}><Bank />Raise cash</button>}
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
            <div className="min-w-0 flex-1"><h2 className="text-lg leading-tight">You are in Jail</h2><p className="text-[13px] text-faint">{left === 1 ? 'Last try. Without doubles you pay the fee.' : `${count(left, 'try', 'tries')} left to roll doubles.`}</p></div>
            {ring}
          </div>
          <div className="mt-3 grid gap-2 min-[420px]:grid-flow-col min-[420px]:auto-cols-fr">
            <button type="button" className="btn btn-main" disabled={sent} onClick={once(() => act({ t: 'roll' }))}><Dices />Roll</button>
            {live.rules.jailPayAnytime && <button type="button" className="btn btn-line" disabled={sent || me.cash < live.rules.jailFee} onClick={once(() => act({ t: 'payJail' }))}>Pay {m(live.rules.jailFee)}</button>}
            {me.freeCards.length > 0 && <button type="button" className="btn btn-line" disabled={sent} onClick={once(() => act({ t: 'useCard' }))}><KeyRound />Use card</button>}
          </div>
        </Frame>
      );
    }
    const again = live.turn.doubles > 0;
    return (
      <Frame gold>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1"><h2 className="text-lg leading-tight">{again ? 'Doubles! Roll again' : 'Your turn'}</h2><p className="text-[13px] text-faint">{again && live.turn.doubles === live.rules.doublesLimit - 1 ? 'Another double sends you to Jail.' : 'Build, trade or mortgage first if you like.'}</p></div>
          {ring}
        </div>
        <button type="button" className="btn btn-main btn-big mt-3 w-full" data-testid="roll" disabled={sent} onClick={once(() => act({ t: 'roll' }))}><Dices />{live.turn.forced ? `Move ${live.turn.forced} spaces` : 'Roll dice'}</button>
      </Frame>
    );
  }
  return (
    <Frame gold>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1"><h2 className="truncate text-lg leading-tight">{spaceName(live.rules, me.pos)}</h2><p className="text-[13px] text-faint">Anything else before you finish?</p></div>
        {ring}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-line flex-1" onClick={() => openDialog({ k: 'portfolio', p: q.p! })}><Bank />Manage</button>
        {live.rules.trading && <button type="button" className="btn btn-line flex-1" onClick={() => openDialog({ k: 'trade' })}><Handshake />Trade</button>}
        <button type="button" className="btn btn-main flex-[1.3]" data-testid="end" disabled={sent} onClick={once(() => act({ t: 'end' }))}>End turn<ArrowRight /></button>
      </div>
    </Frame>
  );
}

function Watching() {
  const s = useGame((g) => g.shown)!;
  const dice = useGame((g) => g.dice);
  const [late, set] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => set(true), 900);
    return () => clearTimeout(id);
  }, []);
  const p = s.players[s.turn.p]!;
  return (
    <div className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-ink" data-testid="watching">
      <p className="truncate"><b className="font-semibold">{p.name}</b> <span className="num text-soft">{dice && !dice.rolling && dice.p === p.id ? `rolled ${dice.values[0] + dice.values[1]}` : dice?.rolling ? 'is rolling' : ''}</span></p>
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
      <div className="flex items-center gap-3">
        <Gavel className="size-6 flex-none text-note" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-faint">Auction</p>
          <button type="button" className="flex max-w-full items-center gap-2 font-display text-lg leading-tight font-semibold underline decoration-edge underline-offset-4" onClick={() => openDialog({ k: 'space', space: i })}><Swatch i={i} /><span className="truncate">{spaceName(s.rules, i)}</span></button>
        </div>
        {clock && <Ring {...clock} size={50} />}
      </div>
      <div className="mt-3 flex items-end justify-between rounded-xl bg-page px-3.5 py-2.5" aria-live="polite">
        <div>
          <p className="text-[12.5px] text-faint">{top ? 'Highest bid' : 'Opening bid'}</p>
          <p className="num font-display text-3xl leading-tight font-semibold" data-testid="bid">{m(top ? a.bid : least)}</p>
        </div>
        <div className="flex items-center gap-2 pb-1 text-right">
          {top ? <><span className={cx('font-medium', a.bidder === seat && 'text-good')}>{a.bidder === seat ? 'You lead' : top.name}</span><Avatar n={top.avatar} size="2rem" /></> : <span className="text-[13px] text-faint">Listed at {m(BOARD[i]!.price)}</span>}
        </div>
      </div>
      {canBid ? (
        <>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {quick.map((n, k) => <button key={n} type="button" className={cx('btn', k ? 'btn-line' : 'btn-main')} disabled={whyNotBid(s, seat!, n) !== null} onClick={() => act({ t: 'bid', amount: n })}>Bid {m(n)}</button>)}
          </div>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (whyNotBid(s, seat!, own) === null) { act({ t: 'bid', amount: own }); setText(''); } }}>
            <input className="field num !min-h-10" type="number" inputMode="numeric" min={least} max={me!.cash} aria-label="Your own bid" placeholder={`Your bid, up to ${m(me!.cash)}`} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn btn-line" disabled={!text || whyNotBid(s, seat!, own) !== null}>Bid</button>
            <button type="button" className="btn btn-line" disabled={a.bidder === seat} onClick={() => act({ t: 'pass' })}>Pass</button>
          </form>
        </>
      ) : <p className="mt-2.5 text-center text-[13px] text-faint">{passed ? 'You passed.' : seat === null || me?.out ? 'You are watching.' : 'You can’t bid yet.'}</p>}
      {a.passed.length > 0 && <p className="mt-2 truncate text-[12.5px] text-faint">Passed: {a.passed.map((p) => s.players[p]!.name).join(', ')}</p>}
    </Frame>
  );
}

function DebtStage({ s, seat, ring }: { s: GameState; seat: number; ring: ReactNode }) {
  const d = s.debts[0]!;
  const me = s.players[seat]!;
  const m = (n: number) => money(n, s.rules);
  const reach = me.cash + raisable(s, seat);
  const [sure, setSure] = useState(false);
  const mine = owned(s, seat);
  const lost = reach < d.amount;
  return (
    <Frame className="!border-bad" tall>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight">You owe {d.to === null ? 'the Bank' : s.players[d.to]!.name} {m(d.amount)}</h2>
          <p className="num text-[13px] text-soft">{lost ? `Everything you own raises only ${m(reach)}.` : `You have ${m(me.cash)}. Raise ${m(d.amount - me.cash)} more.`}</p>
        </div>
        {ring}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-page"><div className="h-full rounded-full bg-highlight transition-[width]" style={{ width: `${Math.min(100, (me.cash / d.amount) * 100)}%` }} /></div>
      <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1">
        {mine.map((i) => {
          const o = s.own[i]!;
          const sell = whyNotSell(s, seat, i) === null;
          const mort = whyNotMortgage(s, seat, i) === null;
          return (
            <li key={i} className="flex min-h-9 items-center gap-2">
              <Swatch i={i} /><span className="min-w-0 flex-1 truncate">{spaceName(s.rules, i)}</span><Buildings n={o.houses} />
              {o.houses > 0 ? <button type="button" className="btn btn-line btn-sm" disabled={!sell} title={whyNotSell(s, seat, i) ?? undefined} onClick={() => act({ t: 'sell', space: i })}>Sell +{m(sellValue(s, i))}</button>
                : o.mortgaged ? <span className="text-[12.5px] text-faint">Mortgaged</span>
                : <button type="button" className="btn btn-line btn-sm" disabled={!mort} title={whyNotMortgage(s, seat, i) ?? undefined} onClick={() => act({ t: 'mortgage', space: i })}>Mortgage +{m(BOARD[i]!.mortgage)}</button>}
            </li>
          );
        })}
      </ul>
      <div className="mt-2.5 flex gap-2">
        {s.rules.trading && !lost && <button type="button" className="btn btn-line flex-1" onClick={() => openDialog({ k: 'trade' })}><Handshake />Trade</button>}
        {sure ? <button type="button" className="btn btn-bad flex-1" onClick={() => act({ t: 'bankrupt' })}>Yes, go bankrupt</button> : <button type="button" className={cx('btn flex-1', lost ? 'btn-bad' : 'btn-quiet')} onClick={() => setSure(true)}>Declare bankruptcy</button>}
      </div>
    </Frame>
  );
}
