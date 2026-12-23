import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefCallback } from 'react';
import { deadline, type GameState } from '@meridian/game';
import { mixer } from '../audio/mixer.ts';
import { reducedMotion } from '../store/prefs.ts';
import { useGame } from '../store/game.ts';

export function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (l) => {
      const m = matchMedia(q);
      m.addEventListener('change', l);
      return () => m.removeEventListener('change', l);
    },
    () => matchMedia(q).matches,
  );
}
/**
 * How a match is laid out, so that the board is as large as the window allows. A board of 560px and more
 * holds the decision in its middle: with everything else in columns on both sides (`three`), in one beside
 * it (`two`), or above and below it on a tablet held upright (`tall`). A smaller one has the decision next
 * to it, on a phone held sideways (`side`), or under it (`stack`).
 */
export type Layout = 'three' | 'two' | 'tall' | 'side' | 'stack';
export function useLayout(): Layout {
  const wide = useMedia('(min-aspect-ratio: 1/1)');
  const two = useMedia('(min-width: 890px) and (min-height: 586px)');
  // The third column is for windows that are wide enough to give it away.
  const three = useMedia('(min-width: 1424px), (min-width: 1240px) and (min-aspect-ratio: 19/10)');
  const tall = useMedia('(min-width: 660px) and (min-height: 860px)');
  return wide ? (!two ? 'side' : three ? 'three' : 'two') : tall ? 'tall' : 'stack';
}
/** The width of an element in pixels: a drawing made to it keeps its text at the size it was given. */
export function useWidth(first: number): [RefCallback<HTMLElement>, number] {
  const [width, set] = useState(first);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const o = new ResizeObserver(([e]) => set(Math.round(e!.contentRect.width) || first));
    o.observe(el);
    return () => o.disconnect();
  }, [first]);
  return [ref, width];
}
export const useSound = () => useSyncExternalStore(mixer.subscribe, () => mixer.settings);

/** Counts from the old number to the new one. */
export function useCount(v: number, ms = 450): number {
  const [shown, set] = useState(v);
  const at = useRef(v);
  useEffect(() => {
    const from = at.current;
    if (from === v) return;
    if (reducedMotion() || document.hidden) {
      at.current = v;
      set(v);
      return;
    }
    const t0 = performance.now();
    let id = requestAnimationFrame(function tick(t) {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      at.current = Math.round(from + (v - from) * (1 - (1 - k) ** 3));
      set(at.current);
      if (k < 1) id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [v, ms]);
  return shown;
}

/** Seconds left for the current decision, and the share of the time that is left. */
export function useClock(s: GameState | null): { left: number; share: number } | null {
  useGame((g) => g.pulse);
  const { table } = useGame.getState();
  if (!s || !table) return null;
  const end = deadline(s);
  if (end === null) return null;
  const total = (s.auction ? s.rules.auctionSeconds : s.rules.turnSeconds) * 1000;
  const ms = Math.max(0, end - table.now());
  return { left: Math.ceil(ms / 1000), share: Math.min(1, ms / total) };
}
