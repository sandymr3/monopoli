import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
