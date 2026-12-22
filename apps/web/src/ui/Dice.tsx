import { useEffect, useRef } from 'react';
import { DICE_MS } from '../present/timing.ts';
import { reducedMotion } from '../store/prefs.ts';
import { useGame } from '../store/game.ts';

/** Pips by cell of a 3 x 3 grid. */
const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
/** Where each face sits on the cube, and so how to turn the cube to show it. Opposite faces add up to seven. */
const FACE: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };

function Die({ value, roll, n }: { value: number; roll: number; n: number }) {
  const cube = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const seen = useRef(roll);
  const [x, y] = FACE[value]!;
  const rest = `rotateX(${x}deg) rotateY(${y}deg)`;
  useEffect(() => {
    if (seen.current === roll) return;
    seen.current = roll;
    if (reducedMotion() || document.hidden) return;
    const way = n ? -1 : 1;
    const timing = { duration: DICE_MS, easing: 'cubic-bezier(.16,.7,.3,1)' };
    cube.current!.animate([{ transform: `rotateX(${x + 900 + n * 180}deg) rotateY(${y - 720 * way}deg) rotateZ(${200 * way}deg)` }, { transform: `rotateX(${x}deg) rotateY(${y}deg) rotateZ(0deg)` }], timing);
    body.current!.animate(
      [
        { transform: `translate(${way * -14}cqw, 14cqw) scale(.7)`, offset: 0, easing: 'ease-out' },
        { transform: `translate(${way * -4}cqw, -7cqw) scale(1.25)`, offset: 0.34, easing: 'ease-in' },
        { transform: `translate(${way * -1}cqw, 0) scale(1)`, offset: 0.58, easing: 'ease-out' },
        { transform: `translate(${way * 0.3}cqw, -2.2cqw) scale(1.05)`, offset: 0.72, easing: 'ease-in' },
        { transform: 'none', offset: 0.86 },
        { transform: 'none', offset: 1 },
      ],
      { duration: DICE_MS },
    );
  }, [roll, n, x, y]);
  return (
    <div ref={body} className="die">
      <span className="shade" />
      <div ref={cube} className="cube" style={{ transform: rest }}>
        {[1, 2, 3, 4, 5, 6].map((f) => (
          <span key={f} className="side" style={{ transform: `rotateY(${-FACE[f]![1]}deg) rotateX(${-FACE[f]![0]}deg) translateZ(calc(var(--s) / 2))` }}>
            {PIPS[f]!.map((c) => <i key={c} style={{ gridArea: `${Math.ceil(c / 3)} / ${((c - 1) % 3) + 1}` }} />)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Dice() {
  const dice = useGame((g) => g.dice);
  const [a, b] = dice?.values ?? [6, 1];
  const roll = dice?.key ?? 0;
  return (
    <div className="dice-tray" data-testid="dice" data-values={dice ? `${a},${b}` : ''} data-rolling={dice?.rolling ?? false} role="img" aria-label={dice && !dice.rolling ? `Dice: ${a} and ${b}` : 'Dice'}>
      <Die value={a} roll={roll} n={0} />
      <Die value={b} roll={roll} n={1} />
    </div>
  );
}
