import { Home, RotateCcw, Trophy, UsersRound } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { owned, standings, worth, type GameState } from '@meridian/game';
import { Avatar } from '../art/Avatar.tsx';
import { inkOfToken } from '../art/colors.ts';
import { Token } from '../art/Token.tsx';
import { clockTime, count, cx, money } from '../lib/format.ts';
import { OVER_TEXT } from '../lib/describe.ts';
import { useGame } from '../store/game.ts';
import { levelOf, useProfile } from '../store/profile.ts';
import { enter, leave, matchId } from '../store/session.ts';
import { savedMe } from '../net/identity.ts';
import { reducedMotion } from '../store/prefs.ts';
import { closeDialog } from '../store/ui.ts';
import { Dialog } from './Dialog.tsx';
import { useWidth } from './hooks.ts';

export function SummaryDialog({ s }: { s: GameState }) {
  const table = useGame((g) => g.table)!;
  const solo = useGame((g) => g.solo);
  const host = useGame((g) => g.role) === 'host';
  const seat = table.seat;
  const w = s.players[s.over!.winner]!;
  const m = (n: number) => money(n, s.rules);
  const xp = useProfile((p) => p.xp);
  const counted = useProfile((p) => p.history.some((h) => h.id === matchId(table)));
  const sum = (f: (p: GameState['players'][number]) => number) => s.players.reduce((n, p) => n + f(p), 0);
  const facts: [string, string][] = [['Duration', clockTime(s.now)], ['Rounds', String(s.round)], ['Turns', String(sum((p) => p.stats.turns))], ['Rent paid', m(sum((p) => p.stats.rentOut))], ['Properties sold', String(sum((p) => p.stats.bought + p.stats.auctionsWon))], ['Trades', String(sum((p) => p.stats.trades) / 2)]];
  const again = () => {
    const rules = s.rules;
    leave();
    void enter({ kind: 'solo', bots: s.players.length - 1, rules }, savedMe());
  };
  return (
    <Dialog id="summary" title="Match summary" width="58rem" onClose={closeDialog} bare
      footer={
        <>
          <button type="button" className="btn btn-quiet mr-auto" onClick={() => leave()}><Home />Start screen</button>
          {solo ? <button type="button" className="btn btn-main" onClick={again}><RotateCcw />Play again</button> : host ? <button type="button" className="btn btn-main" onClick={() => { closeDialog(); table.toLobby(); }}><UsersRound />Back to the lobby</button> : <p className="text-[13px] text-faint">The host can take everyone back to the lobby for another match.</p>}
        </>
      }>
      <Confetti />
      <div className="px-5 pb-5">
        <div className="flex items-center gap-4 rounded-xl border border-highlight bg-highlight/12 px-5 py-4">
          <span className="relative"><Avatar n={w.avatar} size="4.5rem" /><Token token={w.token} size="2rem" className="absolute -right-2 -bottom-2" /></span>
          <div className="min-w-0 pl-1"><p className="flex items-center gap-1.5 text-[13px] font-semibold text-note"><Trophy className="size-4" />Winner</p><p className="font-display text-2xl leading-tight font-semibold wrap-anywhere sm:text-3xl" data-testid="winner">{w.name}{w.id === seat && ', you won!'}</p><p className="text-soft">{OVER_TEXT[s.over!.why]}, worth {m(worth(s, w.id).total)}</p></div>
        </div>
        <dl className="num mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">{facts.map(([k, v]) => <div key={k}><dt className="text-[13px] text-faint">{k}</dt><dd className="font-display text-lg font-medium">{v}</dd></div>)}</dl>
        <WorthChart s={s} />
        <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Final standings">
          {/* On a phone only what decides the match. The rest is in everyone's properties. */}
          <table className="num w-full text-[14px] md:min-w-[42rem] max-md:[&_:is(td,th):nth-child(n+5)]:hidden">
            <thead><tr className="text-right text-[13px] text-faint [&_th]:pb-1.5 [&_th]:font-normal"><th className="text-left">Player</th><th>Net worth</th><th>Cash</th><th>Properties</th><th>Rent collected</th><th>Best rent</th><th>Spent</th><th>Turns</th></tr></thead>
            <tbody>
              {standings(s).map((p, k) => {
                const x = s.players[p]!;
                return (
                  <tr key={p} className={cx('border-t border-line text-right [&_td]:py-2', p === seat && 'bg-accent/8')}>
                    <td className="flex items-center gap-2.5 text-left"><span className="w-4 text-faint">{k + 1}</span><Avatar n={x.avatar} size="1.75rem" /><span className="font-medium">{x.name}</span>{x.out && <span className="text-[13px] text-faint">{x.out.why === 'forfeit' ? 'left' : 'bankrupt'}</span>}</td>
                    <td className="font-medium">{m(x.out ? 0 : worth(s, p).total)}</td><td>{m(x.cash)}</td><td>{owned(s, p).length}</td><td>{m(x.stats.rentIn)}</td><td>{m(x.stats.bestRent)}</td><td>{m(x.stats.spent)}</td><td>{x.stats.turns}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {counted && <p className="mt-4 text-[13.5px] text-faint">Added to your record. You are level {levelOf(xp).level}, {levelOf(xp).title}.</p>}
      </div>
    </Dialog>
  );
}

/** Net worth of everyone, round by round. Names are in the legend; the values follow the pointer or the arrow keys. */
function WorthChart({ s }: { s: GameState }) {
  const [at, setAt] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const box = useRef<SVGSVGElement>(null);
  const [room, W] = useWidth(320);
  const rounds = useMemo(() => [...s.track, s.players.map((p) => (p.out ? 0 : worth(s, p.id).total))], [s]);
  if (rounds.length < 3) return null;
  const H = 230;
  const L = 42;
  const B = 24;
  const max = Math.max(...rounds.flat(), 1);
  const step = [500, 1000, 2000, 2500, 5000, 10000, 20000, 50000].find((x) => max / x <= 4) ?? 100000;
  const top = Math.ceil(max / step) * step;
  const x = (i: number) => L + (i / (rounds.length - 1)) * (W - L - 12);
  const y = (v: number) => 8 + (1 - Math.max(0, v) / top) * (H - B - 8);
  const order = standings(s);
  const name = (i: number) => (i === rounds.length - 1 ? 'End' : `Round ${i + 1}`);
  // A player who is out stops: their line ends at zero instead of running along the bottom.
  const line = (p: number) => {
    const end = rounds.findIndex((r, i) => i > 0 && r[p]! <= 0 && rounds.slice(i).every((q) => q[p]! <= 0));
    return rounds.slice(0, end < 0 ? undefined : end + 1).map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r[p]!).toFixed(1)}`).join('');
  };
  const point = (cx: number) => {
    const r = box.current!.getBoundingClientRect();
    setAt(Math.max(0, Math.min(rounds.length - 1, Math.round((((cx - r.left) / r.width) * W - L) / ((W - L - 12) / (rounds.length - 1))))));
  };
  const every = Math.ceil((rounds.length * 70) / W);
  return (
    <section className="mt-5" aria-label="Net worth by round">
      <div className="flex items-center justify-between"><h3 className="text-[15px]">Net worth by round</h3><button type="button" className="btn btn-quiet btn-sm" onClick={() => setAsTable(!asTable)}>{asTable ? 'Show the chart' : 'Show as a table'}</button></div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-soft">{order.map((p) => <li key={p} className="flex items-center gap-1.5"><Token token={s.players[p]!.token} size="1.1rem" />{s.players[p]!.name}</li>)}</ul>
      {asTable ? (
        <div className="mt-2 max-h-60 overflow-auto" tabIndex={0} role="region" aria-label="Net worth by round, table">
          <table className="num w-full text-right text-[13px]"><thead className="sticky top-0 bg-surface text-faint"><tr><th className="py-1 text-left font-normal">Round</th>{order.map((p) => <th key={p} className="px-2 font-normal">{s.players[p]!.name}</th>)}</tr></thead>
            <tbody>{rounds.map((r, i) => <tr key={i} className="border-t border-line"><td className="py-1 text-left">{name(i)}</td>{order.map((p) => <td key={p} className="px-2">{money(r[p]!, s.rules)}</td>)}</tr>)}</tbody></table>
        </div>
      ) : (
        <div ref={room} className="relative mt-2">
          <svg ref={box} viewBox={`0 0 ${W} ${H}`} className="block w-full touch-pan-y" role="img" tabIndex={0} aria-label={`Net worth from round 1 to the end. ${order.map((p) => `${s.players[p]!.name} finished with ${money(rounds.at(-1)![p]!, s.rules)}`).join(', ')}.`}
            onPointerMove={(e) => point(e.clientX)} onPointerDown={(e) => point(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
            onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); setAt(Math.max(0, Math.min(rounds.length - 1, (at ?? (d > 0 ? -1 : rounds.length)) + d))); } }}>
            {Array.from({ length: top / step + 1 }, (_, k) => k * step).map((v) => <g key={v}><path d={`M${L} ${y(v)}H${W - 12}`} stroke={v ? 'var(--line)' : 'var(--edge)'} /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="13" fill="var(--faint)">{v >= 1000 ? `${v / 1000}k` : v}</text></g>)}
            {rounds.map((_, i) => (i % every === 0 && i < rounds.length - 1 ? <text key={i} x={x(i)} y={H - 5} textAnchor="middle" fontSize="13" fill="var(--faint)">{i + 1}</text> : null))}
            {[...order].reverse().map((p) => <path key={p} d={line(p)} fill="none" stroke={inkOfToken(s.players[p]!.token)} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />)}
            {at !== null && <><path d={`M${x(at)} 8V${H - B}`} stroke="var(--edge)" />{order.map((p) => rounds[at]![p]! > 0 && <circle key={p} cx={x(at)} cy={y(rounds[at]![p]!)} r="4.5" fill={inkOfToken(s.players[p]!.token)} stroke="var(--surface)" strokeWidth="2" />)}</>}
          </svg>
          {at !== null && (
            <div className="pointer-events-none absolute top-1 z-10 rounded-lg border border-line bg-raised px-3 py-2 text-[13px] shadow-xl" style={{ left: `${(x(at) / W) * 100}%`, transform: `translateX(${at > rounds.length / 2 ? 'calc(-100% - 12px)' : '12px'})` }}>
              <p className="mb-1 text-faint">{name(at)}</p>
              {[...order].sort((a, b) => rounds[at]![b]! - rounds[at]![a]!).map((p) => <p key={p} className="num flex items-center gap-2"><span className="h-0.5 w-3" style={{ background: inkOfToken(s.players[p]!.token) }} /><b className="font-semibold">{money(rounds[at]![p]!, s.rules)}</b><span className="text-soft">{s.players[p]!.name}</span></p>)}
            </div>
          )}
        </div>
      )}
      <p className="sr-only">{count(rounds.length - 1, 'round')}</p>
    </section>
  );
}

function Confetti() {
  const [bits] = useState(() => (reducedMotion() ? [] : Array.from({ length: 46 }, (_, k) => ({ x: Math.random() * 100, d: Math.random() * 1.6, t: 2.6 + Math.random() * 2, c: ['orange', 'sky', 'yellow', 'green'][k % 4], r: 400 + Math.random() * 900, w: 5 + Math.random() * 6 }))));
  return <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden>{bits.map((b, k) => <span key={k} className="absolute top-0 rounded-[1px]" style={{ left: `${b.x}%`, width: b.w, height: b.w * 1.7, background: `var(--g-${b.c})`, '--turn': `${b.r}deg`, animation: `confetti ${b.t}s ${b.d}s cubic-bezier(.3,.2,.7,1) both` } as React.CSSProperties} />)}</div>;
}
