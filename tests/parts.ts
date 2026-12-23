/** Same keypress, one part changed at a time. Prints before and after, and fails if a part moves the wrong way. */
import { loadBank, spectrum, band, dB, decayMs, bandpass, mean } from './lib.ts';
import { Renderer, loudness, SR, type Bank } from '../src/audio/render.ts';
import { PRESETS, STOCK, type Build } from '../src/build.ts';

const L = 'QETUOADGJKZVM'.split('').map(c => 'Key' + c);
type Get = (r: Renderer) => number;
const over = (f: (x: Float32Array) => number, ev: 'press' | 'release' = 'press', keys = L): Get => r => mean(keys.map(k => f(r.render(k, ev))));
const share = (lo: number, hi: number): Get => r => dB(mean(L.map(k => { const s = spectrum(r.render(k, 'press'), 0, 4800); return band(s, lo, hi) / band(s, 60, 16000); })));
const abs = (lo: number, hi: number, from: number, to: number, keys = L, ev: 'press' | 'release' = 'press'): Get => r => dB(mean(keys.map(k => { const y = bandpass(r.render(k, ev), lo, hi); let e = 0; for (let i = from * 48; i < Math.min(y.length, to * 48); i++) e += y[i] ** 2; return e / r.gain ** 2; })));
const pitch: Get = over(x => { const s = spectrum(x, 0, 4800); let a = 0, t = 0; for (let i = 11; i < 2700; i++) { a += s[i] * Math.log(i * SR / 8192); t += s[i]; } return Math.exp(a / t); });
const ring = (lo: number, hi: number): Get => over(x => decayMs(x, lo, hi));
const highs = share(4000, 16000), upper = share(2000, 16000), lows = share(60, 500);

