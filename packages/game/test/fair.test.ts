import { describe, expect, it } from 'vitest';
import { advance, combine, Draws, SecretChain, seeds } from '../src/index.ts';

const secret = (n: number) => n.toString(16).padStart(64, 'a');

describe('verified draws', () => {
  it('accepts each reveal in turn, and after missed ones', () => {
    const c = new SecretChain(secret(1), 50);
    let head = { link: c.commitment, used: 0 };
    head = advance(head, c.reveal(1)!, 1)!;
    head = advance(head, c.reveal(2)!, 2)!;
    head = advance(head, c.reveal(7)!, 7)!;
    expect(head).toEqual({ link: c.reveal(7), used: 7 });
    expect(c.reveal(51)).toBeNull();
  });
  it('refuses a changed, forged, repeated or replayed reveal', () => {
    const c = new SecretChain(secret(1), 50);
    const other = new SecretChain(secret(2), 50);
    const head = advance({ link: c.commitment, used: 0 }, c.reveal(1)!, 1)!;
    expect(advance(head, other.reveal(2)!, 2)).toBeNull();
    expect(advance(head, c.reveal(1)!, 1)).toBeNull();
    expect(advance(head, c.reveal(3)!, 2)).toBeNull();
    expect(advance(head, 'nonsense', 2)).toBeNull();
  });
  it('changes completely with any one reveal, but not with their order', () => {
    const r = (pid: string, v: number) => ({ pid, k: 1, value: secret(v) });
    expect(combine(1, [r('a', 1), r('b', 2)])).toBe(combine(1, [r('b', 2), r('a', 1)]));
    const others = [combine(1, [r('a', 1), r('b', 3)]), combine(2, [r('a', 1), r('b', 2)]), combine(1, [r('a', 1)])];
    expect(new Set([...others, combine(1, [r('a', 1), r('b', 2)])]).size).toBe(4);
  });
  it('rolls every pair equally often (chi-squared), and shuffles evenly', () => {
    const next = seeds(2024);
    const N = 36_000;
    const pairs = new Array(36).fill(0);
    const first = new Array(8).fill(0);
    for (let i = 0; i < N; i++) {
      const d = new Draws(next());
      pairs[(d.die() - 1) * 6 + d.die() - 1]++;
      first[d.shuffle([0, 1, 2, 3, 4, 5, 6, 7])[0]!]++;
    }
    const chi = (o: number[]) => o.reduce((n, x) => n + (x - N / o.length) ** 2 / (N / o.length), 0);
    expect(chi(pairs)).toBeLessThan(66.6); // 35 degrees of freedom, p = 0.001
    expect(chi(first)).toBeLessThan(24.3); // 7 degrees of freedom, p = 0.001
  });
});
