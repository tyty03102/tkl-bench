/**
 * Ten real keyboards against the closest build here, both typing. Only measurements are kept, no audio.
 * Sources: nine CC0 recordings on Freesound (see credits.html) and one made by a board's owner. Microphones, rooms and some parts
 * differ or are unknown, so no single number should reach zero. The limits stop the averages from getting worse.
 *   tone: spectrum above 400 Hz, dB off. pitch: semitones off. ring: 3-40 ms against the first 3 ms, dB off.
 *   deep: how far the deepest 8% of keys (mostly the spacebar) stand out from the median key at 160-340 and 340-700 Hz, dB off.
 *   This last one does not depend on the microphone.
 */
import { loadBank, spectrum, band, dB, bandpass } from './lib.ts';
import { Renderer } from '../src/audio/render.ts';
import { STOCK, PRESETS } from '../src/build.ts';
const F = Array.from({ length: 21 }, (_, i) => 100 * 2 ** (i / 3)), B = [[400, 1000], [1000, 2000], [2000, 4000], [4000, 9000]];
const REAL: Record<string, any> = {
  'hi75c/press': { spec: [-17.3,-20.8,-24.3,-24.6,-25.1,-24.2,-23.5,-20.8,-19.2,-16.3,-14.3,-12.9,-11.8,-5.6,-5.8,-14.2,-18.8,-22.4,-24.2,-23.4,-19.9], ring: [-6,-12,-14.1,-13.5], A: 8.2, Bl: 5.8, p: 11.9, pl: -3.7 },
  'hi75c/release': { spec: [-16,-19.1,-20.6,-21.3,-24.1,-22.1,-20.6,-17.6,-17.1,-14.1,-12.9,-12.1,-13.8,-6.1,-6.2,-13.7,-19.2,-24,-22.5,-23.4,-20.6], ring: [-6,-11.8,-14,-13.5], A: 9.3, Bl: 6.8, p: 10.6, pl: -6.2 },
  'rainy/press': { spec: [-12.8,-8.9,-9.6,-11.1,-21.5,-25.1,-24.5,-25,-22.5,-21.1,-20.2,-15.2,-11.7,-7.9,-4.4,-8.9,-14.4,-14.5,-23.5,-30.2,-25.5], ring: [-7,-15.4,-16.8,-17.1], A: 5.4, Bl: 12.1, p: 15.7, pl: -7.5 },
  'rainy/release': { spec: [-11.8,-6.8,-5.7,-9.3,-18.3,-20.1,-19.2,-20.1,-16.8,-18.1,-15.9,-14.2,-10.8,-7.6,-5.3,-13.6,-22.6,-25.1,-29.7,-33.6,-33.7], ring: [-5.1,-13.3,-15.7,-14.8], A: 12.4, Bl: 12, p: 11.1, pl: -13.7 },
  'creamycc0/press': { spec: [-12.1,-9.8,-10.1,-11.1,-14.9,-17,-17.6,-19.4,-18.3,-12,-8.7,-9.3,-6.8,-9.6,-9.3,-16.3,-21.7,-18.6,-27.4,-35.4,-35.3], ring: [-0.6,-2.5,-7,-5.2], A: 11.2, Bl: 8, p: 7.1, pl: -6.9 },
  'creamycc0/release': { spec: [-5.6,-4.1,-6.3,-6,-10,-12.3,-11.6,-13.3,-14.3,-9.8,-8.2,-9.9,-8.9,-14.8,-15.8,-19.1,-24.3,-22.3,-27.4,-32.4,-32.6], ring: [-0.7,-3.2,-5.2,-2.5], A: 6.8, Bl: 8.1, p: 1, pl: -6.4 },
  'k95/press': { spec: [-25.5,-25.5,-29.2,-33.5,-32.7,-33.8,-32.6,-28,-20.7,-15.9,-8.6,-11.8,-12,-14.2,-10,-5.5,-13.4,-14.9,-17.4,-18.9,-24.6], ring: [3.2,0,-7.4,-8.3], A: 8.8, Bl: 7.1, p: 14, pl: -6.6 },
  'k95/release': { spec: [-27.2,-26.3,-29.8,-33.1,-31.3,-31.8,-30.1,-27.5,-21,-14.7,-8,-10.5,-11.8,-14.7,-10.6,-6.3,-15,-16.3,-18.7,-20.4,-25.2], ring: [2.6,0.4,-7,-8.2], A: 7.1, Bl: 7.8, p: 11.7, pl: -6.7 },
  'leopold/press': { spec: [-16,-21.3,-20.7,-17.7,-14.5,-15.1,-16.9,-16.2,-16.6,-16.4,-12.2,-9.6,-12.7,-13.2,-14.5,-12.4,-12.8,-15.8,-15.4,-14.4,-13.3], ring: [2.8,0.5,-3.2,-3.9], A: 12, Bl: 11.5, p: 12.2, pl: -15.4 },
  'leopold/release': { spec: [-13.3,-17.3,-18.5,-16.9,-13,-12.3,-14.9,-15.2,-15.3,-13.6,-11.9,-9.4,-12,-13,-13.9,-11.3,-12.5,-16.4,-15.2,-16.2,-14.7], ring: [3.7,1,-2.5,-3.4], A: 10.7, Bl: 10.4, p: 9.1, pl: -11.5 },
  'gmmk/press': { spec: [-31.4,-33.2,-31.1,-26.5,-20.5,-10.3,-16.3,-28.6,-32.5,-29.9,-20.7,-10.9,-5.7,-9.4,-10,-9.5,-14.6,-18.4,-20.9,-23.1,-23], ring: [2.9,-5.6,-8.1,-8.3], A: 13.1, Bl: 13.2, p: 11.2, pl: -7.5 },
  'gmmk/release': { spec: [-32.4,-33.6,-32.7,-26.8,-19.2,-7.1,-15,-26.4,-31.1,-30.7,-19.8,-9.5,-6.3,-10.8,-10.8,-9.4,-13.9,-17.7,-20.8,-23.1,-23.9], ring: [3.8,-4,-6,-7.7], A: 13.5, Bl: 13.6, p: 10.9, pl: -11.2 },
  'nuphy/press': { spec: [-23.3,-21.1,-17.3,-22.7,-24.8,-25.4,-26,-30.8,-31.5,-19.8,-16.2,-10.4,-11.8,-12.2,-5.9,-8.4,-10.2,-12.3,-14.3,-15.5,-18], ring: [2.3,-0.5,-8.4,-8.2], A: 18.4, Bl: 20.2, p: 16.9, pl: -1.7 },
  'nuphy/release': { spec: [-21.5,-21,-18.5,-21.3,-21.1,-21.2,-21.6,-27,-26.3,-17.5,-15.8,-10.1,-10.5,-12.3,-6.2,-10.1,-12.3,-15.6,-15,-16.2,-18], ring: [0.5,-2.1,-8.4,-7.5], A: 23.7, Bl: 21.7, p: 14.1, pl: -6.1 },
  'annepro/press': { spec: [-36.6,-36.8,-36.2,-33.1,-34.9,-29.9,-28,-27.4,-25.2,-16.9,-12.9,-11.4,-15.6,-12.1,-7.4,-9.5,-14.2,-20.1,-21.3,-21.1,-12.2], ring: [3.3,-0.2,-6.8,-9.4], A: 6.9, Bl: 6.7, p: 16.8, pl: -9.4 },
  'annepro/release': { spec: [-31.5,-32.4,-30.7,-29.2,-27.2,-24.6,-24.5,-23.2,-21.6,-15.3,-9.5,-8.4,-13.1,-14.4,-10.9,-12.7,-16.8,-21.5,-21.8,-21,-10.8], ring: [1.9,-0.5,-4.3,-8.9], A: 11.3, Bl: 5.6, p: 13.4, pl: -8.7 },
  'cherryblue/press': { spec: [-30.2,-32.7,-30.5,-33,-33.6,-33.7,-30.6,-28.9,-25,-24,-19.2,-15.3,-9,-5.5,-6.5,-10.3,-13.9,-21.1,-21.4,-21.3,-18.7], ring: [-2.7,-7.6,-9.1,-7.9], A: 4.3, Bl: 6.5, p: 14.4, pl: -1.7 },
  'cherryblue/release': { spec: [-29.5,-29.4,-28.6,-30.7,-32.3,-30.8,-28.2,-26.2,-22.1,-19.5,-15.3,-14.1,-13.2,-8.2,-6,-9.2,-14.9,-20.3,-20.1,-20.2,-16.5], ring: [-0.9,-3.7,-6.9,-6.1], A: 5.9, Bl: 9.9, p: 14.7, pl: -4.3 },
  'yellowlubed/press': { spec: [-28.9,-29.6,-31.6,-34.3,-33.3,-33,-30.8,-22.5,-17.1,-10.1,-15,-11.3,-7.8,-8.6,-10.5,-10.2,-16.9,-24.9,-22,-20.1,-24], ring: [1.4,-2.6,-7.4,-12.8], A: 11.3, Bl: 10.8, p: 9.6, pl: -8.3 },
  'yellowlubed/release': { spec: [-28.7,-30,-30.9,-32.5,-31.3,-31.8,-28.9,-21.9,-16.3,-9.6,-12,-10.1,-8.3,-9.2,-11.4,-13,-20.2,-27.2,-26.4,-25,-27.4], ring: [1.3,-2.6,-7.6,-11.5], A: 8.6, Bl: 8.6, p: 7, pl: -7.7 },
};
const foam = { case: 'alu', mount: 'gasket', plate: 'pc', capMat: 'pbt', profile: 'cherry', thick: 'thick', caseFoam: 'poron', plateFoam: 'poron', peFoam: 'pe', pads: 'pe' };
const MATCH: Record<string, any> = { hi75c: { ...foam, switch: 'gatyellow' }, rainy: { ...foam, switch: 'macchiato', weight: 'steel', desk: 'mat' }, creamycc0: { ...PRESETS[0].build, switch: 'oilking' },
  k95: { plate: 'alu', switch: 'mxred' }, leopold: { switch: 'mxblack', capMat: 'pbt', thick: 'thick', caseFoam: 'eva' }, gmmk: { plate: 'alu', switch: 'mxred' }, nuphy: { case: 'alu', mount: 'gasket', plate: 'pc', switch: 'kangaroo', capMat: 'pbt', profile: 'cherry', thick: 'thick', caseFoam: 'poron', plateFoam: 'poron' }, annepro: { switch: 'mxblue', capMat: 'pbt' }, cherryblue: { switch: 'mxblue', stabs: 'rattly' }, yellowlubed: { switch: 'gatyellow', lube: '1' } };
