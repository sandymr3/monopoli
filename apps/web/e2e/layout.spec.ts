import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { BOARD_IDS } from '@meridian/game';
import { LOOKS } from '../src/store/prefs.ts';
import { create, open, playUntil, seatOf, toRoll } from './helpers.ts';

const SIZES = { desktop: [1440, 900], laptop: [1280, 720], tablet: [820, 1180], landscape: [1024, 768], phone: [390, 844], small: [360, 640] } as const;

/** Everything once, and then the contrast again in each of the other looks. */
const axe = async (page: Page, where: string) => {
  await page.waitForTimeout(400); // fades finished
  const root = page.locator('html');
  const worn = (await root.getAttribute('data-theme'))!;
  const found: string[] = [];
  for (const look of [worn, ...LOOKS.filter((l) => l !== worn)]) {
    if (look !== worn) {
      await root.evaluate((el, l) => { el.dataset.theme = l; }, look);
      await page.waitForTimeout(200); // the colours of buttons fade over
    }
    const check = new AxeBuilder({ page });
    const r = await (look === worn ? check.withTags(['wcag2a', 'wcag2aa', 'wcag21aa']) : check.withRules(['color-contrast'])).analyze();
    found.push(...r.violations.map((v) => `${where} in ${look}: ${v.id} ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} (${n.any[0]?.message ?? ''})`).join(' | ')}`));
  }
  await root.evaluate((el, l) => { el.dataset.theme = l; }, worn);
  expect(found).toEqual([]);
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

test('every name on every board fits its space, whole and next to its price', async ({ browser }) => {
  test.setTimeout(90_000);
  // The last is the narrowest board with names on it: a phone's board has none until it is zoomed.
  for (const [width, height] of [SIZES.desktop, SIZES.laptop, SIZES.landscape, [595, 900]] as const) {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await open(ctx);
    await page.getByRole('button', { name: 'Quick play' }).click();
    const me = await seatOf(page);
    await playUntil([page], (s) => toRoll(s, me));
    await expect.poll(() => page.evaluate(() => window.game.getState().busy)).toBe(false);
    await page.evaluate(() => document.fonts.ready);
    for (const board of BOARD_IDS) {
      for (const mortgaged of [false, true]) {
        const wrong = await page.evaluate(async ({ board, mortgaged }) => {
          const s = structuredClone(window.game.getState().shown!);
          s.rules.board = board;
          // Everything owned, and once everything mortgaged: the most that can stand on a space.
          for (const el of document.querySelectorAll<HTMLElement>('.cell:is([data-kind=street], [data-kind=station], [data-kind=utility])')) s.own[Number(el.dataset.space)] = { owner: 0, houses: 0, mortgaged, earned: 0 };
          window.game.setState({ shown: s });
          await new Promise((r) => setTimeout(r, 60));
          const found: string[] = [];
          for (const cell of document.querySelectorAll<HTMLElement>('.cell')) {
            const box = cell.getBoundingClientRect();
            const parts: [string, DOMRect][] = [];
            for (const name of cell.querySelectorAll('.name')) {
              const text = name.firstChild as Text;
              const size = parseFloat(getComputedStyle(name).fontSize);
              if (size < 11) found.push(`${text.data}: too small`);
              let from = 0;
              // A word may end a line only at a space or where a break is allowed.
              for (const word of text.data.split(/[ \u00ad]/)) {
                const r = document.createRange();
                r.setStart(text, from);
                r.setEnd(text, from + word.length);
                from += word.length + 1;
                // The rest of a word that was broken where it may be comes after its hyphen, on the line above.
                const rects = [...r.getClientRects()].filter((x) => x.width > 0.5);
                const last = rects.at(-1)!;
                if (rects.some((x) => x.top !== last.top && !(x === rects[0] && text.data[from - word.length - 2] === '\u00ad'))) found.push(`${text.data}: "${word}" is broken`);
                parts.push([word, new DOMRect(last.x, last.y + (last.height - size) / 2, last.width, size)]);
              }
            }
            for (const sel of ['.price', '.badge', '.band']) for (const el of cell.querySelectorAll(sel)) parts.push([sel, el.getBoundingClientRect()]);
            for (const [what, r] of parts) if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5) found.push(`${cell.ariaLabel}: ${what} sticks out`);
            const over = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
            for (const [k, [a, ra]] of parts.entries()) for (const [b, rb] of parts.slice(k + 1)) if (!(a === '.badge' && b === '.band') && over(ra, rb)) found.push(`${cell.ariaLabel}: ${a} over ${b}`);
          }
          return found;
        }, { board, mortgaged });
        expect(wrong, `${board} at ${width} x ${height}${mortgaged ? ', mortgaged' : ''}`).toEqual([]);
      }
    }
    await ctx.close();
  }
});

test('no accessibility problems on the main screens, in any look', async ({ context }) => {
  test.setTimeout(120_000);
  const page = await open(context);
  await axe(page, 'home');
  for (const [button, id] of [['How to play', 'help'], ['Theme', 'look'], ['Options', 'prefs'], ['Credits', 'credits'], ['Your record', 'profile']] as const) {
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

test('the look follows the device, until a player picks one', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark', serviceWorkers: 'block' });
  const page = await open(ctx);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dusk');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-theme', 'daylight');
  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('radio', { name: 'Sand' }).click();
  await page.getByRole('radio', { name: 'Colour-blind friendly' }).click();
  await expect(html).toHaveAttribute('data-theme', 'sand');
  // It is on before the game itself has loaded, so nothing flashes.
  const early = await ctx.newPage();
  await early.route('**/*.js', (r) => r.abort());
  await early.goto('/');
  await expect(early.locator('html')).toHaveAttribute('data-theme', 'sand');
  await expect(early.locator('html')).toHaveAttribute('data-colours', 'friendly');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'sand');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: 'Theme' }).click();
  await expect(page.getByRole('radio', { name: 'Sand' })).toBeChecked();
  await expect(html).toHaveAttribute('data-theme', 'sand');
  await ctx.close();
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
