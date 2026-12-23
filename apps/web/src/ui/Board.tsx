import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { BOARD, type GameState } from '@meridian/game';
import { Token } from '../art/Token.tsx';
import { cellOf, spot } from '../lib/spots.ts';
import { stepMs } from '../present/timing.ts';
import { useGame } from '../store/game.ts';
import { openDialog } from '../store/ui.ts';
import { blank, look, Print, type Space } from './Cell.tsx';

const Cell = memo(function Cell({ label, ...space }: Space & { label: string }) {
  const { col, row } = cellOf(space.i);
  const { style, ...rest } = look(space);
  return <button type="button" {...rest} style={{ ...style, gridColumn: col + 1, gridRow: row + 1 }} aria-label={label} data-space={space.i} onClick={() => openDialog({ k: 'space', space: space.i })}><Print {...space} /></button>;
});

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
          const space = blank(s.rules, sp.i);
          const owner = o ? s.players[o.owner]! : null;
          const here = s.players.filter((p) => !p.out && p.pos === sp.i).map((p) => p.name);
          const label = `${space.name}${space.price ? `, ${space.price}` : ''}${owner ? `, owned by ${owner.name}` : sp.price ? ', for sale' : ''}${o?.houses ? (o.houses === 5 ? ', hotel' : `, ${o.houses} houses`) : ''}${o?.mortgaged ? ', mortgaged' : ''}${here.length ? `. Here: ${here.join(', ')}` : ''}`;
          return <Cell key={sp.i} {...space} owner={owner?.token ?? null} houses={o?.houses ?? 0} mortgaged={o?.mortgaged ?? false} label={label} lit={lit === sp.i ? 'land' : dest === sp.i ? 'dest' : current === sp.i ? 'active' : ''} />;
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
      <button type="button" style={zoom > 1.05 ? { right: 8, bottom: 8 } : { right: '15.5%', top: '46%' }} className="absolute z-10 grid size-11 place-items-center rounded-full border border-edge bg-raised text-ink shadow-panel" aria-label={zoom > 1.05 ? 'Show the whole board' : 'Zoom in on the board'} onClick={() => setZoom(zoom > 1.05 ? 1 : 2.2)}>{zoom > 1.05 ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}</button>
    </div>
  );
}
