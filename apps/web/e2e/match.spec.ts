import { expect, test } from '@playwright/test';
import { BOARD, buildCost, GROUPS, groupSpaces } from '@meridian/game';
import { advanced, live, menu, open, pair, playUntil, press, seatOf, start, toRoll, URL_FAST, type State } from './helpers.ts';

test('two people create, join, play and finish a match, and see the same result', async ({ context }) => {
  const { host, guest } = await pair(context);
  // Passing GO once or twice reaches the goal, so the dice can't make this match a long one.
  await advanced(host);
  await host.getByLabel('GO salary, exact').fill('500');
  await host.getByLabel('GO salary, exact').press('Enter');
  await host.getByRole('tab', { name: 'Length and winning' }).click();
  await host.getByLabel('How to win', { exact: true }).selectOption('Reach a net worth');
  await host.getByLabel('Net worth to reach').last().fill('2000');
  await host.getByLabel('Net worth to reach').last().press('Enter');
  await expect(guest.getByRole('radio', { name: /^Fair Start/ })).toContainText('With 3 changes');
  await start(host, guest);
  await playUntil([host, guest], (s) => s.over !== null, { ms: 50_000 });
  for (const p of [host, guest]) await expect(p.getByTestId('summary')).toBeVisible();
  const names = await Promise.all([host, guest].map((p) => p.getByTestId('winner').textContent()));
  expect(names[0]!.replace(', you won!', '')).toBe(names[1]!.replace(', you won!', ''));
  expect(await live(host)).toEqual(await live(guest));
  // Another match in the same room.
  await host.getByRole('button', { name: 'Back to the lobby' }).click();
  await expect(guest.getByTestId('room-code')).toBeVisible();
});

test('giving up hands the match to the other player', async ({ context }) => {
  const { host, guest } = await pair(context);
  await start(host, guest);
  await playUntil([host, guest], (s) => s.round >= 2);
  await menu(guest, 'Leave the match');
  await guest.getByRole('button', { name: 'Give up and leave' }).click();
  await expect(host.getByTestId('winner')).toHaveText('Harriet, you won!', { timeout: 15_000 });
  const loser = 1 - (await seatOf(host));
  expect((await live(host)).own.filter((o) => o?.owner === loser)).toEqual([]);
});

test('purchases and rent show the same balances on both screens', async ({ context }) => {
  const { host, guest } = await pair(context);
  await start(host, guest);
  const s = await playUntil([host, guest], (s) => s.players.some((p) => p.stats.rentIn > 0));
  for (const p of s.players) expect(p.cash).toBeGreaterThanOrEqual(0);
  await expect(host.getByTestId('feed').getByText(/paid .* rent for/).first()).toBeVisible();
  for (const page of [host, guest])
    for (const p of (await live(page)).players) await expect(page.locator(`[data-testid=player][data-purse="${p.id}"]`)).toHaveAttribute('data-cash', String((await live(page)).players[p.id]!.cash));
});

test('a Rent Pardon is drawn, kept, and then used to pay no rent', async ({ context }) => {
  const { host, guest } = await pair(context);
  // Properties to begin with, and decks with nothing else in them, written the way a host would: so it happens soon.
  await host.getByRole('radio', { name: /^Short/ }).click();
  await advanced(host);
  await host.getByRole('tab', { name: 'Extras' }).click();
  await host.getByRole('button', { name: /^Chance and Community Chest cards/ }).click();
  const cards = host.getByTestId('cards');
  for (const deck of ['Chance', 'Community Chest']) {
    await cards.getByRole('tab', { name: deck }).click();
    while (await cards.getByRole('button', { name: 'Remove card 2', exact: true }).count()) await cards.getByRole('button', { name: 'Remove card 1', exact: true }).click();
    await expect(cards.getByLabel('Card 1 effect')).toHaveValue('pardon');
  }
  await cards.getByRole('button', { name: 'Play with these cards' }).click();
  await start(host, guest);
  await playUntil([host, guest], (s) => s.rent !== null);
  const { rent, players } = await live(host);
  const visitor = (await seatOf(host)) === rent!.from ? host : guest;
  const owner = visitor === host ? guest : host;
  await expect(visitor.getByTestId('stage')).toContainText(`You owe ${players[rent!.to]!.name} $${rent!.amount} rent`);
  // One player may have drawn both.
  const held = players[rent!.from]!.pardons.length;
  await expect(visitor.getByRole('list', { name: 'Cards kept' })).toHaveText(held > 1 ? /^Rent Pardon.*2$/ : 'Rent Pardon');
  await expect(owner.getByTestId('stage')).toContainText('is deciding whether to use a Rent Pardon');
  await visitor.getByRole('button', { name: 'Use pardon card' }).click();
  for (const page of [host, guest]) {
    await expect(page.getByTestId('feed').getByRole('listitem').last()).toContainText(new RegExp(`${players[rent!.from]!.name} used a Rent Pardon for .+ and saved \\$${rent!.amount}\\.`));
    expect((await live(page)).players.map((p) => p.cash)).toEqual(players.map((p) => p.cash));
  }
  await expect(visitor.getByRole('list', { name: 'Cards kept' })).toHaveCount(held - 1);
});

