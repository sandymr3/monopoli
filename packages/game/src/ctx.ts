import type { Draws } from './random.ts';
import type { GameEvent, GameState } from './state.ts';

/** One action being applied: the state being changed, what has happened so far, and the dice. */
export interface Ctx {
  s: GameState;
  ev: GameEvent[];
  /** Only for actions that need chance; the engine refuses to run those without it. */
  draws: Draws | null;
}

/** Something a player isn't allowed to do; the message is shown to them. */
export class RuleError extends Error {}

export const check = (why: string | null): void => {
  if (why) throw new RuleError(why);
};
