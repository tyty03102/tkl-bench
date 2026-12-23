/**
 * Ten more recordings of nine real keyboards that played no part in tuning the tone. Only measurements are kept, no audio.
 * Sources are on the credits page. Same measurements as boards.ts. fc660_top and fc660_front are one keyboard recorded from two
 * microphone positions, and they differ from each other by about as much as the model differs from the average board here, so
 * tone and pitch cannot be tuned any closer from recordings like these.
 */
import { loadBank, spectrum, band, dB, bandpass } from './lib.ts';
import { Renderer } from '../src/audio/render.ts';
import { STOCK } from '../src/build.ts';
const F = Array.from({ length: 21 }, (_, i) => 100 * 2 ** (i / 3)), B = [[400, 1000], [1000, 2000], [2000, 4000], [4000, 9000]];
const REAL: Record<string, any> = {
  'ikki68/press': { spec: [-22.1,-22.2,-24.4,-24.8,-27.2,-28.9,-27.6,-26.1,-23.2,-19.6,-18.9,-14.5,-12.2,-10.1,-6.2,-8.5,-12.1,-16.3,-17,-15.9,-20.6], ring: [-4,-12.4,-13.9,-13.1], A: 3.8, Bl: 4, p: 17, pl: -5.4 },
  'ikki68/release': { spec: [-22.4,-20.7,-22.4,-23.1,-26,-25.7,-24,-23.2,-20.7,-17.8,-16.2,-14,-11.2,-8.4,-6.7,-11.2,-14.7,-17,-16.9,-16.1,-19.7], ring: [-2.2,-10.7,-12.8,-12], A: 7.3, Bl: 5.3, p: 15.6, pl: -5.9 },
  'fc660_top/press': { spec: [-19.1,-21.6,-23,-24.8,-27.8,-28.5,-28.1,-25,-24.5,-24,-18.2,-15.6,-15.6,-16.2,-11.7,-8.9,-9.4,-10.7,-12.2,-12.9,-7.7], ring: [0.1,-3.8,-9.2,-10.5], A: 4.8, Bl: 5, p: 25.2, pl: -6 },
  'fc660_top/release': { spec: [-18.2,-18.2,-19.2,-20.5,-24.1,-25.3,-24.9,-22.4,-21.2,-21.5,-16.5,-13.7,-15.6,-15.7,-11.4,-8.5,-9.7,-12,-12.9,-13.5,-8.2], ring: [2,-1.8,-8.1,-11.6], A: 8.9, Bl: 6.8, p: 22.6, pl: -6.1 },
  'fc660_front/press': { spec: [-22.3,-26.9,-28.8,-31,-31.8,-31.8,-30,-24.6,-22,-21,-15.9,-11.1,-9.9,-9.9,-8.7,-8,-10.5,-18.5,-22.6,-18.4,-10.6], ring: [-1.1,-5.9,-10.6,-11.4], A: 6.5, Bl: 6.1, p: 17, pl: -3.7 },
  'fc660_front/release': { spec: [-20.3,-24.3,-25.7,-27,-28.8,-28,-26.1,-22.1,-19.6,-19.6,-14.3,-9.3,-10.1,-11.9,-9.5,-8.2,-11.4,-18.9,-23,-18.7,-11.5], ring: [-0.2,-4.6,-8.4,-10.2], A: 9.2, Bl: 4.7, p: 15.4, pl: -4.8 },
  'k95brown/press': { spec: [-32.5,-34.9,-34.3,-38.2,-38.2,-34,-33.3,-33.3,-31.1,-21.5,-15.4,-15.6,-14.6,-12.9,-4.6,-6.2,-13.3,-17.1,-16.8,-18.7,-19.6], ring: [4.6,-0.6,-4.8,-3.7], A: 10.7, Bl: 13.1, p: 17.3, pl: -4 },
  'k95brown/release': { spec: [-32,-32.2,-31.6,-34.7,-37.1,-33.4,-34.4,-32.2,-31,-18.1,-13.2,-12.9,-13.4,-14.3,-5.9,-6.8,-13.9,-17.4,-16.6,-18.5,-19.9], ring: [5.1,2,-3.8,-3.2], A: 7.4, Bl: 8.9, p: 16, pl: -6.2 },
  'whitefox/press': { spec: [-24.3,-25.8,-29.4,-27.6,-23.5,-27,-28.6,-30.9,-27.4,-18.8,-8.4,-12.2,-17.2,-15.2,-8,-10.9,-10.9,-13,-14,-15,-12.2], ring: [2.2,1.8,-3,-8.3], A: 5.2, Bl: 4.5, p: 16.9, pl: -7.4 },
  'whitefox/release': { spec: [-23.2,-25.1,-28.8,-27.4,-22.7,-26.2,-28.2,-30,-27.4,-18.7,-7.9,-11.3,-16.7,-14.5,-7.3,-11.3,-11,-13.5,-14.3,-14.4,-13.4], ring: [2.9,2,-3.2,-7.2], A: 4.8, Bl: 5.5, p: 16, pl: -7.5 },
  'k2red/press': { spec: [-22,-19,-17.4,-21.5,-25.6,-25.5,-32.6,-29.9,-24.6,-18.9,-9.2,-7.1,-8,-12.2,-11.4,-9,-14.1,-20.4,-22,-20.8,-18.1], ring: [1.4,-1,-5.4,-6.9], A: 8.3, Bl: 4.9, p: 10.9, pl: -4.5 },
  'k2red/release': { spec: [-21.6,-19.1,-14.3,-18.9,-22.5,-23.2,-29.8,-27.9,-22.8,-17.3,-8.5,-5.2,-10.7,-15.1,-13,-9.3,-15.5,-20.9,-23,-21.8,-18.5], ring: [1.8,-0.6,-5,-7.6], A: 12.2, Bl: 7.9, p: 8.6, pl: -5 },
  'miya/press': { spec: [-21.5,-23.9,-24.4,-25.3,-20.4,-19.5,-19.6,-21.3,-15.3,-21.6,-15.7,-5.9,-5.9,-12.9,-15.4,-14.1,-18.8,-24.5,-21.3,-19.2,-19.1], ring: [1.1,-1.9,-7.3,-10.9], A: 7.9, Bl: 4.1, p: 8.1, pl: -3.3 },
  'miya/release': { spec: [-19.7,-22.3,-24.4,-24.4,-18.9,-17.8,-18.2,-20.8,-14.7,-20.6,-15.3,-6,-7.1,-13.2,-15.8,-12.9,-17.2,-24.8,-20.5,-19,-19.3], ring: [2.6,-1.8,-7.5,-12.2], A: 8.3, Bl: 5.1, p: 9.1, pl: -4.9 },
  'ap2white/press': { spec: [-20.7,-24.9,-28.5,-29.4,-24.1,-28.8,-25.7,-22.4,-24.1,-13.7,-11.4,-9.9,-11.8,-12.7,-9.1,-8,-13.1,-15.9,-16.7,-16,-13.3], ring: [3.1,-0.6,-3.2,-4.6], A: 8.2, Bl: 5.1, p: 14.7, pl: -6.9 },
  'ap2white/release': { spec: [-19.8,-23.3,-28,-28.5,-23.8,-28.6,-24.7,-22.3,-23.4,-12.1,-10.7,-10.7,-13.1,-13.3,-9.5,-8.9,-13.9,-17.1,-18.1,-17.3,-15.6], ring: [2.1,-1.6,-4.9,-5.2], A: 7.2, Bl: 5, p: 12.8, pl: -7.7 },
  'fnatic/press': { spec: [-14.3,-17.4,-21.5,-27.5,-28.5,-30.9,-30.1,-33.4,-31.6,-23.9,-16,-10.6,-9,-10.7,-8.5,-7.1,-13.2,-15.6,-16.9,-13.2,-19.7], ring: [1.3,-1,-3.3,-3.7], A: 6.4, Bl: 4.4, p: 16, pl: -3.2 },
  'fnatic/release': { spec: [-15.5,-18.1,-20.4,-24.4,-24.2,-23.8,-21.5,-23.5,-22.6,-17,-11.5,-9,-10.6,-12.1,-9.9,-8.4,-13.2,-14.8,-15.4,-10.8,-20.1], ring: [4.7,2.6,-1.1,-2.4], A: 4, Bl: 3.7, p: 15.2, pl: -4.1 },
  'ap2brown/press': { spec: [-16.5,-18.3,-25.3,-30.3,-32.2,-33.3,-36,-31.4,-32.1,-22.6,-19.1,-10,-6.3,-12.1,-8.3,-8.9,-15.5,-20.7,-20.7,-21.2,-25.2], ring: [-2.8,-4.2,-6.7,-5.8], A: 5.6, Bl: 6.7, p: 12.9, pl: -3.7 },
  'ap2brown/release': { spec: [-21.3,-21.9,-24.8,-28,-26.6,-26.4,-28.3,-24.9,-25.8,-16.7,-13.8,-9,-6.6,-12.9,-8.9,-9.3,-14.5,-20.5,-22.3,-20.8,-24.5], ring: [1.2,-1.1,-3.6,-3.5], A: 5.6, Bl: 6.1, p: 11.2, pl: -3.3 },
};
const MATCH: Record<string, any> = {
  ikki68: { case: 'pc', mount: 'gasket', plate: 'pc', switch: 'mxbrown', lube: '1', capMat: 'pbt', profile: 'cherry', thick: 'thick' },
  fc660_top: { plate: 'steel', switch: 'mxbrown', capMat: 'pbt', profile: 'cherry', thick: 'thick', caseFoam: 'eva' }, fc660_front: { plate: 'steel', switch: 'mxbrown', capMat: 'pbt', profile: 'cherry', thick: 'thick', caseFoam: 'eva' },
  k95brown: { plate: 'alu', switch: 'mxbrown' }, whitefox: { case: 'alu', mount: 'tray', plate: 'alu', switch: 'mxbrown', capMat: 'pbt', profile: 'cherry', thick: 'thick' },
  k2red: { plate: 'steel', switch: 'mxred' }, miya: { plate: 'steel', switch: 'mxbrown', capMat: 'pbt', profile: 'cherry' }, ap2white: { plate: 'steel', switch: 'boxwhite', capMat: 'pbt' },
  fnatic: { plate: 'steel', switch: 'mxbrown' }, ap2brown: { plate: 'steel', switch: 'mxbrown', capMat: 'pbt' },
};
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
const LIMIT: Record<string, number> = { tone: 4.9, pitch: 3.6, ring: 4.3, deepA: 2.9, deepB: 2.9 };
const mic = Math.sqrt(REAL['fc660_top/press'].spec.slice(6).reduce((s: number, x: number, i: number) => s + (x - REAL['fc660_front/press'].spec[i + 6]) ** 2, 0) / 15);
console.log(`one board, two microphone positions: tone ${mic.toFixed(1)} dB apart, pitch ${Math.abs(REAL['fc660_top/press'].p - REAL['fc660_front/press'].p).toFixed(1)} st apart`);
for (const k in tot) { const v = avg(tot[k]), ok = v <= LIMIT[k]; console.log(`${ok ? 'ok  ' : 'FAIL'} ${k.padEnd(6)} average ${v.toFixed(2)} (limit ${LIMIT[k]})`); if (!ok) process.exitCode = 1; }
