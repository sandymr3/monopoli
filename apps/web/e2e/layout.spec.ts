import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { BOARD, BOARD_IDS, BOARDS } from '@meridian/game';
import { LOOKS } from '../src/store/prefs.ts';
import { advanced, create, deal, menu, open, playUntil, seatOf, toRoll } from './helpers.ts';

/** Windows, and the least the board should measure in each: as much as there is with the decision in view. */
const SIZES = {
  desktop: [1440, 900, 770], laptop: [1280, 720, 690], window: [1366, 650, 620], landscape: [1024, 768, 690],
  tablet: [820, 1180, 790], phone: [390, 844, 370], small: [360, 640, 300], sideways: [844, 390, 365],
  // Phones with the bars of a browser around the page.
  'phone in a tab': [390, 664, 330], 'small phone in a tab': [375, 553, 215], 'sideways in a tab': [844, 340, 315],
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
    // The most that can stand on a player's card: in Jail, away, short of cash, and worth a lot.
    const wide = await page.evaluate(async (me) => {
      const s = structuredClone(window.game.getState().live!);
      s.players.forEach((p, i) => { if (i !== me) Object.assign(p, { jailed: true, awaySince: s.now, cash: 90 }); });
      for (const [k, i] of [31, 32, 34, 26, 27, 29, 21, 23, 24].entries()) s.own[i] = { owner: (me + 1 + Math.floor(k / 3)) % s.players.length, houses: 5, mortgaged: false, earned: 0 };
      window.game.setState({ live: s, shown: s, tx: {} });
      await new Promise((r) => requestAnimationFrame(r));
      return [...document.querySelectorAll('[data-testid=player]')].flatMap((card) => {
        const { left, right } = card.getBoundingClientRect();
        return [...card.querySelectorAll('.num, [title]')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < left + 1 || r.right > right - 4); }).map((el) => `${card.getAttribute('data-name')}: ${el.textContent}`);
      });
    }, me);
    expect(wide).toEqual([]);
    await ctx.close();
  });
}

test('every name on every board fits its space, whole and next to its price and its houses', async ({ browser }) => {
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
      for (const what of ['owned', 'four houses', 'a hotel', 'mortgaged'] as const) {
        const wrong = await page.evaluate(async ({ board, what }) => {
          const s = structuredClone(window.game.getState().shown!);
          s.rules.board = board;
          // The same on every space at once: the most that can stand on it.
          for (const el of document.querySelectorAll<HTMLElement>('.cell:is([data-kind=street], [data-kind=station], [data-kind=utility])')) s.own[Number(el.dataset.space)] = { owner: 0, houses: el.dataset.kind !== 'street' ? 0 : what === 'four houses' ? 4 : what === 'a hotel' ? 5 : 0, mortgaged: what === 'mortgaged', earned: 0 };
          window.game.setState({ shown: s });
          await new Promise((r) => setTimeout(r, 60));
          // Houses drop into place.
          while ([...document.querySelectorAll('.houses svg')].some((el) => el.getAnimations().some((a) => a.playState !== 'finished'))) await new Promise((r) => requestAnimationFrame(r));
          const found: string[] = [];
          const over = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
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
            for (const sel of ['.price', '.badge', '.band', '.houses svg']) for (const el of cell.querySelectorAll(sel)) parts.push([sel, el.getBoundingClientRect()]);
            for (const [what, r] of parts) if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5) found.push(`${cell.ariaLabel}: ${what} sticks out`);
            for (const [k, [a, ra]] of parts.entries()) for (const [b, rb] of parts.slice(k + 1)) if (![a, b].includes('.band') && !(a === b && a === '.houses svg') && over(ra, rb)) found.push(`${cell.ariaLabel}: ${a} over ${b}`);
            // The band is for the owner and the houses. Nothing else lies on it.
            for (const [a, ra] of parts) if (!['.band', '.badge', '.houses svg'].includes(a)) for (const [b, rb] of parts) if (b === '.band' && over(ra, rb)) found.push(`${cell.ariaLabel}: ${a} over ${b}`);
          }
          // The country or state of a colour has its line to itself.
          const middle = [...document.querySelectorAll('.deck, .sign, [data-testid=stage]')];
          for (const el of document.querySelectorAll<HTMLElement>('.region')) {
            if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) found.push(`${el.textContent}: too long for its colour`);
            for (const x of middle) if (over(el.getBoundingClientRect(), x.getBoundingClientRect())) found.push(`${el.textContent}: under the ${x.className}`);
          }
          return found;
        }, { board, what });
        expect(wrong, `${board} at ${width} x ${height}, ${what}`).toEqual([]);
      }
    }
    await ctx.close();
  }
});

