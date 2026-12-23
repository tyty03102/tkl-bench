import type { Bank, ClipSet } from './render.ts';

type Index = Record<string, { scale: number; keys: ClipSet['keys'] }>;
/** Loads recordings on demand. `decode` differs between the browser and the tests; everything else is shared. */
export class BankLoader {
  bank: Bank = new Map(); private index: Promise<Index> | null = null; private pending = new Map<string, Promise<void>>();
  private read: (name: string) => Promise<ArrayBuffer>; private decode: (b: ArrayBuffer) => Promise<Float32Array>;
  constructor(read: (name: string) => Promise<ArrayBuffer>, decode: (b: ArrayBuffer) => Promise<Float32Array>) { this.read = read; this.decode = decode; }
  async load(sets: string[]): Promise<void> {
    this.index ??= this.read('index.json').then(b => JSON.parse(new TextDecoder().decode(b)));
    const idx = await this.index.catch(e => { this.index = null; throw e; });
    await Promise.all(sets.map(s => {
      if (this.bank.has(s)) return;
      let p = this.pending.get(s);
      if (!p) {
        p = this.read(`${s}.flac`).then(this.decode).then(pcm => { const k = idx[s].scale; if (k !== 1) for (let i = 0; i < pcm.length; i++) pcm[i] *= k; this.bank.set(s, { pcm, keys: idx[s].keys }); }).finally(() => this.pending.delete(s));
        this.pending.set(s, p);
      }
      return p;
    }));
  }
}
