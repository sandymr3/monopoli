import { expect, test } from '@playwright/test';
import { advanced, create, join, live, open, pair, playUntil, press, start } from './helpers.ts';

test('only the host can change the rules, and everyone sees them', async ({ context }) => {
  const { host, guest } = await pair(context);
  await host.getByRole('radio', { name: /^Short/ }).click();
  const short = guest.getByRole('radio', { name: /^Short/ });
  await expect(short).toHaveAttribute('aria-checked', 'true');
  for (const p of [host, guest]) {
    await advanced(p);
    await p.getByRole('tab', { name: 'Turns' }).click();
  }
  await expect(guest.getByRole('switch')).toHaveCount(0);
  await host.getByLabel('Time per decision', { exact: true }).selectOption('Unlimited');
  await expect(guest.locator('[data-rule=turnSeconds]')).toContainText('Unlimited');
  // What differs from the preset is said on it, and listed even while the rules are folded away.
  await advanced(guest);
  await expect(guest.locator('[data-rule]')).toHaveCount(0);
  await expect(short).toContainText('With 1 change');
  await expect(guest.getByRole('list', { name: 'Changed rules' })).toHaveText('Time per decision: Unlimited');
  await host.getByRole('button', { name: 'Undo the change' }).click();
  await expect(guest.getByRole('list', { name: 'Changed rules' })).toHaveCount(0);
  await expect(short).toHaveAttribute('aria-checked', 'true');
});

test('the board the host picks is the board everyone plays on', async ({ context }) => {
  const { host, guest } = await pair(context);
  await host.getByRole('radio', { name: /^London streets/ }).click();
  await expect(guest.getByRole('radio', { name: /^London streets/ })).toHaveAttribute('aria-checked', 'true');
  // Only the names and the money sign change: the rules are still the recommended ones.
  await expect(guest.getByRole('radio', { name: /^Fair Start/ })).toHaveAttribute('aria-checked', 'true');
  await start(host, guest);
  for (const p of [host, guest]) {
    await expect(p.getByRole('button', { name: /^Mayfair, Dark Blue, £400, for sale/ })).toBeVisible();
    await expect(p.getByRole('button', { name: /^New York/ })).toHaveCount(0);
  }
});

test('the rules that were set are the rules that are played', async ({ context }) => {
  const { host, guest } = await pair(context);
  await advanced(host);
  await host.getByLabel('Starting cash, exact').fill('2222');
  await host.getByLabel('Starting cash, exact').press('Enter');
  await host.getByRole('switch', { name: 'Fair Start bonus' }).click();
  await host.getByRole('tab', { name: 'Property' }).click();
  await host.getByRole('switch', { name: 'Auctions' }).click();
  await host.getByRole('switch', { name: 'Trading' }).click();
  await host.getByRole('button', { name: /^Property names/ }).click();
  await host.getByLabel('Luxor').fill('Our Street');
  await host.getByRole('button', { name: 'Save names' }).click();
  await start(host, guest);
  expect((await live(guest)).players.map((p) => p.cash)).toEqual([2222, 2222]);
  await expect(guest.getByRole('button', { name: /^Our Street, Egypt, \$60, for sale/ })).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Trade', exact: true })).toHaveCount(0);
  await expect.poll(async () => { for (const p of [host, guest]) if ((await live(p)).buy === null) await press(p); return (await live(host)).buy; }, { intervals: [50] }).not.toBeNull();
  await expect.poll(async () => (await host.getByRole('button', { name: 'Don’t buy' }).count()) + (await guest.getByRole('button', { name: 'Don’t buy' }).count())).toBe(1);
});

test('the host can lock, remove, assign tokens and hand over', async ({ context }) => {
  const { host, guest, code } = await pair(context);
  await host.getByRole('button', { name: 'Lock room' }).click();
  const late = await open(context, undefined, 'Late');
  await late.getByLabel('Room code or link').fill(code);
  await late.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(late.getByRole('alert')).toContainText('locked');
  await host.getByRole('button', { name: 'Unlock room' }).click();
  await join(late, code);
  await host.getByRole('button', { name: 'Manage Late' }).click();
  await host.getByTestId('seat').getByRole('radio', { name: 'Umbrella' }).click();
  await host.keyboard.press('Escape');
  await expect(guest.getByTestId('member').filter({ hasText: 'Late' })).toContainText('Umbrella');
  await host.getByRole('button', { name: 'Manage Late' }).click();
  await host.getByRole('button', { name: 'Remove' }).click();
  await expect(late.getByRole('alert')).toContainText('removed');
  await host.getByRole('button', { name: 'Manage Gustav' }).click();
  await host.getByRole('button', { name: 'Make host' }).click();
  await expect(guest.getByRole('button', { name: 'Start match' })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Start match' })).toHaveCount(0);
});

test('chat, typing, unread counts and reactions reach the other player', async ({ context }) => {
  const { host, guest } = await pair(context);
  await start(host, guest);
  await host.getByTestId('chat-toggle').click();
  await host.getByRole('textbox', { name: 'Message' }).pressSequentially('Hello <b>there</b>');
  await guest.getByTestId('chat-toggle').click();
  await expect(guest.getByText('Harriet is typing')).toBeVisible();
  await guest.getByTestId('chat-toggle').click();
  await host.getByRole('textbox', { name: 'Message' }).press('Enter');
  await expect(guest.getByTestId('chat-toggle')).toContainText('1');
  await expect(guest.getByTestId('chat-toggle')).toContainText('Hello <b>there</b>');
  await guest.getByRole('button', { name: 'Fire' }).click();
  await expect(host.getByRole('img', { name: 'Gustav reacts' })).toBeVisible();
});

test('someone who arrives during a match watches it', async ({ context }) => {
  const { host, guest, code } = await pair(context);
  await start(host, guest);
  await playUntil([host, guest], (s) => s.round >= 2);
  const late = await open(context, undefined, 'Wanda');
  await late.getByLabel('Room code or link').fill(code);
  await late.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(late.getByText('You are watching this match.')).toBeVisible();
  await expect(late.getByTestId('board')).toBeVisible();
  await expect(late.getByRole('button', { name: 'Roll dice' })).toHaveCount(0);
});

test('a link opens the start screen with the code filled in', async ({ context }) => {
  const host = await open(context);
  const code = await create(host);
  const friend = await open(context, `/?net=local&fast&room=${code.replace('-', '')}`);
  await expect(friend.getByLabel('Room code or link')).toHaveValue(code);
  await friend.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(host.getByTestId('member')).toHaveCount(2);
  // The host reloads the lobby: the room is made again under the same code.
  await friend.close();
  await host.reload();
  await host.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(host.getByTestId('room-code')).toHaveText(code);
  await expect(host.getByRole('button', { name: 'Start match' })).toBeVisible();
});