const one = (x0: Float32Array) => { const x = new Float32Array(x0.length + 3000); x.set(x0, 960); const h = bandpass(x, 700, 12000); let p = 0; for (let i = 0; i < h.length; i++) if (Math.abs(h[i]) > Math.abs(h[p])) p = i;
  const s = x.slice(Math.max(0, p - 72), p + 1200); for (let i = 0; i < 96; i++) s[s.length - 1 - i] *= i / 96; const q = spectrum(s), t = F.map(f => band(q, f * 2 ** (-1 / 6), f * 2 ** (1 / 6))), top = t.slice(8).reduce((a, b) => a + b, 0), tot = t.slice(6).reduce((a, b) => a + b, 0);
  const ring = B.map(([lo, hi]) => { const y = bandpass(x, lo, hi); let a = 1e-15, b = 1e-15; for (let i = p - 72; i < p + 2000 && i < y.length; i++) if (i < p + 144) a += y[i] ** 2; else b += y[i] ** 2; return dB(b / a); });
  let c = 0; t.forEach((e, i) => { if (i >= 6) c += e * Math.log(F[i]); }); return { spec: t.map(e => dB(e / tot)), lowA: dB(t.slice(2, 6).reduce((a, b) => a + b, 0) / top), lowB: dB(t.slice(5, 9).reduce((a, b) => a + b, 0) / top), pitch: 12 * Math.log2(Math.exp(c / tot) / 1000), ring }; };
