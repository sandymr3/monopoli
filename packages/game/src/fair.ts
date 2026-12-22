/**
 * Dice nobody can rig. Each player makes a secret and hashes it over and over:
 *   h0 = secret, h1 = H(h0), ... hN = H(h(N-1))
 * and publishes only hN at the start. For draw number d each player reveals h(N-1-d). Anyone can
 * check a reveal by hashing it back to the last value seen, and nobody can change theirs or
 * guess another's. The draw's seed is the hash of all the reveals, so one honest player is
 * enough to make it random. The host reveals first, before it has seen anyone else's.
 */
import { bytesToHex, hexToBytes, sha256, utf8ToBytes } from './random.ts';

export const CHAIN_LENGTH = 3000;

export const hashHex = (hex: string): string => bytesToHex(sha256(hexToBytes(hex)));

export class SecretChain {
  private readonly links: string[];
  constructor(secretHex: string, length = CHAIN_LENGTH) {
    const links = [secretHex];
    for (let i = 0; i < length; i++) links.push(hashHex(links[i]!));
    this.links = links;
  }
  get commitment(): string {
    return this.links.at(-1)!;
  }
  /** The k-th reveal, k from 1. */
  reveal(k: number): string | null {
    return this.links[this.links.length - 1 - k] ?? null;
  }
}

/** What everyone knows about one player's chain: the newest revealed link, and how many so far. */
export interface ChainHead {
  link: string;
  used: number;
}

const HEX64 = /^[0-9a-f]{64}$/;
export const isLink = (v: unknown): v is string => typeof v === 'string' && HEX64.test(v);

/** Moves a head on to reveal number `k`. Null if the value doesn't belong to the chain. */
export function advance(head: ChainHead, value: string, k: number): ChainHead | null {
  const steps = k - head.used;
  if (!isLink(value) || steps < 1 || steps > CHAIN_LENGTH) return null;
  let v = value;
  for (let i = 0; i < steps; i++) v = hashHex(v);
  return v === head.link ? { link: value, used: k } : null;
}

export interface Reveal {
  pid: string;
  k: number;
  value: string;
}

/** The seed of a draw: every reveal, in a fixed order, hashed with the draw's number. */
export function combine(draw: number, reveals: readonly Reveal[]): string {
  const parts = [...reveals].sort((a, b) => (a.pid < b.pid ? -1 : 1)).map((r) => `${r.pid}:${r.k}:${r.value}`);
  return bytesToHex(sha256(utf8ToBytes(`meridian|${draw}|${parts.join('|')}`)));
}