test('a declined property goes to auction, and the best bid wins it', async ({ context }) => {
  const { host, guest } = await pair(context);
  await start(host, guest);
  await playUntil([host, guest], (s) => s.auction !== null, { buy: false, bid: false });
  const space = (await live(host)).auction!.space;
  await host.getByLabel('Your own bid').fill('40');
  await host.getByRole('button', { name: 'Bid', exact: true }).click();
  await expect(guest.getByTestId('bid')).toHaveText('$40');
  await guest.getByRole('button', { name: 'Bid $45', exact: true }).click();
  await expect(host.getByTestId('bid')).toHaveText('$45');
  await host.getByRole('button', { name: 'Pass' }).click();
  await expect.poll(async () => (await live(host)).own[space]?.owner).toBe(await seatOf(guest));
});

test('a trade is offered, countered, confirmed and carried out', async ({ context }) => {
  const { host, guest } = await pair(context);
  await start(host, guest);
  const [h, g] = [await seatOf(host), await seatOf(guest)];
  await playUntil([host, guest], (s) => [h, g].every((p) => s.own.some((o) => o?.owner === p)) && s.auction === null && !s.debts.length);
  const before = await live(host);
  await host.getByRole('button', { name: 'Trade', exact: true }).first().click();
  const box = host.getByTestId('trade');
  await box.getByRole('region', { name: 'You give' }).getByRole('checkbox').first().check();
  await box.getByRole('region', { name: 'Gustav gives' }).getByRole('checkbox').first().check();
  await box.getByRole('button', { name: 'Review offer' }).click();
  await box.getByRole('button', { name: 'Send offer' }).click();
  await guest.getByTestId('offer-alert').getByRole('button', { name: 'Review offer' }).click();
  await guest.getByRole('button', { name: 'Counter' }).click();
  await guest.getByTestId('trade').getByRole('region', { name: 'Harriet gives' }).getByLabel('Harriet gives: exact cash').fill('25');
  await guest.getByTestId('trade').getByRole('button', { name: 'Review offer' }).click();
  await guest.getByRole('button', { name: 'Send offer' }).click();
  await host.getByTestId('offer-alert').getByRole('button', { name: 'Review offer' }).click();
  await host.getByRole('button', { name: 'Accept' }).click();
  await host.getByRole('button', { name: 'Confirm trade' }).click();
  await expect.poll(async () => (await live(guest)).players[h]!.stats.trades).toBe(1);
  const after = await live(guest);
  expect(after.players[h]!.cash).toBe(before.players[h]!.cash - 25);
  expect(after.players[g]!.cash).toBe(before.players[g]!.cash + 25);
  // One property went each way, and nothing else changed hands.
  expect(after.own.flatMap((o, i) => (o?.owner !== before.own[i]?.owner ? [`${before.own[i]?.owner}>${o?.owner}`] : [])).sort()).toEqual([`${h}>${g}`, `${g}>${h}`].sort());
});

test('whoever completes a colour gets a Build button, and builds there house by house', async ({ context }) => {
  const { host, guest } = await pair(context);
  // Cash enough, and some cities to begin with, so that a country is soon sold out.
  await advanced(host);
  for (const [rule, n] of [['Starting cash, exact', '6000'], ['Properties dealt at the start', '5']] as const) {
    await host.getByLabel(rule, { exact: true }).fill(n);
    await host.getByLabel(rule, { exact: true }).press('Enter');
  }
  await start(host, guest);
  const [h, g] = [await seatOf(host), await seatOf(guest)];
  // Every city of some country is sold, and the host buys those that Gustav has.
  const sold = (s: State) => GROUPS.map(groupSpaces).find((c) => c.every((i) => s.own[i]) && new Set(c.map((i) => s.own[i]!.owner)).size > 1);
  const s = await playUntil([host, guest], (s) => !!sold(s) && toRoll(s, h));
  const cities = sold(s)!;
  const name = (i: number) => BOARD[i]!.names.world;
  const stage = host.getByTestId('stage');
  const country = host.getByTestId('build').getByRole('region').filter({ hasText: name(cities[0]!) });
  await host.getByRole('button', { name: 'Trade', exact: true }).first().click();
  const box = host.getByTestId('trade');
  await box.getByLabel('You give: exact cash').fill('900');
  for (const i of cities.filter((i) => s.own[i]!.owner === g)) await box.getByRole('region', { name: 'Gustav gives' }).getByRole('checkbox', { name: name(i) }).check();
  await box.getByRole('button', { name: 'Review offer' }).click();
  await box.getByRole('button', { name: 'Send offer' }).click();
  await guest.getByTestId('offer-alert').getByRole('button', { name: 'Review offer' }).click();
  await guest.getByRole('button', { name: 'Accept' }).click();
  await guest.getByRole('button', { name: 'Confirm trade' }).click();
  // The panel says what it is good for, and a white house marks every place where one can go.
  await expect(stage).toContainText('complete: build houses there to raise the rent.');
  const cell = (i: number) => host.locator(`[data-space="${i}"]`);
  for (const i of cities) await expect(cell(i).locator('.plot')).toBeVisible();
  await expect(guest.locator('.plot')).toHaveCount(0);
  await stage.getByRole('button', { name: 'Build', exact: true }).click();
  const build = (i: number) => country.getByRole('button', { name: new RegExp(`^Build a house in ${name(i)} `) });
  const before = await live(host);
  for (const [n, i] of cities.entries()) {
    await build(i).click();
    await expect(cell(i)).toHaveAttribute('aria-label', /, 1 house/);
    // Evenly: the next one there has to wait for the others.
    await expect(build(i)).toBeEnabled({ enabled: n === cities.length - 1 });
  }
  await expect(cell(cities[0]!).locator('.houses svg:not(.plot)')).toHaveCount(1);
  await expect(guest.locator(`[data-space="${cities[0]!}"]`)).toHaveAttribute('aria-label', /, 1 house/);
  for (const page of [host, guest]) expect((await live(page)).players[h]!.cash).toBe(before.players[h]!.cash - cities.reduce((sum, i) => sum + buildCost(before, i), 0));
});

