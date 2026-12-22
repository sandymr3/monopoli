import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Lock, ParkingCircle, Siren, ZoomIn, ZoomOut } from 'lucide-react';
import { BOARD, spaceName, type GameState } from '@meridian/game';
import { inkOf, inkOfToken } from '../art/colors.ts';
import { Landmark } from '../art/Landmark.tsx';
import { Token } from '../art/Token.tsx';
import { money } from '../lib/format.ts';
import { stepMs } from '../present/timing.ts';
import { useGame } from '../store/game.ts';
import { openDialog } from '../store/ui.ts';
import { Hotel, House } from './bits.tsx';

// The grid: corners are 1.45 cells deep. GO sits bottom right and play runs clockwise.
const DEEP = 1.45;
const TOTAL = 9 + DEEP * 2;
const PAD = 0.55;
const at = (k: number): number => PAD + ((k === 0 ? DEEP / 2 : k === 10 ? TOTAL - DEEP / 2 : DEEP + k - 0.5) / TOTAL) * (100 - PAD * 2);
const cellOf = (i: number): { col: number; row: number } => (i <= 10 ? { col: 10 - i, row: 10 } : i <= 20 ? { col: 0, row: 20 - i } : i <= 30 ? { col: i - 20, row: 0 } : { col: 10, row: i - 30 });
const sideOf = (i: number): 'b' | 'l' | 't' | 'r' => (i < 10 ? 'b' : i < 20 ? 'l' : i < 30 ? 't' : 'r');

/** Where a piece stands: spread out when several share a space. In percent of the board. */
export function spot(i: number, k: number, n: number, jailed = false): { x: number; y: number; scale: number } {
  const { col, row } = cellOf(i);
  let x = at(col);
  let y = at(row);
  const scale = n > 6 ? 0.68 : n > 4 ? 0.76 : n > 2 ? 0.86 : 1;
  if (i === 10) {
    if (jailed) return { x: x + 1.7 + ((k % 2) - 0.5) * 2.6 * Math.min(1, n - 1), y: y - 1.7 + (Math.floor(k / 2) - (Math.ceil(n / 2) - 1) / 2) * 2.6, scale: Math.min(scale, 0.86) };
    // Just visiting: along the outside edge, left then below.
    const edge = 4.4 - k * 2.5;
    return k < 4 ? { x: x - 4.5, y: y - edge + 1.2, scale: 0.72 } : { x: x - 4.5 + (k - 3) * 2.5, y: y + 4.5, scale: 0.72 };
  }
  const across = n === 1 ? 0 : ((k % 2) - 0.5) * 3.3;
  const rows = Math.ceil(n / 2);
  const along = n === 1 ? 0 : (Math.floor(k / 2) - (rows - 1) / 2) * (rows > 2 ? 2.5 : 3);
  const s = sideOf(i);
  const corner = i % 10 === 0;
  if (corner || s === 'b' || s === 't') {
    x += across;
    y += along + (corner ? 2.6 : s === 'b' ? 0.9 : -0.9);
  } else {
    x += along + (s === 'l' ? -0.9 : 0.9);
    y += across * 0.75;
  }
  return { x, y, scale };
}

const Buildings = memo(({ n }: { n: number }) => (n ? <span className="houses">{n === 5 ? <Hotel className="" /> : Array.from({ length: n }, (_, k) => <House key={k} className="" />)}</span> : null));

const Cell = memo(function Cell({ i, name, price, owner, houses, mortgaged, lit, label }: { i: number; name: string; price: string; owner: number | null; houses: number; mortgaged: boolean; lit: string; label: string }) {
  const s = BOARD[i]!;
  const { col, row } = cellOf(i);
  const place = { gridColumn: col + 1, gridRow: row + 1 };
  const open = () => openDialog({ k: 'space', space: i });
  if (i % 10 === 0)
    return <button type="button" className="cell corner" style={place} data-space={i} data-lit={lit} aria-label={label} onClick={open}><Corner i={i} /></button>;
  return (
    <button type="button" className="cell" style={place} data-space={i} data-side={sideOf(i)} data-lit={lit} data-mortgaged={mortgaged} aria-label={label} onClick={open}>
      {s.price > 0 && <span className="band" style={{ background: inkOf(i), backgroundImage: 'linear-gradient(180deg,#ffffff2b,transparent)' }} />}
      <span className="face">
        <span className="words"><span className="label">{name}</span><Landmark i={i} className="art" {...(s.group && { tint: inkOf(i) })} /><span className="price num">{price}</span></span>
      </span>
      <Buildings n={houses} />
      {owner !== null && (
        <>
          <span className="own" style={{ background: inkOfToken(owner) }} />
          <Token token={owner} size="1.75cqw" className="flag" />
        </>
      )}
      {mortgaged && <span className="seal">MORTGAGED</span>}
    </button>
  );
});

