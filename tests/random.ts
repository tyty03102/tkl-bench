/** Random builds: no silence, clipping, bad numbers or loudness jumps. usage: random.ts <shard> <shards> <builds> */
import { loadBank, mean } from './lib.ts';
import { Renderer, loudness } from '../src/audio/render.ts';
import { FIELDS, randomBuild, encode, decode, type Build } from '../src/build.ts';
import { SWITCH_BY_ID } from '../src/data/switches.ts';
import { LAYOUT } from '../src/data/layout.ts';
const [sh = 0, of = 1, total = 400] = process.argv.slice(2).map(Number);
let a = 1234 + sh * 999; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; };
const bank = await loadBank(), n = Math.ceil(total / of), errs: string[] = [], lev: number[] = [], jumps: number[] = [], keyJump: number[] = [], silent: number[] = []; let pk = 0, clips = 0, worst = '';
for (let i = 0; i < n; i++) {
  const b = randomBuild(rnd), id = encode(b);
  if (JSON.stringify(decode(id)) !== JSON.stringify(b)) errs.push('share code changed: ' + id);
  try {
    const r = new Renderer(b, bank), one = (r: Renderer, k: string, ev: 'press' | 'release', v: number) => {
      const y = r.render(k, ev, v); clips++; let p = 0; for (const x of y) { if (!Number.isFinite(x)) { errs.push(`bad number ${id} ${k}`); break; } p = Math.max(p, Math.abs(x)); }
      if (p > pk) { pk = p; worst = id; } if (p > .51) errs.push(`peak ${p} ${id} ${k} ${ev}`); if (p < .002) errs.push(`silent ${p} ${id} ${k} ${ev}`); if (Math.abs(y[y.length - 1]) > .002) errs.push(`cut off ${id} ${k}`);
      return loudness(y);
    };
    const ks = ['Space', 'Enter', 'ShiftLeft', 'Backspace', ...Array.from({ length: 8 }, () => LAYOUT.keys[Math.floor(rnd() * 87)].code)];
    const l = ks.map((k, j) => { one(r, k, 'release', j % 4); return one(r, k, 'press', j % 4); }), m = mean(l); lev.push(m); keyJump.push(Math.max(...l) - Math.min(...l));
    // change one part, as a user would, and see how far the loudness moves
    const f = FIELDS[Math.floor(rnd() * FIELDS.length)], c: Build = { ...b, [f.key]: f.options[Math.floor(rnd() * f.options.length)].id };
    const r2 = new Renderer(c, bank), quiet = (x: Build) => SWITCH_BY_ID.get(x.switch)!.silent; (quiet(b) === quiet(c) ? jumps : silent).push(Math.abs(mean(ks.slice(4).map((k, j) => loudness(r2.render(k, 'press', j % 4)))) - mean(ks.slice(4).map((k, j) => loudness(r.render(k, 'press', j % 4))))));
  } catch (e) { errs.push(`${id}: ${(e as Error).message}`); }
}
console.log(`shard ${sh}: ${n} builds, ${clips} clips, errors ${errs.length}, highest peak ${pk.toFixed(2)}, build loudness ${Math.min(...lev).toFixed(1)}..${Math.max(...lev).toFixed(1)} dB, one-part change moves loudness by ${mean(jumps).toFixed(1)} dB on average, ${Math.max(...jumps).toFixed(1)} at most (to or from a silent switch: ${Math.max(0, ...silent).toFixed(1)}), widest spread inside a build ${Math.max(...keyJump).toFixed(1)} dB`);
errs.slice(0, 5).forEach(e => console.log('  ', e)); if (errs.length) process.exitCode = 1;
