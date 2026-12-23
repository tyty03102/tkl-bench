/** First step: one switch on one board. Prints its spectrum next to real boards measured the same way. */
import { loadBank, spectrum, band, dB, decayMs, mean, median } from './lib.ts';
import { Renderer } from '../src/audio/render.ts';
import { PRESETS } from '../src/build.ts';
const F = Array.from({ length: 25 }, (_, i) => 63 * 2 ** (i / 3));
const bank = await loadBank();
const row = (n: string, v: number[]) => console.log(n.padEnd(10), v.map(x => x.toFixed(0).padStart(4)).join(''));
row('Hz', F);
row('Rainy75', [-17,-15,-9,-5,-7,-8,-18,-18,-13,-19,-15,-18,-16,-12,-9,-3,0,-3,-9,-10,-19,-23,-20,-26,-35]);
row('creamyCC0', [-2,-2,-2,-3,-5,-1,-3,-8,-11,-11,-11,-5,-2,-3,0,-2,-2,-8,-15,-11,-20,-28,-29,-39,-39]);
row('K95 red', [-23,-16,-15,-14,-18,-27,-25,-24,-23,-17,-13,-9,-4,-5,-5,-8,-4,0,-7,-8,-11,-12,-18,-29,-40]);
for (const p of PRESETS) {
  const t = performance.now(), r = new Renderer(p.build, bank), S: number[][] = [], D: number[][] = [];
  let pk = 0;
  for (const c of 'ASDFGHJKLQWERTYUIOP') { const y = r.render('Key' + c, 'press', 0); pk = Math.max(pk, ...y.map(Math.abs)); const s = spectrum(y, 0, 2900), tot = s.reduce((a, b) => a + b, 0); S.push(F.map(f => band(s, f * 2 ** (-1 / 6), f * 2 ** (1 / 6)) / tot)); D.push([[80, 250], [250, 700], [700, 1800], [1800, 4000], [4000, 9000]].map(([a, b]) => decayMs(y, a, b))); }
  const m = F.map((_, i) => dB(mean(S.map(s => s[i])))), mx = Math.max(...m);
  row(p.id, m.map(x => x - mx)); console.log('           base', r.v.set, '| ms to -20 dB by band', D[0].map((_, i) => median(D.map(d => d[i])).toFixed(0)).join(' '), '| peak', pk.toFixed(2), '|', ((performance.now() - t) / 25).toFixed(1), 'ms each');
}
