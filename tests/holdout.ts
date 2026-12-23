/**
 * Accuracy of modeled switches. For each recorded switch: hide its recording, model it from the closest
 * remaining one with the same code the app uses, then compare with the real recording.
 * "unmodeled" is the stand-in recording with no switch model applied, so the gain from modeling is visible.
 * The last lines show how far apart two real recordings of the same switch are.
 */
import { readFile } from 'node:fs/promises';
import { FLACDecoder } from '@wasm-audio-decoders/flac';
import { loadBank, spectrum, band, dB, decayMs, median } from './lib.ts';
import { Renderer, type Bank } from '../src/audio/render.ts';
import { closest } from '../src/audio/model.ts';
import { SWITCHES, SWITCH_BY_ID } from '../src/data/switches.ts';
import { STOCK, type Build } from '../src/build.ts';

const keys = 'QWERTYUIOPASDFGHJKLZXCVBNM'.split('').map(c => 'Key' + c);
const THIRDS = Array.from({ length: 18 }, (_, i) => 280 * 2 ** (i / 3));
export interface M { pitch: number; bright: number; decay: number; spec: number[] }
/** pitch: centre of the spectrum on a log scale (Hz). bright: share above 4 kHz (dB). decay: ms until 20 dB down. */
export function measure(xs: Float32Array[]): M {
  const a = xs.map(x => {
    const s = spectrum(x, 0, 2600), t = THIRDS.map(f => band(s, f * 2 ** (-1 / 6), f * 2 ** (1 / 6))), tot = t.reduce((p, q) => p + q, 0);
    return { pitch: Math.exp(t.reduce((p, e, i) => p + e * Math.log(THIRDS[i]), 0) / tot), bright: dB(band(s, 4000, 16000) / band(s, 280, 16000)), decay: decayMs(x, 280, 14000), spec: t.map(e => dB(e / tot)) };
  });
  return { pitch: median(a.map(m => m.pitch)), bright: median(a.map(m => m.bright)), decay: median(a.map(m => m.decay)), spec: THIRDS.map((_, i) => median(a.map(m => m.spec[i]))) };
}
const st = (a: number, b: number) => 12 * Math.log2(a / b);
const specErr = (a: M, b: M) => Math.sqrt(a.spec.reduce((s, x, i) => s + (Math.max(x, -30) - Math.max(b.spec[i], -30)) ** 2, 0) / a.spec.length);

export async function holdout(bank: Bank, log = true) {
  const rows: any[] = [];
  for (const s of SWITCHES.filter(x => x.set)) {
    const near = closest(s, [s.id]);
    for (const ev of ['press', 'release'] as const) {
      const b: Build = { ...STOCK, switch: s.id, capMat: 'abs', stabs: 'tuned' };
      const real = new Renderer(b, bank, undefined, s), model = new Renderer(b, bank, undefined, near), plain = new Renderer({ ...b, switch: near.id }, bank, undefined, near);
      const R = measure(keys.map(k => real.dry(k, ev))), X = measure(keys.map(k => model.dry(k, ev))), U = measure(keys.map(k => plain.dry(k, ev)));
      const rb = measure(keys.slice(0, 13).map(k => real.render(k, ev))), xb = measure(keys.slice(0, 13).map(k => model.render(k, ev)));
      rows.push({ id: s.id, name: s.name, from: near.name, ev, real: R, model: X, dPitch: st(X.pitch, R.pitch), dBright: X.bright - R.bright, dDecay: X.decay - R.decay, spec: specErr(X, R), uPitch: st(U.pitch, R.pitch), uBright: U.bright - R.bright, uDecay: U.decay - R.decay, uSpec: specErr(U, R), bPitch: st(xb.pitch, rb.pitch), bBright: xb.bright - rb.bright, bDecay: xb.decay - rb.decay, bSpec: specErr(xb, rb) });
    }
  }
  if (log) {
    console.log('switch (hidden)          modeled from            event    pitch real>model Hz (st)   brightness dB       decay ms        spectrum err dB (unmodeled) | on a full board: st, dB, ms, dB');
    for (const r of rows) console.log(`${r.name.padEnd(25)}${r.from.padEnd(24)}${r.ev.padEnd(8)}${r.real.pitch.toFixed(0).padStart(6)} > ${r.model.pitch.toFixed(0).padEnd(5)}(${r.dPitch.toFixed(1).padStart(5)})  ${r.real.bright.toFixed(1).padStart(6)} > ${r.model.bright.toFixed(1).padStart(5)} (${r.dBright.toFixed(1).padStart(5)})  ${r.real.decay.toFixed(0).padStart(3)} > ${r.model.decay.toFixed(0).padEnd(3)}(${r.dDecay.toFixed(0).padStart(3)})   ${r.spec.toFixed(1)} (${r.uSpec.toFixed(1)}) | ${r.bPitch.toFixed(1)}, ${r.bBright.toFixed(1)}, ${r.bDecay.toFixed(0)}, ${r.bSpec.toFixed(1)}`);
    const A = (k: 'dPitch' | 'dBright' | 'dDecay' | 'spec' | 'uPitch' | 'uBright' | 'uDecay' | 'uSpec' | 'bPitch' | 'bBright' | 'bDecay' | 'bSpec', f = (_: any) => true) => median(rows.filter(f).map(r => Math.abs(r[k]))).toFixed(1);
    console.log(`median error, modeled:    pitch ${A('dPitch')} st, brightness ${A('dBright')} dB, decay ${A('dDecay')} ms, spectrum ${A('spec')} dB`);
    console.log(`median error, unmodeled:  pitch ${A('uPitch')} st, brightness ${A('uBright')} dB, decay ${A('uDecay')} ms, spectrum ${A('uSpec')} dB`);
    console.log(`median error, full board: pitch ${A('bPitch')} st, brightness ${A('bBright')} dB, decay ${A('bDecay')} ms, spectrum ${A('bSpec')} dB`);
  }
  return rows;
}
export async function second(bank: Bank) {
  for (const [file, set, name] of [['mx-red-corsair', 'mx-red-abs', 'MX Red'], ['mx-black-leopold', 'mx-black-pbt', 'MX Black']]) {
    const f = await readFile(new URL(`fixtures/${file}.flac`, import.meta.url)), d = new FLACDecoder(); await d.ready;
    const x = Float32Array.from((await d.decodeFile(new Uint8Array(f))).channelData[0]); d.free();
    const other = Array.from({ length: x.length / 3260 | 0 }, (_, i) => x.subarray(i * 3260 + 40, (i + 1) * 3260)), s = bank.get(set)!;
    const a = measure(keys.filter(k => s.keys[k]).map(k => { const c = s.keys[k]; return s.pcm.slice(c[0] + c[2] - 20, c[0] + Math.min(c[1], c[2] + 3200)); })), b = measure(other);
    console.log(`two real recordings of ${name}: pitch ${a.pitch.toFixed(0)} vs ${b.pitch.toFixed(0)} Hz (${st(b.pitch, a.pitch).toFixed(1)} st), brightness ${(b.bright - a.bright).toFixed(1)} dB, decay ${(b.decay - a.decay).toFixed(0)} ms, spectrum ${specErr(a, b).toFixed(1)} dB apart`);
  }
}
if (process.argv[1].endsWith('holdout.ts')) { const bank = await loadBank(); await holdout(bank); await second(bank); void SWITCH_BY_ID; }
