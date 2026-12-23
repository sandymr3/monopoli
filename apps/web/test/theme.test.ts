/** The looks, measured. theme.css is read as text, so this needs no browser. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOOKS, type Look, type Prefs } from '../src/store/prefs.ts';

const read = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = read('src/theme.css').replace(/\/\*[\s\S]*?\*\//g, '');

type Values = Record<string, string>;
/** What an element with these attributes gets: every block whose selector fits, the later one wins. */
function wear(look: Look, colours: Prefs['colours'] = 'classic'): Values {
  const out: Values = {};
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const fits = selectors!.split(',').some((s) => !s.includes('@') && [...s.matchAll(/data-(theme|colours)='(\w+)'/g)].every(([, k, v]) => v === (k === 'theme' ? look : colours)));
    if (fits) for (const [, name, value] of body!.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[name!] = value!.trim();
  }
  return out;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (c: Rgb): number => { const [r, g, b] = c.map(linear) as Rgb; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Contrast as WCAG 2 measures it. */
function contrast(a: Rgb, b: Rgb): number { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
/** `share` of one colour laid over another, as `bg-highlight/14` does. */
const over = (top: Rgb, share: number, ground: Rgb): Rgb => top.map((v, i) => v * share + ground[i]! * (1 - share)) as Rgb;

// Full red-, green- and blue-blindness, after Machado, Oliveira and Fernandes (2009), on linear light.
const SIGHT: Record<string, number[][]> = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
function lab(c: Rgb, sight: string): number[] {
  const from = c.map(linear);
  const [r, g, b] = SIGHT[sight]!.map((row) => Math.min(1, Math.max(0, row.reduce((n, k, i) => n + k * from[i]!, 0)))) as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** `color-mix(in oklab, a, b share)`. */
function mix(a: Rgb, b: Rgb, share: number): Rgb {
  const from = lab(a, 'normal');
  const [l, x, y] = lab(b, 'normal').map((v, i) => v * share + from[i]! * (1 - share)) as Rgb;
  const [r, g, s] = [l + 0.3963377774 * x + 0.2158037573 * y, l - 0.1055613458 * x - 0.0638541728 * y, l - 0.0894841775 * x - 1.291485548 * y].map((v) => v ** 3) as Rgb;
  return [4.0767416621 * r - 3.3077115913 * g + 0.2309699292 * s, -1.2684380046 * r + 2.6097574011 * g - 0.3413193965 * s, -0.0041960863 * r - 0.7034186147 * g + 1.707614701 * s]
    .map((v) => { const c = Math.min(1, Math.max(0, v)); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; }) as Rgb;
}
const apart = (a: Rgb, b: Rgb, sight: string): number => { const [x, y] = [lab(a, sight), lab(b, sight)]; return Math.hypot(...x.map((v, i) => v - y[i]!)); };

const TEXT = ['ink', 'soft', 'faint', 'good', 'bad', 'note'];
const GROUNDS = ['page', 'surface', 'raised', 'field', 'board', 'centre'];
const STREETS = ['g-brown', 'g-sky', 'g-pink', 'g-orange', 'g-red', 'g-yellow', 'g-green', 'g-navy'];
const PLAYERS = Array.from({ length: 8 }, (_, i) => `p-${i}`);

describe.each(LOOKS)('the look %s', (look) => {
  const v = wear(look);
  const c = (name: string): Rgb => rgb(v[name]!);
  /** The pairs that miss the mark, so a failure says which. */
  const short = (texts: string[], grounds: [string, Rgb][], least: number): string[] =>
    texts.flatMap((t) => grounds.filter(([, g]) => contrast(c(t), g) < least).map(([name, g]) => `${t} on ${name}: ${contrast(c(t), g).toFixed(2)}`));
  const on = (...names: string[]): [string, Rgb][] => names.map((n) => [n, c(n)]);

  it('has text that can be read on everything it lies on', () => {
    expect(short(TEXT, on(...GROUNDS), 4.5)).toEqual([]);
    expect(short(['ink', 'soft'], on('lift'), 4.5)).toEqual([]);
    expect(short(TEXT, [['whose turn it is', over(c('highlight'), 0.14, c('surface'))]], 4.5)).toEqual([]);
    expect(short(['ink', 'note'], [['a chip', over(c('highlight'), 0.18, c('page'))]], 4.5)).toEqual([]);
    expect(short(['ink', 'bad'], [['the space in play', over(c('highlight'), 0.08, c('board'))]], 4.5)).toEqual([]);
    expect(short(['board'], on('soft'), 4.5)).toEqual([]);
    expect(short(['on-accent'], on('accent'), 4.5)).toEqual([]);
    expect(short(['on-deck'], on('chance', 'chest'), 4.5)).toEqual([]);
    expect(short(['bill-ink'], on('bill'), 4.5)).toEqual([]);
    expect(short(['pip'], on('die'), 4.5)).toEqual([]);
  });
  it('has names that can be read on the sky of every colour', () => {
    for (const colours of ['classic', 'friendly'] as const) {
      const worn = wear(look, colours);
      const skies = STREETS.map((g): [string, Rgb] => [`the sky of ${g}, ${colours}`, mix(rgb(worn.board!), rgb(worn[g]!), parseInt(worn['sky-share']!) / 100)]);
      expect(short(['ink'], skies, 4.5)).toEqual([]);
    }
  });
  it('has outlines and signs that can be seen', () => {
    expect(short(['edge'], on('surface', 'raised', 'field'), 3)).toEqual([]);
    expect(short(['highlight', 'focus', 'accent'], on('page', 'surface', 'raised'), 3)).toEqual([]);
    expect(short(['keyline'], on('board', 'centre'), 3)).toEqual([]);
    expect(short(PLAYERS, on('surface', 'board'), 3)).toEqual([]);
    expect(short(['on-token'], on(...PLAYERS), 3)).toEqual([]);
  });
  // The first board was near-white on a near-black page, 17.5 to 1, and hurt the eyes.
  if (look !== 'contrast') it('does not glare', () => {
    const strongest = Math.max(...TEXT.flatMap((t) => [...GROUNDS, 'lift'].map((g) => contrast(c(t), c(g)))));
    expect(strongest).toBeLessThan(13);
    for (const g of GROUNDS) expect(contrast(c('page'), c(g))).toBeLessThan(1.6);
  });
});

describe('street colours', () => {
  const nearest = (look: Look, colours: Prefs['colours'], sight: string): number => {
    const v = wear(look, colours);
    return Math.min(...STREETS.flatMap((a, i) => STREETS.slice(i + 1).map((b) => apart(rgb(v[a]!), rgb(v[b]!), sight))));
  };
  it('differ in every look, also for people who are colour-blind', () => {
    for (const look of LOOKS) {
      expect(nearest(look, 'classic', 'normal')).toBeGreaterThan(0.12);
      expect(nearest(look, 'friendly', 'normal')).toBeGreaterThan(0.12);
      for (const sight of ['protan', 'deutan', 'tritan']) {
        expect(nearest(look, 'classic', sight)).toBeGreaterThan(0.07);
        expect(nearest(look, 'friendly', sight)).toBeGreaterThan(0.085);
      }
    }
  });
});

describe('the source', () => {
  const files = readdirSync(new URL('../src', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|css)$/.test(f));
  it('writes colours only in theme.css, apart from the portraits and the QR code', () => {
    const own = /theme\.css$|Avatar\.tsx$|QrCode\.tsx$/;
    const found = files.filter((f) => !own.test(f)).flatMap((f) => [...read(`src/${f}`).matchAll(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/gi)].map((m) => `${f}: ${m[0]}`));
    expect(found).toEqual([]);
  });
  it('uses only names of colours that exist', () => {
    const known = new Set([...css.matchAll(/--([\w-]+):/g)].map((m) => m[1]!));
    // Set by the elements themselves.
    const local = /^(tone|w|s|at|hop|turn|dx|dy|spin|x|y|k|small-|rule|band|badge|gap|box|face|sky$|photo|paper$|font-|radius-|shadow-)/;
    const found = files.flatMap((f) => [...read(`src/${f}`).matchAll(/var\(--([a-z][\w-]*\w)\b(?!-?\$)/g)].filter((m) => !known.has(m[1]!) && !local.test(m[1]!)).map((m) => `${f}: ${m[1]}`));
    expect(found).toEqual([]);
  });
  it('has no text smaller than 13px, except on the board, which is measured in the browser', () => {
    const size = /\btext-(xs)\b|\btext-\[([\d.]+)(px|r?em)\]|\bfont-?[Ss]ize(?::\s*|=)['"{]*([\d.]+)(px|r?em)?/g;
    const found = files.filter((f) => f !== 'board.css').flatMap((f) => [...read(`src/${f}`).matchAll(size)].filter((m) => {
      const [n, unit] = m[1] ? [12, 'px'] : [Number(m[2] ?? m[4]), m[3] ?? m[5]];
      return n * (unit?.endsWith('em') ? 16 : 1) < 13;
    }).map((m) => `${f}: ${m[0]}`));
    expect(found).toEqual([]);
  });
  it('starts in the colours of the table', () => {
    const html = read('index.html');
    const bar = (scheme: string): string | undefined => new RegExp(`content="(#\\w+)" media="\\(prefers-color-scheme: ${scheme}\\)"`).exec(html)?.[1];
    expect([bar('light'), bar('dark')]).toEqual([wear('daylight').page, wear('dusk').page]);
    expect([...read('vite.config.ts').matchAll(/(?:theme|background)_color: '(#\w+)'/g)].map((m) => m[1])).toEqual([wear('daylight').page, wear('daylight').page]);
    for (const look of LOOKS) expect(html).toContain(look);
  });
});
