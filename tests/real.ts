/**
 * Two checks against real boards.
 * 1. Two foam-filled aluminum gasket boards, measured from recordings of single keystrokes, against the same builds here.
 *    Only these measurements are kept: one board was recorded by its owner for this purpose and that audio is not in the project.
 * 2. No steady notes: in real recordings the sound after the hit is noise-like (strongest line 6 to 8 dB above its
 *    surroundings). A synthetic ring stands out by 12 or more and sounds like fake metal.
 */
import { loadBank, spectrum, band, dB, bandpass, median } from './lib.ts';
import { Renderer } from '../src/audio/render.ts';
import { STOCK, PRESETS, type Build } from '../src/build.ts';
import { SWITCHES } from '../src/data/switches.ts';

/** spec: third octaves from 100 Hz, dB of the total above 400 Hz. ring: 3-55 ms against the first 3 ms, in four bands. */
const TARGETS: Record<string, { pitch: number; spec: number[]; ring: number[] }> = {
  'hi75c/press': { pitch: 2342, spec: [-20.6,-21.7,-23.8,-22.9,-24.2,-22.2,-19.5,-18.3,-20.8,-17.5,-16.8,-15.8,-14,-5.8,-4.6,-12.3,-17.2,-18.9,-19.9,-22.2,-14], ring: [-6.2,-14.4,-16.9,-18.3] },
  'hi75c/release': { pitch: 1916, spec: [-12,-17.5,-21.8,-22.1,-26.5,-24.9,-23.2,-18.5,-16.2,-15.2,-14.3,-14.4,-14.2,-3.8,-5.4,-15.6,-20.3,-23.6,-24.4,-25,-22.5], ring: [-6.2,-12.2,-13,-13] },
  'rainy/press': { pitch: 2495, spec: [-13.1,-9.3,-10.4,-12.1,-21.4,-25.9,-25.4,-27.1,-24.6,-21.7,-20.6,-16.2,-12.6,-8.3,-4,-8.3,-14.7,-15.3,-23.9,-30.3,-25], ring: [-6.5,-15.8,-18.1,-16.7] },
  'rainy/release': { pitch: 1917, spec: [-11.8,-6.6,-5.1,-9.8,-17.9,-21.1,-19.5,-20.6,-17.3,-17.9,-15.9,-14.3,-11.1,-8.6,-5,-12.2,-16.8,-18.5,-25.6,-31.2,-29.6], ring: [-5,-13.4,-15.3,-15.1] },
};
const F = Array.from({ length: 21 }, (_, i) => 100 * 2 ** (i / 3)), B = [[400, 1000], [1000, 2000], [2000, 4000], [4000, 9000]];
const one = (x0: Float32Array) => { // measured around the loudest instant between 0.7 and 12 kHz
  const x = new Float32Array(x0.length + 4800); x.set(x0, 960); const h = bandpass(x, 700, 12000); let p = 0; for (let i = 0; i < h.length; i++) if (Math.abs(h[i]) > Math.abs(h[p])) p = i;
  const s = x.slice(Math.max(0, p - 72), p + 1200); for (let i = 0; i < 96; i++) s[s.length - 1 - i] *= i / 96;
  const q = spectrum(s), t = F.map(f => band(q, f * 2 ** (-1 / 6), f * 2 ** (1 / 6))), tot = t.slice(6).reduce((a, b) => a + b, 0);
  const ring = B.map(([lo, hi]) => { const y = bandpass(x, lo, hi); let a = 1e-15, b = 1e-15; for (let i = p - 72; i < p + 2640 && i < y.length; i++) if (i < p + 144) a += y[i] ** 2; else b += y[i] ** 2; return dB(b / a); });
  let c = 0; t.forEach((e, i) => { if (i >= 6) c += e * Math.log(F[i]); });
  return { spec: t.map(e => dB(e / tot)), ring, pitch: Math.exp(c / tot) };
};
const measure = (xs: Float32Array[]) => { const a = xs.map(one); return { pitch: median(a.map(m => m.pitch)), spec: F.map((_, i) => median(a.map(m => m.spec[i]))), ring: B.map((_, i) => median(a.map(m => m.ring[i]))) }; };

