import { readFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { FLACDecoder } from '@wasm-audio-decoders/flac';
import { BankLoader } from '../src/audio/bank.ts';
import { SETS } from '../src/audio/model.ts';
import { SR } from '../src/audio/render.ts';

const root = new URL('../public/audio/', import.meta.url);
export async function loadBank(sets = Object.keys(SETS)) {
  const l = new BankLoader(async n => { const b = await readFile(new URL(n, root)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; },
    async b => { const d = new FLACDecoder(); await d.ready; const r = await d.decodeFile(new Uint8Array(b)); d.free(); return Float32Array.from(r.channelData[0]); });
  await l.load(sets); return l.bank;
}
export function wav(path: string | URL, x: Float32Array) {
  const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  writeFileSync(path, b);
}
/** Power in [lo, hi) Hz over a window that starts at the clip's loudest point. Plain DFT on a zero-padded FFT. */
export function spectrum(x: Float32Array, from = 0, len = x.length): Float64Array {
  const N = 8192, re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < Math.min(len, N, x.length - from); i++) re[i] = x[from + i];
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
  for (let s = 2; s <= N; s <<= 1) { const a = -2 * Math.PI / s, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < N; i += s) { let cr = 1, ci = 0; for (let j = 0; j < s / 2; j++) { const p = i + j, q = p + s / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const c = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = c; } } }
  const p = new Float64Array(N / 2); for (let i = 0; i < p.length; i++) p[i] = re[i] ** 2 + im[i] ** 2; return p;
}
export const band = (p: Float64Array, lo: number, hi: number) => { let e = 0; for (let i = Math.ceil(lo * 8192 / SR); i < hi * 8192 / SR; i++) e += p[i]; return e; };
export const dB = (e: number) => 10 * Math.log10(e + 1e-20);
export function bandpass(x: Float32Array, lo: number, hi: number): Float32Array { // two one-pass RBJ sections each way
  let y = Float32Array.from(x);
  for (const [f, t] of [[lo, 'h'], [lo, 'h'], [hi, 'l'], [hi, 'l']] as const) {
    const w = 2 * Math.PI * f / SR, c = Math.cos(w), a = Math.sin(w) / Math.SQRT2, a0 = 1 + a, k = t === 'l' ? (1 - c) / 2 : (1 + c) / 2, b1 = t === 'l' ? 1 - c : -(1 + c);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const o = new Float32Array(y.length);
    for (let i = 0; i < y.length; i++) { const v = (k * y[i] + b1 * x1 + k * x2 + 2 * c * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = y[i]; y2 = y1; y1 = v; o[i] = v; } y = o;
  }
  return y;
}
/** Milliseconds from the loudest moment until the band has fallen by `drop` dB and stays there. */
export function decayMs(x: Float32Array, lo: number, hi: number, drop = 20): number {
  const y = bandpass(x, lo, hi), w = 96, e: number[] = []; for (let i = 0; i + w < y.length; i += 48) { let s = 0; for (let j = 0; j < w * 2 && i + j < y.length; j++) s += y[i + j] ** 2; e.push(dB(s)); }
  const pk = Math.max(...e), at = e.indexOf(pk); let last = at; for (let i = at; i < e.length; i++) if (e[i] > pk - drop) last = i; return last - at + 1;
}
export const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
export const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
