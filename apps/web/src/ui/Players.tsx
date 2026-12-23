import { AlertTriangle, Bot, Eye, Lock, WifiOff } from 'lucide-react';
import { memo } from 'react';
import { danger, owned, spaceName, worth, type GameState } from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { Token } from '../art/Token.tsx';
import { WHY } from '../lib/describe.ts';
import { count, cx, money } from '../lib/format.ts';
import { useGame, type Tx } from '../store/game.ts';
import { openDialog } from '../store/ui.ts';
import { Cash, SetBars } from './bits.tsx';
import { useMedia } from './hooks.ts';

const inTurn = (s: GameState): number[] => (s.begun ? s.order : s.players.map((p) => p.id));

/** Everyone at the table, in turn order: their cash, how they are doing and what they collect. `pairs` puts two in a row. */
export function Players({ s, pairs }: { s: GameState; pairs?: boolean }) {
  const seat = useGame((g) => g.table?.seat ?? null);
  const tx = useGame((g) => g.tx);
  const watchers = useGame((g) => g.room?.members.filter((m) => m.spectator && m.peer).length ?? 0);
  const order = inTurn(s);
  // Many players in a low window: the properties move up a line, so that everyone is still in view.
  const low = useMedia(`(max-height: ${144 + 83 * order.length}px)`) && !pairs;
  return (
    <section aria-label="Players" className={cx('grid gap-1.5', pairs && 'grid-cols-2')}>
      {order.map((p) => <Card key={p} s={s} p={p} mine={p === seat} tx={tx[p]} tight={order.length > 5} low={low} />)}
      {watchers > 0 && <p className="flex items-center gap-1.5 px-1 text-[13px] text-faint"><Eye className="size-4" />{watchers} watching</p>}
    </section>
  );
}

const Card = memo(function Card({ s, p, mine, tx, tight, low }: { s: GameState; p: number; mine: boolean; tx: Tx | undefined; tight: boolean; low: boolean }) {
  const me = s.players[p]!;
  const turn = s.begun && !s.over && s.turn.p === p;
  const risk = danger(s, p);
  const total = money(worth(s, p).total, s.rules);
  const gone = me.out && 'opacity-60 grayscale';
  // There is room for one of them in words, the most urgent. The others are only a sign.
  const signs = [
    me.awaySince !== null && { icon: <WifiOff />, text: 'Offline', tone: 'text-bad' },
    risk === 'critical' && { icon: <AlertTriangle />, text: 'At risk', tone: 'text-bad', why: 'One bad landing could bankrupt them' },
    me.jailed && { icon: <Lock />, text: 'In Jail', tone: 'text-note' },
    risk === 'low' && { icon: <AlertTriangle />, text: 'Low cash', tone: 'text-note' },
  ].filter((x) => !!x);
  return (
    <button type="button" data-testid="player" data-purse={p} data-name={me.name} data-cash={me.cash} data-turn={turn} onClick={() => openDialog({ k: 'portfolio', p })}
      aria-label={`${me.name}${mine ? ' (you)' : ''}: ${money(me.cash, s.rules)} cash, net worth ${total}, ${count(owned(s, p).length, 'property', 'properties')}, on ${spaceName(s.rules, me.pos)}${turn ? ', playing now' : ''}${me.out ? ', out of the match' : signs.map((x) => `, ${x.text}`).join('')}. Show properties.`}
      className={cx('w-full min-w-0 rounded-xl border px-2.5 text-left transition-colors', tight ? 'py-1.5' : 'py-2', turn ? 'border-highlight bg-highlight/14' : 'border-line bg-surface hover:border-edge', me.out && 'text-faint')}>
      <span className="flex items-center gap-3">
        <span className="relative flex-none"><Avatar n={me.avatar} size={tight ? '2.1rem' : '2.4rem'} className={cx(gone)} /><Token token={me.token} size="1.25rem" className={cx('absolute -right-1.5 -bottom-1', gone)} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="min-w-0 truncate font-medium">{me.name}</span>
            {mine && <span className="text-[13px] text-soft">you</span>}
            {me.bot && <Bot className="size-4 flex-none text-faint" aria-label="Bot" />}
            <Cash v={me.cash} s={s} className={cx('ml-auto font-display text-[17px] leading-snug font-semibold', risk === 'critical' && 'text-bad')} />
          </span>
          <span className="flex items-center gap-2 text-[13px] leading-snug whitespace-nowrap text-faint [&_svg]:size-3.5">
            {me.out ? <span>{me.out.why === 'forfeit' ? 'Left the match' : 'Bankrupt'}</span> : (
              <>
                {signs.map((x, k) => <span key={x.text} className={cx('inline-flex items-center gap-1', x.tone)} title={x.why ?? x.text}>{x.icon}{k === 0 && x.text}</span>)}
                {low && <SetBars s={s} p={p} className="min-w-0 !flex-nowrap overflow-hidden" />}
                {tx ? <span key={tx.key} className={cx('num ml-auto font-medium', tx.amount > 0 ? 'text-good' : 'text-bad')} title={WHY[tx.why]} style={{ animation: 'rise .3s' }}>{tx.amount > 0 ? '+' : ''}{money(tx.amount, s.rules)}</span>
                  : !low && <span className="num ml-auto">worth {total}</span>}
              </>
            )}
          </span>
        </span>
      </span>
      {!me.out && !low && <SetBars s={s} p={p} className="mt-1.5" />}
    </button>
  );
});