test('on a phone the middle of the board names every space in full', async ({ browser }) => {
  test.setTimeout(60_000);
  const page = await open(await browser.newContext(device(...(SIZES.phone.slice(0, 2) as [number, number]))));
  await page.getByRole('button', { name: 'Quick play' }).click();
  const me = await seatOf(page);
  await playUntil([page], (s) => toRoll(s, me));
  await expect.poll(() => page.evaluate(() => window.game.getState().busy)).toBe(false);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [SIZES['phone in a tab'], SIZES.small, SIZES['small phone in a tab'], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    for (const board of BOARD_IDS) {
      const wrong = await page.evaluate(async ({ me, board, currency, places }) => {
        const found: string[] = [];
        const s = structuredClone(window.game.getState().live!);
        Object.assign(s.rules, { board, currency });
        for (const { i, name } of places) {
          s.players[me]!.pos = i;
          s.own[i] = { owner: me, houses: 0, mortgaged: false, earned: 0 };
          const now = structuredClone(s);
          window.game.setState({ live: now, shown: now });
          await new Promise((r) => requestAnimationFrame(r));
          const strip = document.querySelector<HTMLElement>('.here')!;
          const lines = [...strip.querySelectorAll<HTMLElement>('.here-name, .num')];
          if (!lines[0]!.textContent!.startsWith(name)) found.push(`${lines[0]!.textContent} instead of ${name}`);
          for (const el of lines) if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2) found.push(`${el.textContent}: cut off`);
          for (const x of document.querySelectorAll('.dice-tray, .zoom, .wordmark, .deck')) for (const el of lines) {
            const [a, b] = [el.getBoundingClientRect(), x.getBoundingClientRect()];
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) found.push(`${el.textContent}: under ${x.className}`);
          }
        }
        return found;
      }, { me, board, currency: BOARDS[board].currency, places: BOARD.filter((sp) => sp.price).map((sp) => ({ i: sp.i, name: sp.names[board] })) });
      expect(wrong, `${board} at ${width} x ${height}`).toEqual([]);
    }
  }
  await page.context().close();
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
  await page.keyboard.press('Escape');
  // All of one country, half built: a house can go on some of it, and be sold on the rest.
  await deal(page, { 11: 1, 13: 2, 14: 2 });
  await axe(page, 'a complete colour');
  await page.getByRole('button', { name: 'Build', exact: true }).click();
  await axe(page, 'build');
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
  await deal(page, { 11: 1, 13: 2, 14: 2 });
  await check('a complete colour');
  await page.getByRole('button', { name: 'Build', exact: true }).click();
  await check('Build');
  await ctx.close();
});

test('on a phone every decision is in view with all its buttons', async ({ browser }) => {
  for (const [width, height] of [SIZES.phone, SIZES['phone in a tab'], SIZES['small phone in a tab'], SIZES['sideways in a tab']]) {
    const ctx = await browser.newContext({ ...device(width, height), reducedMotion: 'reduce' });
    const page = await open(ctx);
    await page.getByRole('button', { name: 'Quick play' }).click();
    const me = await seatOf(page);
    await playUntil([page], (s) => toRoll(s, me));
    await expect.poll(() => page.evaluate(() => window.game.getState().busy)).toBe(false);
    const hidden = await page.evaluate(async (me) => {
      const kept = structuredClone(window.game.getState().live!);
      const other = (me + 1) % kept.players.length;
      // The longest name a host can give, and something to sell.
      kept.rules.names[39] = 'Northumberland Boulevard';
      kept.own[39] = null;
      for (const i of [31, 32, 34]) kept.own[i] = { owner: me, houses: 0, mortgaged: false, earned: 0 };
      type S = typeof kept;
      const spend = (cash: number, more: (s: S) => void) => (s: S) => { s.players[me]!.cash = cash; s.turn.canRoll = false; more(s); };
      const decisions: Record<string, (s: S) => void> = {
        roll: () => {},
        jail: (s) => { Object.assign(s.players[me]!, { pos: 10, jailed: true, tries: 0, freeCards: ['chance'] }); },
        buy: spend(1240, (s) => { s.buy = 39; }),
        'too dear': spend(157, (s) => { s.buy = 39; }),
        auction: spend(1240, (s) => { s.auction = { space: 39, bid: 1000, bidder: other, passed: [], deadline: 0 }; }),
        rent: spend(157, (s) => { s.players[me]!.pardons = ['chance']; s.rent = { from: me, to: other, amount: 1100, space: 39 }; }),
        debt: spend(157, (s) => { s.debts = [{ from: me, to: other, amount: 600, why: 'rent', space: 39 }]; }),
        lost: spend(157, (s) => { s.debts = [{ from: me, to: other, amount: 2600, why: 'rent', space: 39 }]; }),
        end: spend(1240, () => {}),
      };
      const found: string[] = [];
      for (const [name, change] of Object.entries(decisions)) {
        const s = structuredClone(kept);
        change(s);
        window.game.setState({ live: s, shown: s });
        await new Promise((r) => setTimeout(r, 120));
        const parts = [...document.querySelectorAll<HTMLElement>('[data-testid=stage] :is(button, input, [role=timer]):not(:disabled)')];
        if (parts.length < 2) found.push(`${name}: not shown`);
        for (const el of parts) {
          const r = el.getBoundingClientRect();
          if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) found.push(`${name}: ${el.ariaLabel ?? el.textContent}`);
        }
      }
      return found;
    }, me);
    expect(hidden, `${width} x ${height}`).toEqual([]);
    await ctx.close();
  }
});

