/** Measures each clip set's tone and decay by band and writes src/data/profiles.json. Run after build_assets.py. */
import { writeFileSync } from 'node:fs';
import { loadBank, dB, mean, median } from '../../tests/lib.ts';
import { split, SR } from '../../src/audio/render.ts';
const bank = await loadBank(), out: Record<string, { level: number[]; late: number[] }[]> = {};
const keys = 'QWERTYUIOPASDFGHJKLZXCVBNM'.split('').map(c => 'Key' + c), r1 = (a: number[]) => a.map(x => Math.round(x * 10) / 10);
for (const [name, s] of bank) {
  const ks = s.keys.v0 ? Object.keys(s.keys) : keys.filter(k => s.keys[k]);
  out[name] = [0, 3].map(o => {
    const per = ks.map(k => { const c = s.keys[k], from = Math.max(0, c[o + 2] - 60);
      return split(Float32Array.from(s.pcm.subarray(c[o], c[o] + c[o + 1]))).map(y => { let a = 1e-12, b = 1e-12; for (let i = from; i < Math.min(y.length, from + SR * .04); i++) if (i < from + SR * .01) a += y[i] ** 2; else b += y[i] ** 2; return [dB(a + b), dB(b / a)]; }); });
    const lv = per[0].map((_, b) => median(per.map(p => p[b][0])));
    return { level: r1(lv.map(x => x - mean(lv.slice(4, 11)))), late: r1(per[0].map((_, b) => median(per.map(p => p[b][1])))) };
  });
}
writeFileSync(new URL('../../src/data/profiles.json', import.meta.url), JSON.stringify(out).replaceAll('},"', '},\n"').replaceAll('],"', '],\n "'));

// Big keys: how much each band differs from that set's letters. One take of one key carries its board's quirks, so the app compares sets.
const big: Record<string, Record<string, number[][]>> = {};
for (const [name, s] of bank) {
  if (s.keys.v0) continue;
  const lv = (code: string, o: number) => { const c = s.keys[code], from = Math.max(0, c[o + 2] - 60); return split(Float32Array.from(s.pcm.subarray(c[o], c[o] + c[o + 1]))).map(y => { let a = 1e-12; for (let i = from; i < Math.min(y.length, from + SR * .04); i++) a += y[i] ** 2; return dB(a); }); };
  const ks = keys.filter(k => s.keys[k]), rel = (l: number[]) => l.map(x => x - dB(l.slice(3, 11).reduce((a, x) => a + 10 ** (x / 10), 0)));
  const letters = [0, 3].map(o => { const all = ks.map(k => rel(lv(k, o))); return all[0].map((_, b) => median(all.map(a => a[b]))); });
  big[name] = Object.fromEntries(['Space', 'Enter', 'ShiftLeft', 'ShiftRight', 'Backspace'].filter(k => s.keys[k]).map(k => [k, [0, 3].map((o, e) => r1(rel(lv(k, o)).map((x, i) => x - letters[e][i])))]));
}
writeFileSync(new URL('../../src/data/bigkeys.json', import.meta.url), JSON.stringify(big).replaceAll(']],"', ']],\n "').replaceAll('},"', '},\n"'));
