import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDownLeft, ZoomIn, ZoomOut } from 'lucide-react';
import { BOARD, spaceName, type BoardId, type GameState } from '@meridian/game';
import { inkOf } from '../art/colors.ts';
import { SpaceIcon } from '../art/SpaceIcon.tsx';
import { Token } from '../art/Token.tsx';
import { money } from '../lib/format.ts';
import { cellOf, sideOf, spot } from '../lib/spots.ts';
import { stepMs } from '../present/timing.ts';
import { useGame } from '../store/game.ts';
import { openDialog } from '../store/ui.ts';
import { Hotel, House } from './bits.tsx';

/** Where the long words of the built-in names may break. The printed board breaks Mediterranean, too. */
const BREAKS: Record<string, string> = {
  Mediterranean: 'Mediter\u00adranean', Connecticut: 'Connec\u00adticut', Pennsylvania: 'Pennsyl\u00advania', Northumberland: 'Northum\u00adber\u00adland',
  Whitechapel: 'White\u00adchapel', Pentonville: 'Penton\u00adville', Marlborough: 'Marl\u00adborough', Marylebone: 'Maryle\u00adbone', Community: 'Commu\u00adnity',
};
const breakable = (name: string): string => name.replace(/\p{L}{9,}/gu, (w) => BREAKS[w] ?? w).replace('B. & O.', 'B.\u00a0&\u00a0O.');

const Houses = memo(({ n }: { n: number }) => <span className="houses">{n === 5 ? <Hotel className="" /> : Array.from({ length: n }, (_, k) => <House key={k} className="" />)}</span>);

interface CellProps { i: number; board: BoardId; name: string; price: string; owner: number | null; houses: number; mortgaged: boolean; lit: string; label: string }
const Cell = memo(function Cell({ i, board, name, price, owner, houses, mortgaged, lit, label }: CellProps) {
  const s = BOARD[i]!;
  const { col, row } = cellOf(i);
  const corner = i % 10 === 0;
  return (
    <button type="button" className="cell" style={{ gridColumn: col + 1, gridRow: row + 1, ...(s.group && { '--tone': inkOf(i) }) } as React.CSSProperties} aria-label={label} onClick={() => openDialog({ k: 'space', space: i })}
      data-space={i} data-kind={s.kind} data-side={corner ? undefined : sideOf(i)} data-lit={lit} data-mortgaged={mortgaged}>
      {corner ? <Corner i={i} board={board} name={name} price={price} /> : (
        <>
          {s.group && <span className="band" />}
          <span className="face">
            <span className="name">{breakable(name)}</span>
            <span className="foot">
              <SpaceIcon i={i} board={board} className="icon" />
              {mortgaged ? <span className="price off">Mortgaged</span> : price && <span className="price num">{price}</span>}
            </span>
          </span>
          {houses > 0 && <Houses n={houses} />}
          {owner !== null && <Token token={owner} size="var(--badge)" className="badge" />}
        </>
      )}
    </button>
  );
});

function Corner({ i, board, name, price }: { i: number; board: BoardId; name: string; price: string }) {
  if (i === 0) return <span className="face"><span className="price num">{price}</span><span className="go">{name}</span><svg className="arrow" viewBox="0 0 62 16" fill="currentColor"><path d="M14 0v5h48v6H14v5L0 8z" /></svg></span>;
  if (i === 10) return <><span className="lockup"><span className="name">{name}</span><span className="bars" /></span><span className="name visiting">Just visiting</span></>;
  return (
    <span className="face">
      <span className="name">{name}</span>
      <span className="foot"><SpaceIcon i={i} board={board} className="icon" />{i === 30 && <ArrowDownLeft className="arrow" strokeWidth={3} />}</span>
    </span>
  );
}

export function Board({ s, children }: { s: GameState; children?: ReactNode }) {
  const landed = useGame((g) => g.landed);
  const dest = useGame((g) => g.dest);
  const current = s.begun && !s.over ? s.players[s.turn.p]!.pos : -1;
  const [lit, setLit] = useState<number | null>(null);
  useEffect(() => {
    if (!landed) return;
    setLit(landed.space);
    const id = setTimeout(() => setLit(null), 900);
    return () => clearTimeout(id);
  }, [landed]);
  return (
    <div className="board-wrap" data-testid="board">
      <div className="board">
        {BOARD.map((sp) => {
          const o = s.own[sp.i];
          const name = spaceName(s.rules, sp.i);
          const tax = sp.i === 4 ? s.rules.incomeTax : sp.i === 38 ? s.rules.luxuryTax : 0;
          const price = sp.price ? money(sp.price, s.rules) : tax ? `Pay ${money(tax, s.rules)}` : sp.i === 0 && s.rules.goSalary ? `Collect ${money(s.rules.goSalary, s.rules)}` : '';
          const owner = o ? s.players[o.owner]! : null;
          const here = s.players.filter((p) => !p.out && p.pos === sp.i).map((p) => p.name);
          const label = `${name}${price ? `, ${price}` : ''}${owner ? `, owned by ${owner.name}` : sp.price ? ', for sale' : ''}${o?.houses ? (o.houses === 5 ? ', hotel' : `, ${o.houses} houses`) : ''}${o?.mortgaged ? ', mortgaged' : ''}${here.length ? `. Here: ${here.join(', ')}` : ''}`;
          return <Cell key={sp.i} i={sp.i} board={s.rules.board} name={name} price={price} owner={owner?.token ?? null} houses={o?.houses ?? 0} mortgaged={o?.mortgaged ?? false} label={label} lit={lit === sp.i ? 'land' : dest === sp.i ? 'dest' : current === sp.i ? 'active' : ''} />;
        })}
        <div className="centre">{children}</div>
      </div>
      <Pieces s={s} />
    </div>
  );
}

