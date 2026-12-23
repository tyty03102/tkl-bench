/** Measures PBT minus ABS keycaps from the switches recorded with both, and how far apart the raw recordings are. */
import { loadBank, dB, mean } from './lib.ts';
import { split, SR } from '../src/audio/render.ts';
import { NB, CENTERS } from '../src/audio/model.ts';
const bank = await loadBank();
const keys = 'QWERTYUIOPASDFGHJKLZXCVBNM'.split('').map(c => 'Key' + c);
export function levels(set: string, o: 0 | 3) {
  const s = bank.get(set)!, ks = s.keys.v0 ? Object.keys(s.keys) : keys;
  return Array.from({ length: NB }, (_, b) => b).map(b => dB(mean(ks.filter(k => s.keys[k]).map(k => { const c = s.keys[k], x = s.pcm.subarray(c[o], c[o] + c[o + 1]); const y = split(Float32Array.from(x))[b]; let e = 0; for (let i = Math.max(0, c[o + 2] - 60); i < Math.min(y.length, c[o + 2] + SR * .04); i++) e += y[i] ** 2; return e; }))));
}
const row = (n: string, v: number[]) => console.log(n.padEnd(22), v.map(x => x.toFixed(1).padStart(6)).join(''));
row('band Hz', CENTERS.map(Math.round));
const D: number[][] = [];
for (const s of ['mx-black', 'mx-brown', 'mx-blue']) for (const o of [0, 3] as const) { const a = levels(s + '-abs', o), p = levels(s + '-pbt', o), d = p.map((x, i) => x - a[i]), mid = mean(d.slice(4, 9)); const n = d.map(x => x - mid); D.push(n); row(`${s} ${o ? 'return' : 'press'} P-A`, n); }
row('mean', CENTERS.map((_, i) => mean(D.map(d => d[i]))));
for (const o of [0, 3] as const) for (const s of bank.keys()) { const l = levels(s, o), m = Math.max(...l); row(`${s} ${o ? 'r' : 'p'}`, l.map(x => x - m)); }
