import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import type { useGame } from '../src/store/game.ts';

declare global {
  interface Window {
    /** The store, exposed with `?fast`. */
    game: typeof useGame;
  }
}
export const URL_FAST = '/?net=local&fast';

/** Fails the test on any error in the page. */
export function strict(page: Page): Page {
  page.on('pageerror', (e) => { throw e; });
  page.on('console', (m) => { if (m.type() === 'error') throw new Error(m.text()); });
  return page;
}
export async function open(ctx: BrowserContext | Browser, url = URL_FAST, name?: string): Promise<Page> {
  const page = strict(await ctx.newPage());
  await page.goto(url);
  if (name) await page.getByLabel('Your name').fill(name);
  return page;
}
export async function create(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Create a room' }).click();
  return (await page.getByTestId('room-code').textContent())!;
}
export async function join(page: Page, code: string): Promise<void> {
  await page.getByLabel('Room code or link').fill(code);
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page.getByTestId('room-code')).toHaveText(code);
}
/** Two people in a room, in two tabs. Tabs of one browser are two players. */
export async function pair(ctx: BrowserContext, url = URL_FAST): Promise<{ host: Page; guest: Page; code: string }> {
  const host = await open(ctx, url, 'Harriet');
  const guest = await open(ctx, url, 'Gustav');
  const code = await create(host);
  await join(guest, code);
  await expect(host.getByTestId('member')).toHaveCount(2);
  return { host, guest, code };
}
export async function start(host: Page, ...others: Page[]): Promise<void> {
  await host.getByRole('button', { name: 'Start match' }).click();
  for (const p of [host, ...others]) await expect(p.getByTestId('board')).toBeVisible();
}
/** Opens the menu and picks one thing from it. */
export async function menu(page: Page, item: string): Promise<void> {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByTestId('menu').getByRole('button', { name: item }).click();
}
/** Unfolds the rules that a preset only sums up. */
export const advanced = (page: Page): Promise<void> => page.getByRole('button', { name: /^Advanced rules/ }).click();
export type State = NonNullable<ReturnType<typeof useGame.getState>['live']>;
export const live = (p: Page): Promise<State> => p.evaluate(() => window.game.getState().live!);
/** Gives this page's player some streets, with so many houses on each. On their own screen only: enough to see what that looks like. */
export const deal = (p: Page, houses: Record<number, number>): Promise<void> => p.evaluate((houses) => {
  const g = window.game.getState();
  const s = structuredClone(g.live!);
  for (const [i, n] of Object.entries(houses)) s.own[Number(i)] = { owner: g.table!.seat!, houses: n, mortgaged: false, earned: 0 };
  s.players[g.table!.seat!]!.cash = 1500;
  window.game.setState({ live: s, shown: s });
}, houses);
/** It's this seat's move and rolling is all it can do. Not in Jail: there it could pay as well, and has another panel. */
export const toRoll = (s: State, p: number): boolean => s.turn.p === p && s.turn.canRoll && !s.players[p]!.jailed && s.buy === null && !s.rent && !s.auction && !s.debts.length;
export const seatOf = (p: Page): Promise<number> => p.evaluate(() => window.game.getState().table!.seat!);

/** One press of the obvious button, if it's this page's move. */
export const press = (p: Page, buy = true, bid = true): Promise<string | null> =>
  p.evaluate(({ buy, bid }) => {
    const st = document.querySelector('[data-testid=stage]');
    if (!st) return null;
    const b = [...st.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const pick = (re: RegExp) => b.find((x) => re.test(x.textContent ?? ''));
    const x = pick(/^Roll|^Move/) ?? pick(/^Use pardon/) ?? (buy ? pick(/^Buy for/) : undefined) ?? pick(/^Auction it|^Don/) ?? (bid ? pick(/^Pass/) : undefined) ?? pick(/^End turn/) ?? pick(/^Mortgage|^Sell/) ?? pick(/^Yes, go/) ?? pick(/^Declare/);
    x?.click();
    return x?.textContent ?? null;
  }, { buy, bid });
/** Plays for everyone until `done` holds on the first page. */
export async function playUntil(pages: Page[], done: (s: State) => boolean, o: { buy?: boolean; bid?: boolean; ms?: number } = {}): Promise<State> {
  const end = Date.now() + (o.ms ?? 40_000);
  for (;;) {
    const s = await live(pages[0]!);
    if (done(s)) return s;
    if (Date.now() > end) throw new Error(`gave up in round ${s.round}`);
    for (const p of pages) await press(p, o.buy, o.bid);
    await pages[0]!.waitForTimeout(15);
  }
}