function Pieces({ s }: { s: GameState }) {
  const moving = useGame((g) => g.moving);
  const spots = useMemo(() => {
    const at = new Map<string, number[]>();
    for (const p of s.players) if (!p.out) at.set(`${p.pos}${p.jailed}`, [...(at.get(`${p.pos}${p.jailed}`) ?? []), p.id]);
    return s.players.map((p) => {
      const l = at.get(`${p.pos}${p.jailed}`) ?? [p.id];
      const place = (small: boolean) => spot(p.pos, Math.max(0, l.indexOf(p.id)), l.length, p.jailed, small);
      const [a, b] = [place(false), place(true)];
      // Which of the two applies is for board.css to say: it knows how large the board is.
      return { '--x': `${a.x}%`, '--y': `${a.y}%`, '--k': a.scale, '--small-x': `${b.x}%`, '--small-y': `${b.y}%`, '--small-k': b.scale };
    });
  }, [s.players]);
  return s.players.filter((p) => !p.out).map((p) => (
    <span key={p.id} className="piece" data-piece={p.id} data-at={p.pos} data-moving={moving === p.id} data-active={!s.over && s.begun && s.turn.p === p.id} style={{ ...spots[p.id], '--hop': `${moving === p.id ? stepMs(6) - 25 : 240}ms` } as React.CSSProperties}>
      <span key={p.pos} className="hop block h-full w-full"><Token token={p.token} size="100%" /></span>
    </span>
  ));
}

/** The board on a small screen: pinch or the button to zoom, drag to look around, and it follows the piece that moves. */
export function ZoomBoard({ children }: { children: ReactNode }) {
  const [zoom, setZoom] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const pos = useGame((g) => (g.shown && g.shown.begun ? g.shown.players[g.moving ?? g.shown.turn.p]!.pos : 0));
  const centreOn = (x: number, y: number, smooth: boolean) => {
    const el = box.current!;
    el.scrollTo({ left: (x / 100) * el.scrollWidth - el.clientWidth / 2, top: (y / 100) * el.scrollHeight - el.clientHeight / 2, behavior: smooth ? 'smooth' : 'instant' });
  };
  useEffect(() => {
    if (zoom <= 1.05 || pinch.current) return;
    const q = spot(pos, 0, 1);
    centreOn(q.x, q.y, true);
  }, [pos, zoom > 1.05]);
  const gap = (e: React.TouchEvent) => Math.hypot(e.touches[0]!.clientX - e.touches[1]!.clientX, e.touches[0]!.clientY - e.touches[1]!.clientY);
  return (
    <div className="relative">
      <div
        ref={box}
        className="aspect-square w-full overflow-auto overscroll-contain"
        style={{ touchAction: 'pan-x pan-y', scrollbarWidth: 'none' }}
        onTouchStart={(e) => { if (e.touches.length === 2) pinch.current = { d: gap(e), z: zoom }; }}
        onTouchMove={(e) => {
          if (e.touches.length !== 2 || !pinch.current) return;
          const el = box.current!;
          const mid = { x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight };
          setZoom(Math.max(1, Math.min(3, (pinch.current.z * gap(e)) / pinch.current.d)));
          requestAnimationFrame(() => centreOn(mid.x * 100, mid.y * 100, false));
        }}
        onTouchEnd={(e) => { if (e.touches.length < 2) pinch.current = null; }}
      >
        <div style={{ width: `${zoom * 100}%`, padding: 5 }}>{children}</div>
      </div>
      <button type="button" style={zoom > 1.05 ? { right: 8, bottom: 8 } : { right: '15.5%', top: '46%' }} className="absolute z-10 grid size-10 place-items-center rounded-full border border-edge bg-raised text-ink shadow-panel" aria-label={zoom > 1.05 ? 'Show the whole board' : 'Zoom in on the board'} onClick={() => setZoom(zoom > 1.05 ? 1 : 2.2)}>{zoom > 1.05 ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}</button>
    </div>
  );
}