const plain: Build = { ...STOCK, stabs: 'tuned' };
const custom: Build = { ...PRESETS[0].build, caseFoam: 'none', plateFoam: 'none', peFoam: 'none', pads: 'none', tape: '0', lube: '0', films: '0', forceBreak: '0', plate: 'alu', switch: 'mxred' };
const full: Build = { ...custom, caseFoam: 'poron', plateFoam: 'poron', peFoam: 'pe', pads: 'poron' };
type Row = [what: string, base: Build, change: Partial<Build>, metric: string, get: Get, unit: string, dir: 1 | -1 | 0, min?: number];
const ROWS: Row[] = [
  ['Tape mod, 2 layers, empty case', plain, { tape: '2' }, 'highs above 2 kHz', upper, 'dB', -1, 1],
  ['Tape mod, 2 layers, same', plain, { tape: '2' }, 'pitch centre', pitch, 'Hz', -1, 20],
  ['Case foam (Poron)', plain, { caseFoam: 'poron' }, 'hollow ring, 80-600 Hz', ring(80, 600), 'ms', -1, 5],
  ['Case foam on aluminum', custom, { caseFoam: 'poron' }, 'hollow ring, 80-600 Hz', ring(80, 600), 'ms', -1, 3],
  ['PC plate > brass plate', { ...custom, plate: 'pc' }, { plate: 'brass' }, 'highs above 4 kHz', highs, 'dB', 1, 2],
  ['PC plate > brass plate, same', { ...custom, plate: 'pc' }, { plate: 'brass' }, 'pitch centre', pitch, 'Hz', 1, 50],
  ['Thin ABS > thick PBT', { ...custom, capMat: 'abs', thick: 'thin' }, { capMat: 'pbt', thick: 'thick' }, 'pitch centre', pitch, 'Hz', -1, 50],
  ['Thin ABS > thick PBT (Black, both recorded)', { ...custom, switch: 'mxblack', capMat: 'abs', thick: 'thin' }, { capMat: 'pbt', thick: 'thick' }, 'pitch centre', pitch, 'Hz', -1, 50],
  ['Lube', plain, { lube: '1' }, 'scratch before landing, 2-12 kHz', abs(2000, 12000, 0, 3.5), 'dB', -1, 4],
  ['Lube', plain, { lube: '1' }, 'spring ping, 2-7 kHz, 60-160 ms', abs(2000, 7000, 60, 160), 'dB', -1, 6],
  ['Plate foam (Poron)', custom, { plateFoam: 'poron' }, 'highs above 4 kHz', highs, 'dB', -1, 1],
  ['PE foam', custom, { peFoam: 'pe' }, 'pop, 1-2.2 kHz', share(1000, 2200), 'dB', 1, .5],
  ['Switch pads (Poron)', custom, { pads: 'poron' }, 'highs above 4 kHz', highs, 'dB', -1, .3],
  ['Tray mount > gasket', { ...custom, mount: 'tray' }, { mount: 'gasket' }, 'case and plate ring, 80-900 Hz', ring(80, 900), 'ms', -1, 3],
  ['Tray mount > O-ring', { ...custom, mount: 'tray' }, { mount: 'oring' }, 'case and plate ring, 80-900 Hz', ring(80, 900), 'ms', -1, 3],
  ['Aluminum > polycarbonate case', custom, { case: 'pc' }, 'highs above 4 kHz', highs, 'dB', -1, .5],
  ['Polycarbonate > acrylic case', { ...custom, case: 'pc' }, { case: 'acrylic' }, 'highs above 4 kHz', highs, 'dB', 1, .3],
  ['ABS > walnut case', plain, { case: 'walnut' }, 'hollow ring, 80-600 Hz', ring(80, 600), 'ms', -1, 0],
  ['Force break, top-mount aluminum', { ...custom, mount: 'top', lube: '1' }, { forceBreak: '1' }, 'metal ring, 0.7-4 kHz, 30-90 ms', abs(700, 4000, 30, 90), 'dB', -1, .3],
  ['Brass weight, top-mount aluminum', { ...custom, mount: 'top', weight: 'none', lube: '1' }, { weight: 'brass' }, 'metal ring, 0.7-4 kHz, 30-90 ms', abs(700, 4000, 30, 90), 'dB', -1, 0],
  ['Films', plain, { films: '1' }, 'highs above 4 kHz', highs, 'dB', -1, .3],
  ['Cherry > SA keycaps', custom, { profile: 'sa' }, 'pitch centre', pitch, 'Hz', -1, 50],
  ['Desk mat > bare desk', custom, { desk: 'bare' }, 'thump, 70-180 Hz', abs(70, 180, 0, 80), 'dB', 1, .1],
  ['Red > Silent Red', plain, { switch: 'silentred' }, 'landing, 1-8 kHz', abs(1000, 8000, 0, 40), 'dB', -1, 6],
  ['Cream > lubed Cream', { ...custom, switch: 'cream' }, { lube: '1' }, 'scratch before landing, 2-12 kHz', abs(2000, 12000, 0, 3.5), 'dB', -1, 5],
];
export function parts(bank: Bank) {
  let bad = 0; const R = (b: Build) => new Renderer(b, bank), n = (x: number, u: string) => (u === 'dB' ? x.toFixed(1) : x.toFixed(0)) + ' ' + u;
  const line = (ok: boolean, a: string, b: string) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${a.padEnd(46)}${b}`); };
  for (const [what, base, ch, metric, get, u, dir, min = 0] of ROWS) { const a = get(R(base)), b = get(R({ ...base, ...ch })); line((b - a) * dir >= min, what, `${metric.padEnd(36)}${n(a, u).padStart(10)} > ${n(b, u).padEnd(10)} (${b > a ? '+' : ''}${n(b - a, u)})`); }

  const d = (b: Build, c: Partial<Build>, g: Get) => g(R({ ...b, ...c })) - g(R(b));
  const e = d(custom, { tape: '3' }, upper), f = d(full, { tape: '3' }, upper);
  line(Math.abs(f) < Math.abs(e) * .6, 'Tape does less on a full board', `3 layers, highs above 2 kHz: empty ${n(e, 'dB')}, full of foam ${n(f, 'dB')}`);
  const hol = (b: Build) => n(ring(80, 600)(R(b)), 'ms');
  line(ring(80, 600)(R(plain)) > ring(80, 600)(R({ ...plain, caseFoam: 'eva' })) + 4 && ring(80, 600)(R({ ...plain, caseFoam: 'eva' })) >= ring(80, 600)(R({ ...plain, caseFoam: 'silicone' })) - 2, 'Hollow only without case foam', `none ${hol(plain)}, EVA ${hol({ ...plain, caseFoam: 'eva' })}, Poron ${hol({ ...plain, caseFoam: 'poron' })}, silicone ${hol({ ...plain, caseFoam: 'silicone' })}`);
  const plates = ['steel', 'brass', 'alu', 'cf', 'fr4', 'none', 'pom', 'pc'].map(p => [p, highs(R({ ...custom, plate: p }))] as const);
  line(plates[0][1] > plates[7][1] && plates[2][1] > plates[6][1], 'Plate order, highs above 4 kHz', plates.map(([p, x]) => `${p} ${x.toFixed(1)}`).join('  '));
  // rattle: letters must not change at all, big keys must
  const ra = R({ ...plain, stabs: 'rattly' }), tu = R(plain), same = L.every(k => { const a = ra.render(k, 'press'), b = tu.render(k, 'press'); return a.every((x, i) => x === b[i]); });
  const big = ['Space', 'Enter', 'ShiftLeft', 'ShiftRight', 'Backspace'], rat = big.map(k => abs(2500, 9000, 10, 45, [k])(ra) - abs(2500, 9000, 10, 45, [k])(tu));
  line(same && rat.every(x => x > 2), 'Stabilizer rattle only on the big keys', `letters identical: ${same}; ${big.map((k, i) => `${k} +${rat[i].toFixed(0)} dB`).join(', ')}`);
  const sp = (r: Renderer, k: string) => { const s = spectrum(r.render(k, 'press'), 0, 4800); return Array.from({ length: 20 }, (_, i) => Math.max(-35, dB(band(s, 100 * 2 ** (i / 3), 100 * 2 ** ((i + 1) / 3)) / band(s, 60, 16000)))); };
  const diff = (a: number[], b: number[]) => Math.sqrt(mean(a.map((x, i) => (x - b[i]) ** 2)));
  const letters = L.map(k => sp(tu, k)), avg = letters[0].map((_, i) => mean(letters.map(l => l[i])));
  line(big.every(k => diff(sp(tu, k), avg) > 3), 'Big keys sound different from letters', `letter to letter ${mean(letters.map(l => diff(l, avg))).toFixed(1)} dB; ${big.map(k => `${k} ${diff(sp(tu, k), avg).toFixed(1)}`).join(', ')}`);
  const rel = L.map(k => sp({ render: (c: string) => tu.render(c, 'release') } as any, k)); line(diff(rel[0].map((_, i) => mean(rel.map(l => l[i]))), avg) > 3, 'Return sounds different from landing', `${diff(rel[0].map((_, i) => mean(rel.map(l => l[i]))), avg).toFixed(1)} dB apart, ${(over(loudness, 'release')(tu) - over(loudness)(tu)).toFixed(1)} dB quieter`);
  const v = [0, 1, 2, 3].map(i => tu.render('KeyF', 'press', i)), c = (a: Float32Array, b: Float32Array) => { let s = 0, p = 0, q = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { s += a[i] * b[i]; p += a[i] ** 2; q += b[i] ** 2; } return s / Math.sqrt(p * q); };
  const cs = [c(v[0], v[1]), c(v[0], v[2]), c(v[1], v[2]), c(v[2], v[3])], ls = v.map(loudness); line(Math.max(...cs) < .97 && Math.max(...ls) - Math.min(...ls) < 4, 'Repeats of one key vary slightly', `waveform match ${cs.map(x => x.toFixed(2)).join(' ')} (1 = same), loudness spread ${(Math.max(...ls) - Math.min(...ls)).toFixed(1)} dB`);
  return bad;
}
if (process.argv[1].endsWith('parts.ts')) { const bad = parts(await loadBank()); if (bad) { console.log(bad, 'failed'); process.exitCode = 1; } }