/** The same people, only with their cash, for small screens: in a row, or `wrap`ped where there is no more width. Four fit side by side on a phone, with their tokens instead of their faces. */
export function PlayerStrip({ s, wrap }: { s: GameState; wrap?: boolean }) {
  const seat = useGame((g) => g.table?.seat ?? null);
  const narrow = !wrap && s.players.length > 3;
  return (
    <div className="@container flex-none">
      <section aria-label="Players" className={wrap ? cx('grid gap-1.5', s.players.length === 4 ? 'grid-cols-2' : 'grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))]') : cx('flex gap-1.5 overflow-x-auto px-2 py-1.5', narrow && '@max-[36rem]:gap-1 @max-[36rem]:px-1.5')} style={{ scrollbarWidth: 'none' }}>
        {inTurn(s).map((p) => {
          const me = s.players[p]!;
          const turn = s.begun && !s.over && s.turn.p === p;
          const gone = me.out ? 'opacity-60 grayscale' : '';
          const signs = (me.jailed || me.awaySince !== null) && <>{me.jailed && <Lock className="text-note" aria-label="In Jail" />}{me.awaySince !== null && <WifiOff className="text-bad" aria-label="Offline" />}</>;
          return (
            <button key={p} type="button" data-testid="player" data-purse={p} data-name={me.name} data-cash={me.cash} data-turn={turn} onClick={() => openDialog({ k: 'portfolio', p })}
              ref={(el) => { if (el && turn && !wrap) el.parentElement!.scrollTo({ left: el.offsetLeft - 60, behavior: 'smooth' }); }}
              className={cx('flex min-w-0 flex-none grow items-center gap-2.5 rounded-xl border py-1 pr-3 pl-1.5 text-left', turn ? 'border-highlight bg-highlight/14' : 'border-line bg-surface', narrow && '@max-[36rem]:gap-1 @max-[36rem]:px-1')}>
              <span className={cx('relative flex-none', gone, narrow && '@max-[36rem]:hidden')}><Avatar n={me.avatar} size="1.9rem" /><Token token={me.token} size="1.05rem" className="absolute -right-1.5 -bottom-1" /></span>
              {narrow && (
                <span className="flex flex-none flex-col items-center gap-px @min-[36rem]:hidden">
                  <Token token={me.token} size="1.25rem" className={gone} />
                  {/* Under the token, so that the name keeps its width. */}
                  {signs && <span className="flex [&_svg]:size-3.5">{signs}</span>}
                </span>
              )}
              <span className="min-w-0 flex-1">
                {/* The cash decides the width, so that a long name pushes nobody off the row. */}
                <span className="flex w-0 min-w-full items-center gap-1 text-[13px] leading-tight text-soft [&_svg]:size-3.5 [&_svg]:flex-none"><span className="truncate">{p === seat ? 'You' : me.name}</span>{signs && <span className={cx('flex flex-none gap-1', narrow && '@max-[36rem]:hidden')}>{signs}</span>}</span>
                {me.out ? <span className="block text-[13px] leading-[1.45] text-faint">Out</span> : <Cash v={me.cash} s={s} className={cx('block font-display text-[15px] leading-tight font-semibold', danger(s, p) === 'critical' && 'text-bad')} />}
              </span>
            </button>
          );
        })}
      </section>
    </div>
  );
}