const pc = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b), i = (s.length - 1) * q; return s[Math.floor(i)] + (s[Math.ceil(i)] - s[Math.floor(i)]) * (i % 1); };
const sum = (xs: Float32Array[]) => { const a = xs.map(one); return { spec: F.map((_, i) => pc(a.map(m => m.spec[i]), .5)), ring: B.map((_, i) => pc(a.map(m => m.ring[i]), .5)), A: pc(a.map(m => m.lowA), .92) - pc(a.map(m => m.lowA), .5), Bl: pc(a.map(m => m.lowB), .92) - pc(a.map(m => m.lowB), .5), p: pc(a.map(m => m.pitch), .5), pl: pc(a.map(m => m.pitch), .08) - pc(a.map(m => m.pitch), .5) }; };
const text = [...'the quick brown fox jumps over the lazy dog and then types some more words here'].map(c => (c === ' ' ? 'Space' : 'Key' + c.toUpperCase())).concat(['Backspace', 'Enter', 'ShiftLeft']);
const bank = await loadBank(), avg = (a: number[]) => a.reduce((s, x) => s + Math.abs(x), 0) / a.length, tot: Record<string, number[]> = { tone: [], pitch: [], ring: [], deepA: [], deepB: [] };
for (const n of Object.keys(MATCH)) { const r = new Renderer({ ...STOCK, stabs: 'tuned', ...MATCH[n] }, bank); for (const ev of ['press', 'release'] as const) {
  const t = REAL[n + '/' + ev], m = sum(text.map((k, i) => r.render(k, ev, i % 3))), hz = (p: number) => (1000 * 2 ** (p / 12)).toFixed(0).padStart(5);
  const e = { tone: Math.sqrt(m.spec.slice(6).reduce((s, x, i) => s + (x - t.spec[i + 6]) ** 2, 0) / 15), pitch: m.p - t.p, ring: avg(m.ring.map((x, i) => x - t.ring[i])), deepA: m.A - t.A, deepB: m.Bl - t.Bl };
  for (const k in e) tot[k].push(e[k as keyof typeof e]);
  console.log(`${n.padEnd(12)}${ev.padEnd(8)} pitch real${hz(t.p)} Hz, here${hz(m.p)} Hz (${e.pitch.toFixed(1).padStart(5)} st)   tone ${e.tone.toFixed(1)} dB   ring ${e.ring.toFixed(1).padStart(4)} dB   deepest keys real +${t.A.toFixed(0)}/+${t.Bl.toFixed(0)}, here +${m.A.toFixed(0)}/+${m.Bl.toFixed(0)} dB`); } }
const LIMIT: Record<string, number> = { tone: 5.4, pitch: 3.8, ring: 5.1, deepA: 5.6, deepB: 5 };
for (const k in tot) { const v = avg(tot[k]), ok = v <= LIMIT[k]; console.log(`${ok ? 'ok  ' : 'FAIL'} ${k.padEnd(6)} average ${v.toFixed(2)} (limit ${LIMIT[k]})`); if (!ok) process.exitCode = 1; }
