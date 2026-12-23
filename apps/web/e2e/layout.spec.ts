import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { BOARD_IDS } from '@meridian/game';
import { LOOKS } from '../src/store/prefs.ts';
import { advanced, create, menu, open, playUntil, seatOf, toRoll } from './helpers.ts';

/** Windows, and the least the board should measure in each: as much as there is with the decision in view. */
const SIZES = {
  desktop: [1440, 900, 770], laptop: [1280, 720, 690], window: [1366, 650, 620], landscape: [1024, 768, 690],
  tablet: [820, 1180, 790], phone: [390, 844, 370], small: [360, 640, 300], sideways: [844, 390, 365],
} as const;
/** The settings of a browser with a window of this size: the small ones are phones, with fingers for a mouse. */
const device = (width: number, height: number) => ({ viewport: { width, height }, serviceWorkers: 'block' as const, ...(Math.min(width, height) < 600 && { hasTouch: true, isMobile: true }) });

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

for (const [name, [width, height, least]] of Object.entries(SIZES)) {
  test(`everything fits on ${name}`, async ({ browser }) => {
    const ctx = await browser.newContext(device(width, height));
    const page = await open(ctx);
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await fits();
    await create(page);
    await fits();
    if (width < 640) await menu(page, 'Leave the room');
    else await page.getByRole('button', { name: 'Leave' }).click();
    await page.getByTestId('leave').getByRole('button', { name: 'Leave' }).click();
    await page.getByRole('button', { name: 'Quick play' }).click();
    await expect(page.getByTestId('board')).toBeVisible();
    const me = await seatOf(page);
    await playUntil([page], (s) => s.round >= 2 && toRoll(s, me));
    await fits();
    // The board is as big as it can be, and the button to play is on screen without scrolling. So is everyone's cash.
    const board = (await page.getByTestId('board').boundingBox())!;
    expect(board.width).toBeGreaterThan(least);
    expect(Math.abs(board.width - board.height)).toBeLessThan(2);
    for (const x of [page.getByRole('button', { name: /^Roll/ }), page.getByRole('button', { name: 'Menu', exact: true }), ...(await page.getByTestId('player').all())]) await expect(x).toBeInViewport({ ratio: 0.99 });
    await ctx.close();
  });
}

test('every name on every board fits its space, whole and next to its price', async ({ browser }) => {
  test.setTimeout(120_000);
  // The last two hold the narrowest boards with names on them: a phone's board has none until it is zoomed.
  for (const [width, height] of [SIZES.desktop, SIZES.landscape, SIZES.window, [1280, 593], [595, 900]] as const) {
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
  await advanced(page);
  await axe(page, 'lobby');
  await page.getByRole('button', { name: 'Add bot' }).click();
  await page.getByRole('button', { name: 'Start match' }).click();
  await playUntil([page], (s) => s.round >= 6 && toRoll(s, s.players.findIndex((p) => !p.bot)));
  await axe(page, 'match');
  for (const [open, id] of [['My properties', 'portfolio'], ['Trade', 'trade'], ['Menu', 'menu']] as const) {
    await page.getByRole('button', { name: open, exact: true }).click();
    await axe(page, id);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  for (const [item, id] of [['Check the dice', 'proofs'], ['Rules of this match', 'rules'], ['How to play', 'help']] as const) {
    await menu(page, item);
    if (id === 'help') await page.getByRole('tab', { name: 'What is on the board' }).click();
    await axe(page, id);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await page.locator('[data-space="1"]').click();
  await axe(page, 'space');
});

test('a phone has no accessibility problems either, and everything on it can be hit with a finger', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ ...device(390, 844), reducedMotion: 'reduce' });
  const page = await open(ctx);
  /** Every button and field answers 21px from its middle, each way. Spaces on the board don't: it can be zoomed. */
  const check = async (where: string) => {
    await axe(page, where);
    const missed = await page.evaluate(() => {
      const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document;
      return [...top.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea')].flatMap((el) => {
        if (el.matches(':disabled, .cell, p a') || !el.checkVisibility()) return [];
        el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        // A box to tick answers on the whole of its label.
        const label = (el as HTMLInputElement).type === 'checkbox' ? el.closest('label') : null;
        const r = (label ?? el).getBoundingClientRect();
        const hit = ([dx, dy]: number[]) => {
          const at = document.elementFromPoint(r.x + r.width / 2 + dx!, r.y + r.height / 2 + dy!);
          return (label ?? el).contains(at);
        };
        return [[-21, 0], [21, 0], [0, -21], [0, 21]].every(hit) ? [] : [`${el.ariaLabel || (label ?? el).textContent || el.id} (${Math.round(r.width)} x ${Math.round(r.height)})`];
      });
    });
    expect(missed, where).toEqual([]);
  };
  await check('home');
  await page.getByRole('button', { name: 'Theme' }).click();
  await check('theme');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Options' }).click();
  await check('options');
  await page.keyboard.press('Escape');
  await create(page);
  await check('players');
  await page.getByRole('button', { name: 'Edit' }).click();
  await check('seat');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add bot' }).click();
  await page.getByRole('tab', { name: 'Board and rules' }).click();
  await advanced(page);
  for (const tab of ['Economy', 'Turns', 'Extras']) {
    await page.getByRole('tab', { name: tab }).click();
    await check(`rules, ${tab}`);
  }
  await page.getByRole('button', { name: 'Start match' }).click();
  await playUntil([page], (s) => s.round >= 6 && toRoll(s, s.players.findIndex((p) => !p.bot)));
  await expect.poll(() => page.evaluate(() => window.game.getState().busy)).toBe(false);
  await check('match');
  for (const button of ['Menu', 'Players', 'My properties', 'Trade', 'Activity', 'Chat']) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await check(button);
    if (button === 'Trade') {
      await page.getByRole('button', { name: 'New trade' }).click();
      await check('New trade');
      await page.keyboard.press('Escape');
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  }
  await ctx.close();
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
  // Also from a dialog that was opened from the menu, which itself is gone by then.
  await page.getByRole('button', { name: 'Quick play' }).click();
  await menu(page, 'Options');
  await expect(page.getByTestId('menu')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeFocused();
});
