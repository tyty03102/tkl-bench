/** Writes the listening clips: the same typing on different builds. Pairs play A, a pause, then B. */
import { mkdirSync } from 'node:fs';
import { loadBank, wav } from './lib.ts';
import { Renderer, SR } from '../src/audio/render.ts';
import { PRESETS, STOCK, type Build } from '../src/build.ts';
import { closest, isRecorded } from '../src/audio/model.ts';
import { SWITCH_BY_ID } from '../src/data/switches.ts';
const dir = new URL('../listening/', import.meta.url); mkdirSync(dir, { recursive: true });
const bank = await loadBank(), cache = new Map(), G = 1.6; // same gain on every clip, so levels compare fairly
const text = 'the quick brown fox jumps', B = (o: Partial<Build>): Build => ({ ...STOCK, ...o });
function type(b: Build): Float32Array {
  const r = new Renderer(b, bank, cache), out = new Float32Array(SR * 5.6); let t = .15, s = 7, end = 0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, n = new Map<string, number>();
  const add = (c: string, ev: 'press' | 'release', at: number) => { const v = n.get(c + ev) ?? 0; n.set(c + ev, v + 1); const x = r.render(c, ev, v % 3), o = Math.round(at * SR), g = G * (.93 + rnd() * .12); for (let i = 0; i < x.length && o + i < out.length; i++) out[o + i] += x[i] * g; end = Math.max(end, o + x.length); };
  const codes = [...text].map(c => (c === ' ' ? 'Space' : 'Key' + c.toUpperCase())); codes.push('Backspace', 'Enter');
  for (const c of codes) { add(c, 'press', t); add(c, 'release', t + .085 + rnd() * .04); t += .13 + rnd() * .08 + (c === 'Space' ? .05 : 0); }
  return out.slice(0, Math.min(out.length, end + SR * .1));
}
const save = (n: string, ...p: Float32Array[]) => { const gap = SR * .7, x = new Float32Array(p.reduce((a, b) => a + b.length, 0) + gap * (p.length - 1)); let o = 0; for (const q of p) { x.set(q, o); o += q.length + gap; } let k = 0; for (const v of x) k = Math.max(k, Math.abs(v)); wav(new URL(n + '.wav', dir), x); console.log(n.padEnd(46), (x.length / SR).toFixed(1) + ' s', 'peak', k.toFixed(2)); };
PRESETS.forEach((p, i) => save(`${i + 1}-starter-${p.name.toLowerCase()}`, type(p.build)));
const alu = B({ case: 'alu', plate: 'alu', mount: 'gasket', capMat: 'pbt', profile: 'cherry', thick: 'thick', stabs: 'tuned', lube: '1' }), pair = (n: string, b: Build, o: Partial<Build>) => save(n, type(b), type({ ...b, ...o }));
pair('pair-01-case-foam-none-then-poron', B({ lube: '1', stabs: 'tuned' }), { caseFoam: 'poron' });
pair('pair-02-plate-polycarbonate-then-brass', { ...alu, plate: 'pc' }, { plate: 'brass' });
pair('pair-03-tape-none-then-3-layers', alu, { tape: '3' });
pair('pair-04-caps-thin-abs-then-thick-pbt', { ...alu, switch: 'mxblack', capMat: 'abs', thick: 'thin' }, { capMat: 'pbt', thick: 'thick' });
pair('pair-05-switch-dry-then-lubed', B({ case: 'alu', mount: 'gasket', plate: 'alu', stabs: 'tuned' }), { lube: '1' });
pair('pair-06-stabilizers-rattly-then-tuned', { ...alu, stabs: 'rattly' }, { stabs: 'tuned' });
pair('pair-07-case-aluminum-then-polycarbonate', alu, { case: 'pc' });
pair('pair-08-mx-red-then-silent-red', { ...alu, switch: 'mxred' }, { switch: 'silentred' });
pair('pair-09-mx-brown-recorded-then-holy-panda-modeled', { ...alu, switch: 'mxbrown' }, { switch: 'holypanda' });
pair('pair-10-mx-blue-recorded-then-box-jade-modeled', { ...alu, switch: 'mxblue' }, { switch: 'boxjade' });
for (const id of ['silentred', 'holypanda', 'boxjade', 'mxblack']) { const s = SWITCH_BY_ID.get(id); if (!s) throw new Error('unknown switch ' + id); console.log(s.name, isRecorded(s) ? 'recorded' : 'modeled from ' + closest(s).name); }
