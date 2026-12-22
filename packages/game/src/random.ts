/** All chance in the game comes from one 32-byte seed per draw (see fair.ts), stretched here. */
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

export { bytesToHex, hexToBytes, sha256, utf8ToBytes };

/** Unbiased whole numbers from a seed: the same seed gives every browser the same numbers. */
export class Draws {
  private readonly seed: Uint8Array;
  private block = new Uint8Array(0);
  private at = 0;
  private counter = 0;
  constructor(seedHex: string) {
    this.seed = hexToBytes(seedHex);
  }
  private u32(): number {
    if (this.at + 4 > this.block.length) {
      const input = new Uint8Array(this.seed.length + 4);
      input.set(this.seed);
      new DataView(input.buffer).setUint32(this.seed.length, this.counter++);
      this.block = Uint8Array.from(sha256(input));
      this.at = 0;
    }
    const v = new DataView(this.block.buffer).getUint32(this.at);
    this.at += 4;
    return v;
  }
  /** 0..n-1, every value exactly as likely: numbers past the last whole multiple are redrawn. */
  int(n: number): number {
    const limit = Math.floor(0x1_0000_0000 / n) * n;
    for (;;) {
      const v = this.u32();
      if (v < limit) return v % n;
    }
  }
  die(): number {
    return 1 + this.int(6);
  }
  shuffle<T>(list: readonly T[]): T[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  }
}