test('a reload in the middle of a match gets the seat back', async ({ context }) => {
  const { host, guest } = await pair(context);
  await start(host, guest);
  await playUntil([host, guest], (s) => s.round >= 3);
  const seat = await seatOf(guest);
  await guest.reload();
  await guest.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(guest.getByTestId('board')).toBeVisible();
  expect(await seatOf(guest)).toBe(seat);
  await expect.poll(async () => (await live(guest)).players[seat]!.awaySince).toBe(null);
  await playUntil([host, guest], (s) => s.round >= 5);
});

test('when the host leaves, the next player takes over and the match goes on', async ({ context }) => {
  const { host, guest, code } = await pair(context);
  const third = await open(context, URL_FAST, 'Thora');
  await third.getByLabel('Room code or link').fill(code);
  await third.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(host.getByTestId('member')).toHaveCount(3);
  await start(host, guest, third);
  await playUntil([host, guest, third], (s) => s.round >= 2);
  await host.close();
  await expect.poll(() => guest.evaluate(() => window.game.getState().role), { timeout: 20_000 }).toBe('host');
  const now = await live(guest);
  expect(now.players.map((p) => p.name)).toEqual(['Harriet', 'Gustav', 'Thora']);
  // Either plays on: if it's Harriet's turn, a bot takes it after the wait.
  await expect.poll(async () => { await press(guest); await press(third); return (await live(third)).turn.n; }, { timeout: 30_000 }).toBeGreaterThanOrEqual(now.turn.n);
  expect((await live(guest)).own.filter(Boolean).length).toBeGreaterThanOrEqual(now.own.filter(Boolean).length);
});

test('a solo match can be left and continued', async ({ context }) => {
  const page = await open(context);
  await page.getByRole('button', { name: 'Quick play' }).click();
  await playUntil([page], (s) => s.round >= 3);
  const { round } = await live(page);
  await menu(page, 'Leave the match');
  await page.getByRole('button', { name: 'Leave and keep my seat' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('board')).toBeVisible();
  expect((await live(page)).round).toBeGreaterThanOrEqual(round);
});

test('the dice on the table show the roll that was made', async ({ context }) => {
  const page = await open(context);
  await page.getByRole('button', { name: 'Quick play' }).click();
  await expect(page.getByTestId('board')).toBeVisible();
  const me = await seatOf(page);
  // At our own roll nothing moves until we press, so the last roll stays on the table.
  for (const round of [2, 3, 4]) {
    await playUntil([page], (s) => s.round >= round && toRoll(s, me));
    await expect.poll(() => page.evaluate(() => {
      const g = window.game.getState();
      const roll = g.feed.filter((f) => f.e.t === 'roll').at(-1)!.e as { dice: number[] };
      // The face towards the viewer is the one with that number of pips.
      const seen = [...document.querySelectorAll('.die')].map((d) => {
        const cube = new DOMMatrix(getComputedStyle(d.querySelector('.cube')!).transform);
        const faces = [...d.querySelectorAll<HTMLElement>('.side')].map((f) => ({ z: cube.multiply(new DOMMatrix(getComputedStyle(f).transform)).m43, pips: f.querySelectorAll('i').length }));
        return faces.reduce((a, b) => (b.z > a.z ? b : a)).pips;
      });
      return `${seen}` === `${roll.dice}`;
    }), { timeout: 5000 }).toBe(true);
    await press(page);
  }
});
