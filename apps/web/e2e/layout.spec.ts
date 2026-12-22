import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { create, open, playUntil, seatOf, toRoll } from './helpers.ts';

const SIZES = { desktop: [1440, 900], laptop: [1280, 720], tablet: [820, 1180], landscape: [1024, 768], phone: [390, 844], small: [360, 640] } as const;

const axe = async (page: Page, where: string) => {
  await page.waitForTimeout(400); // fades finished
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => `${where}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
};
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

for (const [name, [width, height]] of Object.entries(SIZES)) {
  test(`everything fits on ${name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
    const page = await open(ctx);
    await fits(page);
    await create(page);
    await fits(page);
    await page.getByRole('button', { name: 'Leave' }).click();
    await page.getByTestId('leave').getByRole('button', { name: 'Leave' }).click();
    await page.getByRole('button', { name: 'Quick play' }).click();
    await expect(page.getByTestId('board')).toBeVisible();
    const me = await seatOf(page);
    await playUntil([page], (s) => s.round >= 2 && toRoll(s, me));
    await fits(page);
    // The board is as big as it can be, and the button to play is on screen without scrolling.
    const board = (await page.getByTestId('board').boundingBox())!;
    expect(board.width).toBeGreaterThan(Math.min(width * 0.92, height * (width < 900 ? 0.4 : 0.76)));
    expect(Math.abs(board.width - board.height)).toBeLessThan(2);
    await expect(page.getByRole('button', { name: /^Roll/ })).toBeInViewport({ ratio: 1 });
    await ctx.close();
  });
}

test('no accessibility problems on the main screens', async ({ context }) => {
  const page = await open(context);
  await axe(page, 'home');
  for (const [button, id] of [['How to play', 'help'], ['Options', 'prefs'], ['Credits', 'credits'], ['Your record', 'profile']] as const) {
    await page.getByRole('button', { name: button }).click();
    await axe(page, id);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await create(page);
  await axe(page, 'lobby');
  await page.getByRole('button', { name: 'Add bot' }).click();
  await page.getByRole('button', { name: 'Start match' }).click();
  await playUntil([page], (s) => s.round >= 6 && toRoll(s, s.players.findIndex((p) => !p.bot)));
  await axe(page, 'match');
  for (const [open, id] of [['Portfolio', 'portfolio'], ['Trade', 'trade'], ['Check the dice', 'proofs'], ['Rules of this match', 'rules']] as const) {
    await page.getByRole('button', { name: open, exact: true }).first().click();
    await axe(page, id);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await page.locator('[data-space="1"]').click();
  await axe(page, 'space');
});

test('a dialog closes with Escape and gives focus back', async ({ context }) => {
  const page = await open(context);
  const button = page.getByRole('button', { name: 'How to play' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('help')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});