test('eight players, a trade offer, the turn order and the longest card all fit, and cover nothing they shouldn\u2019t', async ({ browser }) => {
  test.setTimeout(90_000);
  for (const [width, height] of [SIZES.window, SIZES.phone, SIZES.small, SIZES.sideways]) {
    const ctx = await browser.newContext({ ...device(width, height), reducedMotion: 'reduce' });
    const page = await open(ctx);
    await create(page);
    for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Add bot' }).click();
    await page.getByRole('button', { name: 'Start match' }).click();
    const me = await seatOf(page);
    await playUntil([page], (s) => toRoll(s, me));
    await expect.poll(() => page.evaluate(() => window.game.getState().busy)).toBe(false);
    const wrong = await page.evaluate(async (me) => {
      const found: string[] = [];
      const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      const inside = (what: string, a: DOMRect, b: DOMRect) => {
        if (a.left < b.left - 0.5 || a.right > b.right + 0.5 || a.top < b.top - 0.5 || a.bottom > b.bottom + 0.5) found.push(`${what} sticks out`);
      };
      const wait = () => new Promise((r) => setTimeout(r, 600));
      const s = structuredClone(window.game.getState().live!);
      for (const p of s.players) p.name = 'Maximiliane Rosa';
      const nothing = { cash: 0, spaces: [], cards: 0, pardons: 0 };
      s.own[11] = { owner: me, houses: 0, mortgaged: false, earned: 0 };
      s.trades = [{ id: 900, from: (me + 1) % 8, to: me, give: { ...nothing, cash: 270 }, want: { ...nothing, spaces: [11] }, at: s.now }];
      window.game.setState({ live: s, shown: s, banner: { key: 1, k: 'order', order: s.order } });
      await wait();
      inside('the turn order', box('.centre [role=status] > div'), box('.centre'));
      const offer = box('[data-testid=offer-alert]');
      inside('the offer', offer, new DOMRect(0, 0, innerWidth, innerHeight));
      for (const el of document.querySelectorAll('[data-testid=board], [data-testid=stage], [data-testid=player], nav button, header button:not([data-offer])')) {
        const r = el.getBoundingClientRect();
        if (Math.min(r.right, offer.right) > Math.max(r.left, offer.left) && Math.min(r.bottom, offer.bottom) > Math.max(r.top, offer.top)) found.push(`the offer covers ${el.getAttribute('data-testid') ?? el.textContent}`);
      }
      inside('the button to play', box('[data-testid=roll]'), new DOMRect(0, 0, innerWidth, document.querySelector('nav')?.getBoundingClientRect().top ?? innerHeight));
      // Beside the board there is room for all of them. A strip above it moves along with the turn.
      if (document.querySelector('[data-layout=three]')) {
        const room = new DOMRect(0, 0, innerWidth, box('[data-testid=chat-toggle]').top);
        for (const el of document.querySelectorAll('[data-testid=player]')) inside('a player', el.getBoundingClientRect(), room);
      }
      // The host may write cards of up to 120 characters.
      window.game.setState({ banner: null, card: { key: 2, p: me, deck: 'fund', kept: true, text: 'Everyone at the table remembers your wonderful birthday party last weekend. Collect fifty from every player who came to it.'.slice(0, 120) } });
      await wait();
      inside('the card', box('.card-veil > span'), box('.centre'));
      return found;
    }, me);
    expect(wrong, `${width} x ${height}`).toEqual([]);
    await ctx.close();
  }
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