/** How far the strongest line stands above its surroundings, 1.5-10 kHz, 12-60 ms after the hit. */
const line = (x0: Float32Array) => {
  const x = new Float32Array(x0.length + 7000); x.set(x0, 480); const h = bandpass(x, 1500, 10000); let p = 0; for (let i = 0; i < h.length; i++) if (Math.abs(h[i]) > Math.abs(h[p])) p = i;
  const w = h.slice(p + 576, p + 2880); for (let i = 0; i < w.length; i++) w[i] *= .5 - .5 * Math.cos(2 * Math.PI * i / w.length);
  const s = spectrum(w), a = 316, b = 1646; let at = a; for (let i = a; i < b; i++) if (s[i] > s[at]) at = i;
  let m = 0; for (let j = at - 60; j <= at + 60; j += 3) m += s[j]; return dB(s[at] / (m / 41));
};
const bank = await loadBank(), K = 'ASDFGHJKLQWERTYUIOP'.split('').map(c => 'Key' + c); let bad = 0;
const say = (ok: boolean, t: string) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${t}`); };
const hi: Build = { ...STOCK, case: 'alu', mount: 'gasket', plate: 'pc', switch: 'gatyellow', capMat: 'pbt', profile: 'cherry', thick: 'thick', caseFoam: 'poron', plateFoam: 'poron', peFoam: 'pe', pads: 'pe', stabs: 'tuned' };
for (const [id, name, b] of [['hi75c', 'Leobog Hi75C, Gateron Milky Yellow, PBT', hi], ['rainy', 'Rainy 75, linear, PBT', { ...hi, switch: 'macchiato', desk: 'mat', weight: 'steel' }]] as [string, string, Build][]) for (const ev of ['press', 'release'] as const) {
  const r = new Renderer(b, bank), m = measure(K.map((k, i) => r.render(k, ev, i % 3))), t = TARGETS[id + '/' + ev];
  const tone = Math.sqrt(m.spec.slice(6).reduce((s, x, i) => s + (x - t.spec[i + 6]) ** 2, 0) / 15), st = 12 * Math.log2(m.pitch / t.pitch), ring = m.ring.reduce((s, x, i) => s + Math.abs(x - t.ring[i]), 0) / 4;
  say(tone < 5.8 && Math.abs(st) < 2.5 && ring < 4, `${name}, ${ev.padEnd(7)} tone ${tone.toFixed(1)} dB off, pitch ${t.pitch} Hz real, ${m.pitch.toFixed(0)} here (${st.toFixed(1)} st), ring ${ring.toFixed(1)} dB off`);
}
const boards: [string, Partial<Build>][] = [['plastic tray, steel plate', {}], ['aluminum top mount, no foam', { case: 'alu', mount: 'top', plate: 'alu', weight: 'steel' }], ['aluminum gasket, foam', hi], ['acrylic O-ring, brass', { case: 'acrylic', mount: 'oring', plate: 'brass' }]];
for (const [n, c] of boards) { const v = SWITCHES.flatMap(s => (['press', 'release'] as const).map(ev => { const r = new Renderer({ ...STOCK, ...c, switch: s.id, lube: '0', stabs: 'tuned' }, bank); return { n: s.name + ' ' + ev, x: median(K.slice(0, 11).map((k, i) => line(r.render(k, ev, i % 3)))) }; })), w = v.reduce((a, b) => (b.x > a.x ? b : a)); say(w.x < 10, `No steady notes, all ${SWITCHES.length} switches unlubed, ${n}: median ${median(v.map(q => q.x)).toFixed(1)} dB, worst ${w.x.toFixed(1)} dB (${w.n})`); }
for (const s of ['tuned', 'rattly']) { const v = PRESETS.flatMap(p => ['Space', 'Enter', 'ShiftLeft', 'Backspace'].flatMap(k => (['press', 'release'] as const).map(ev => line(new Renderer({ ...p.build, stabs: s }, bank).render(k, ev))))); say(median(v) < 10, `No steady notes, big keys, ${s} stabilizers: median ${median(v).toFixed(1)} dB, worst ${Math.max(...v).toFixed(1)} dB`); }
if (bad) { console.log(bad, 'failed'); process.exitCode = 1; }
