/** Draws the PNG app icons from public/icons/icon.svg: `node apps/web/scripts/icons.mjs`. */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const dir = new URL('../public/icons/', import.meta.url).pathname;
const svg = readFileSync(`${dir}icon.svg`, 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
/** Rounded for the plain icons; square for maskable and Apple, which crop it themselves. */
for (const [name, size, radius] of [['icon-192', 192, 0.2], ['icon-512', 512, 0.2], ['maskable-512', 512, 0], ['apple-touch-icon', 180, 0]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px;border-radius:${size * radius}px}</style>${svg}`);
  await page.screenshot({ path: `${dir}${name}.png`, omitBackground: true });
}
await browser.close();