function Corner({ i }: { i: number }) {
  if (i === 0) return <><span style={{ fontSize: '3.8cqw', fontWeight: 700, lineHeight: 0.9, color: '#0d7a56', marginTop: '-3.4cqw' }}>GO</span><ArrowLeft style={{ width: '5cqw', height: '2.4cqw', color: '#c23a30' }} strokeWidth={2.6} /></>;
  if (i === 10)
    return (
      <>
        <span className="absolute grid place-items-center" style={{ top: 0, right: 0, width: '70%', height: '70%', background: '#dd8427', borderLeft: '1px solid #10182755', borderBottom: '1px solid #10182755' }}>
          <Lock style={{ width: '3.4cqw', height: '3.4cqw', color: '#3b1d05' }} />
        </span>
        <span className="absolute label" style={{ bottom: '0.9cqw', right: '1cqw' }}>Just visiting</span>
        <span className="absolute label" style={{ top: '0.6cqw', right: '3.1cqw', color: '#3b1d05' }}>Jail</span>
      </>
    );
  if (i === 20) return <><span className="label">Free</span><ParkingCircle style={{ width: '4.6cqw', height: '4.6cqw', color: '#c23a30' }} strokeWidth={1.7} /><span className="label">Parking</span></>;
  return <><span className="label">Go to</span><Siren style={{ width: '4.4cqw', height: '4.4cqw', color: '#29428f' }} strokeWidth={1.7} /><span className="label">Jail</span></>;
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
          const price = sp.price ? money(sp.price, s.rules) : tax ? `Pay ${money(tax, s.rules)}` : '';
          const owner = o ? s.players[o.owner]! : null;
          const here = s.players.filter((p) => !p.out && p.pos === sp.i).map((p) => p.name);
          const label = `${name}${price ? `, ${price}` : ''}${owner ? `, owned by ${owner.name}` : sp.price ? ', for sale' : ''}${o?.houses ? (o.houses === 5 ? ', hotel' : `, ${o.houses} houses`) : ''}${o?.mortgaged ? ', mortgaged' : ''}${here.length ? `. Here: ${here.join(', ')}` : ''}`;
          return <Cell key={sp.i} i={sp.i} name={name} price={price} owner={owner?.token ?? null} houses={o?.houses ?? 0} mortgaged={o?.mortgaged ?? false} label={label} lit={lit === sp.i ? 'land' : dest === sp.i ? 'dest' : current === sp.i ? 'active' : ''} />;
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
      return spot(p.pos, l.indexOf(p.id), l.length, p.jailed);
    });
  }, [s.players]);
  return s.players.filter((p) => !p.out).map((p) => {
    const q = spots[p.id]!;
    return (
      <span key={p.id} className="piece" data-piece={p.id} data-at={p.pos} data-moving={moving === p.id} data-active={!s.over && s.begun && s.turn.p === p.id} style={{ left: `${q.x}%`, top: `${q.y}%`, scale: moving === p.id ? 1.12 : q.scale, '--hop': `${moving === p.id ? stepMs(6) - 25 : 240}ms` } as React.CSSProperties}>
        <span key={p.pos} className="hop block h-full w-full"><Token token={p.token} size="100%" /></span>
      </span>
    );
  });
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
      <button type="button" style={zoom > 1.05 ? { right: 8, bottom: 8 } : { right: '14%', bottom: '14%' }} className="absolute z-10 grid size-10 place-items-center rounded-full border border-gold/50 bg-navy/90 text-paper" aria-label={zoom > 1.05 ? 'Show the whole board' : 'Zoom in on the board'} onClick={() => setZoom(zoom > 1.05 ? 1 : 2.2)}>{zoom > 1.05 ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}</button>
    </div>
  );
}
