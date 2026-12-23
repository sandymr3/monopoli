import { AlertTriangle, Bot, Building2, Eye, Home, Lock, Trophy, WifiOff } from 'lucide-react';
import { memo } from 'react';
import { danger, fullSets, owned, spaceName, worth, type GameState } from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { Token } from '../art/Token.tsx';
import { cx, money } from '../lib/format.ts';
import { useGame, type Tx } from '../store/game.ts';
import { placeOf, WHY } from '../lib/describe.ts';
import { openDialog } from '../store/ui.ts';
import { Cash, SetTicks } from './bits.tsx';

export const buildingsOf = (s: GameState, p: number): { houses: number; hotels: number } => {
  let houses = 0;
  let hotels = 0;
  for (const o of s.own) if (o?.owner === p) { if (o.houses === 5) hotels++; else houses += o.houses; }
  return { houses, hotels };
};

/** Everyone at the table, in turn order, with what they hold. Choosing one opens their portfolio. */
export function Players({ s }: { s: GameState }) {
  const seat = useGame((g) => g.table?.seat ?? null);
  const tx = useGame((g) => g.tx);
  const watchers = useGame((g) => g.room?.members.filter((m) => m.spectator && m.peer).length ?? 0);
  const order = s.begun ? s.order : s.players.map((p) => p.id);
  return (
    <section aria-label="Players" className={cx('flex flex-col', order.length > 6 ? 'gap-1' : 'gap-1.5')}>
      {order.map((p) => <Card key={p} s={s} p={p} mine={p === seat} tx={tx[p]} tight={order.length > 6} />)}
      {watchers > 0 && <p className="px-1 text-[12.5px] text-faint"><Eye className="mr-1 inline size-3.5" />{watchers} watching</p>}
    </section>
  );
}

const Card = memo(function Card({ s, p, mine, tx, tight }: { s: GameState; p: number; mine: boolean; tx: Tx | undefined; tight: boolean }) {
  const me = s.players[p]!;
  const turn = s.begun && !s.over && s.turn.p === p;
  const b = buildingsOf(s, p);
  const risk = danger(s, p);
  const sets = fullSets(s, p).length;
  return (
    <button type="button" data-testid="player" data-purse={p} data-name={me.name} data-cash={me.cash} data-turn={turn} onClick={() => openDialog({ k: 'portfolio', p })}
      aria-label={`${me.name}${mine ? ' (you)' : ''}: ${money(me.cash, s.rules)} cash, net worth ${money(worth(s, p).total, s.rules)}, ${owned(s, p).length} properties, on ${spaceName(s.rules, me.pos)}${turn ? ', playing now' : ''}${me.out ? ', out of the match' : ''}. Open portfolio.`}
      className={cx('relative w-full rounded-xl border px-2.5 text-left transition-colors', tight ? 'py-1' : 'py-2', turn ? 'border-highlight bg-highlight/14' : 'border-line bg-surface hover:border-edge', me.out && 'text-faint')}>
      <div className="flex items-center gap-2.5">
        <span className="relative flex-none"><Avatar n={me.avatar} size={tight ? '2.1rem' : '2.4rem'} className={cx(me.out && 'opacity-60 grayscale')} /><Token token={me.token} size="1.25rem" className={cx('absolute -right-1.5 -bottom-1.5', me.out && 'opacity-60 grayscale')} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="min-w-0 truncate font-medium">{me.name}</span>
            {mine && <span className="text-[12px] text-faint">you</span>}
            <Cash v={me.cash} s={s} className={cx('ml-auto font-display text-[17px] font-semibold', risk === 'critical' ? 'text-bad' : '')} />
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-faint">
            {me.out ? <span>{me.out.why === 'forfeit' ? 'Left the match' : 'Bankrupt'}</span> : (
              <>
                {me.jailed && <span className="inline-flex items-center gap-0.5 text-note"><Lock className="size-3" />In Jail</span>}
                {me.awaySince !== null && <span className="inline-flex items-center gap-0.5 text-bad"><WifiOff className="size-3" />Offline</span>}
                {me.bot && <Bot className="size-3.5" aria-label="Bot" />}
                {!me.jailed && <span className="truncate">{placeOf(s, p)}</span>}
                {risk !== 'ok' && <span className={cx('inline-flex items-center gap-0.5 whitespace-nowrap', risk === 'critical' ? 'text-bad' : 'text-note')} title={risk === 'critical' ? 'One bad landing could bankrupt them' : 'Low on cash'}><AlertTriangle className="size-3" />{risk === 'critical' ? 'At risk' : 'Low cash'}</span>}
              </>
            )}
            {tx && !me.out && <span key={tx.key} className={cx('num ml-auto whitespace-nowrap', tx.amount > 0 ? 'text-good' : 'text-bad')} title={WHY[tx.why]} style={{ animation: 'rise .3s' }}>{tx.amount > 0 ? '+' : ''}{money(tx.amount, s.rules)}</span>}
          </div>
        </div>
      </div>
      {!me.out && (
        <div className={cx('flex items-center justify-between gap-2', tight ? 'mt-0.5' : 'mt-1.5')}>
          <SetTicks s={s} p={p} />
          <span className="num flex flex-none items-center gap-1.5 text-[12px] text-faint">
            {sets > 0 && <span className="inline-flex items-center gap-0.5 text-note" title="Complete colours"><Trophy className="size-3" />{sets}</span>}
            {b.houses > 0 && <span className="inline-flex items-center gap-0.5" title="Houses"><Home className="size-3" />{b.houses}</span>}
            {b.hotels > 0 && <span className="inline-flex items-center gap-0.5" title="Hotels"><Building2 className="size-3" />{b.hotels}</span>}
            <span title="Net worth">{money(worth(s, p).total, s.rules)}</span>
          </span>
        </div>
      )}
    </button>
  );
});

/** The same people as a strip, for small screens. */
export function PlayerStrip({ s }: { s: GameState }) {
  const seat = useGame((g) => g.table?.seat ?? null);
  const order = s.begun ? s.order : s.players.map((p) => p.id);
  return (
    <section aria-label="Players" className="flex gap-1.5 overflow-x-auto px-2 py-1.5" style={{ scrollbarWidth: 'none' }}>
      {order.map((p) => {
        const me = s.players[p]!;
        const turn = s.begun && !s.over && s.turn.p === p;
        return (
          <button key={p} type="button" data-testid="player" data-purse={p} data-name={me.name} data-cash={me.cash} data-turn={turn} onClick={() => openDialog({ k: 'portfolio', p })}
            ref={(el) => { if (el && turn) el.parentElement!.scrollTo({ left: el.offsetLeft - 60, behavior: 'smooth' }); }}
            className={cx('flex flex-none items-center gap-2 rounded-xl border py-1 pr-3 pl-1.5 text-left', turn ? 'border-highlight bg-highlight/14' : 'border-line bg-surface')}>
            <span className={cx('relative', me.out && 'opacity-60 grayscale')}><Avatar n={me.avatar} size="1.9rem" /><Token token={me.token} size="1rem" className="absolute -right-1 -bottom-1" /></span>
            <span>
              <span className="flex max-w-24 items-center gap-1 truncate text-[12px] text-soft">{p === seat ? 'You' : me.name}{me.jailed && <Lock className="size-3 text-note" />}{me.awaySince !== null && <WifiOff className="size-3 text-bad" />}</span>
              {me.out ? <span className="text-[13px] text-faint">Out</span> : <Cash v={me.cash} s={s} className={cx('block font-display text-[15px] leading-tight font-semibold', danger(s, p) === 'critical' && 'text-bad')} />}
            </span>
          </button>
        );
      })}
    </section>
  );
}
