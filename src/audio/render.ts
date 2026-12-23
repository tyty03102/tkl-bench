/** Renders one keystroke: recorded clip in, clip for this build out. Pure code: same in the worker and in the tests. */
import { EDGES, NB, CENTERS, board, boardModes, voice, bigKey, setFor, SETS, type Ev, type Voice } from './model.ts';
import { SWITCH_BY_ID, type Switch } from '../data/switches.ts';
import { LAYOUT, KEY_BY_CODE, type Key } from '../data/layout.ts';
import type { Build } from '../build.ts';

export const SR = 48000;
export interface ClipSet { pcm: Float32Array; keys: Record<string, number[]> } // [start, len, hit] for press then return
export type Bank = Map<string, ClipSet>;

const ms = (x: number) => Math.round(x * SR / 1000);
const db = (x: number) => 10 ** (x / 20);
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- splitting a clip into bands

const LP = EDGES.map(fc => { // 2nd-order Butterworth lowpass, run forwards then backwards so nothing shifts in time
  const w = Math.tan(Math.PI * fc / SR), q = Math.SQRT2, n = 1 / (1 + q * w + w * w);
  return [w * w * n, 2 * (w * w - 1) * n, (1 - q * w + w * w) * n];
});
function lowpass(x: Float32Array, [b0, a1, a2]: number[]): Float32Array {
  const n = x.length, y = new Float32Array(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) { const v = b0 * (x[i] + 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  x1 = x2 = y1 = y2 = 0;
  for (let i = n - 1; i >= 0; i--) { const s = y[i], v = b0 * (s + 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = s; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
/** Bands that add back up to exactly the input. */
export function split(x: Float32Array): Float32Array[] {
  const out: Float32Array[] = []; let prev: Float32Array | null = null;
  for (const c of LP) { const l = lowpass(x, c), d = new Float32Array(x.length); for (let i = 0; i < d.length; i++) d[i] = l[i] - (prev ? prev[i] : 0); out.push(d); prev = l; }
  const d = new Float32Array(x.length); for (let i = 0; i < d.length; i++) d[i] = x[i] - prev![i]; out.push(d);
  return out;
}

/** One peaking filter, in place. */
function peak(y: Float32Array, [f, q, gain]: [number, number, number]) {
  const A = 10 ** (gain / 40), w = 2 * Math.PI * f / SR, al = Math.sin(w) / (2 * q), n = 1 / (1 + al / A), b0 = (1 + al * A) * n, b1 = -2 * Math.cos(w) * n, b2 = (1 - al * A) * n, a2 = (1 - al / A) * n;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < y.length; i++) { const x = y[i], v = b0 * x + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = v; y[i] = v; }
}

// ---------------------------------------------------------------- choosing clips

const ROW_NEIGHBOURS = new Map<string, string[]>(LAYOUT.keys.map(k => [k.code,
  LAYOUT.keys.filter(o => o !== k && o.w === k.w && o.w === 1 && o.y === k.y).sort((a, b) => Math.abs(a.x - k.x) - Math.abs(b.x - k.x)).slice(0, 3).map(o => o.code)]));
/** Clips to alternate between for a key: its own first, then the nearest keys in its row. */
function pick(set: ClipSet, k: Key, variant: number): number[] | null {
  if (set.keys.v0) { // unlabelled strokes: spread them over the board
    if (k.w >= 2) return null;
    const ids = Object.keys(set.keys); return set.keys[ids[(k.i * 7 + variant * 11) % ids.length]];
  }
  const names = [k.code, ...ROW_NEIGHBOURS.get(k.code)!].filter(c => set.keys[c]);
  if (names.length) return set.keys[names[variant % names.length]];
  return set.keys.KeyG;
}

// ---------------------------------------------------------------- the renderer

interface Bands { travel: Float32Array | null; hit: Float32Array[]; lead: number }

export class Renderer {
  b: Build; bank: Bank; bd; v: Voice; gain = 1; ref = 0;
  fallback: Voice | null = null; // for the big keys of a set that only has letter-size keys
  private cache: Map<string, Bands>;
  constructor(b: Build, bank: Bank, cache = new Map<string, Bands>(), base?: Switch) {
    this.b = b; this.bank = bank; this.cache = cache;
    this.bd = board(b); this.v = voice(b, this.bd, base);
    if (!bank.has(this.v.set)) throw new Error(`recording ${this.v.set} is not loaded`);
    const fb = fallbackSet(this.v.set, b);
    if (fb) this.fallback = voice(b, this.bd, SWITCH_BY_ID.get(SETS[fb].switch)!);
    this.level();
  }
  static setsFor(b: Build): string[] {
    const s = voice(b, board(b)).set, f = fallbackSet(s, b); return f ? [s, f] : [s];
  }

  private bands(set: ClipSet, name: string, c: number[], ev: Ev, clicky: boolean): Bands {
    const o = ev === 'press' ? 0 : 3, id = `${name}:${c[o]}`;
    let r = this.cache.get(id);
    if (r) return r;
    const x = set.pcm.subarray(c[o], c[o] + c[o + 1]), hit = c[o + 2], lead = Math.min(hit, ms(1.4)), from = hit - lead;
    const body = Float32Array.from(x.subarray(from));
    for (let i = 0; i < Math.min(lead, body.length); i++) body[i] *= .5 - .5 * Math.cos(Math.PI * i / lead);
    // the loudest 9 ms before the hit is the stem sliding or going over the bump; bring it next to the hit
    let travel: Float32Array | null = null; const w = ms(9);
    if (!(clicky && ev === 'press') && from > ms(5)) {
      const n = Math.min(w, from); let best = 0, at = 0, e = 0;
      for (let i = 0; i < from; i++) { e += x[i] * x[i]; if (i >= n) e -= x[i - n] * x[i - n]; if (i >= n - 1 && e > best) { best = e; at = i - n + 1; } }
      travel = Float32Array.from(x.subarray(at, at + n));
      const fi = ms(.7), fo = ms(3.5);
      for (let i = 0; i < fi; i++) travel[i] *= i / fi;
      for (let i = 0; i < Math.min(fo, n); i++) travel[n - 1 - i] *= .5 - .5 * Math.cos(Math.PI * i / fo);
    }
    r = { travel, hit: split(body), lead };
    this.cache.set(id, r); return r;
  }

  private raw(k: Key, ev: Ev, variant: number, dry = false): Float32Array {
    let v = this.v, set = this.bank.get(v.set)!, clip = pick(set, k, variant);
    if (!clip && this.fallback) { v = this.fallback; set = this.bank.get(v.set)!; clip = pick(set, k, variant)!; }
    const r = rng(k.i * 7919 + variant * 104729 + (ev === 'press' ? 1 : 2)), g = () => r() + r() - 1; // seeded, so a build always sounds the same
    const clicky = v.base.type === 'clicky', { travel, hit, lead } = this.bands(set, v.set, clip!, ev, clicky);
    const odd = k.w >= 2 ? bigKey(v.set, k.code, ev) : null;
    const gains = odd ? v.gain[ev].map((g, i) => g + odd[i] * v.big - (i < 4 ? BOOM[ev][i] * v.calm : 0)) : v.gain[ev], tau = ev === 'press' ? v.tauMul : v.releaseTau;
    const at = Math.max(lead, ms((ev === 'press' ? v.hitMs : 4) * (1 + .12 * g())));
    const modes = dry ? [] : boardModes(this.b, this.bd, { ...k, x: k.x + g() * .12, y: k.y + g() * .12 }, ev);
    const n = Math.min(ms(ev === 'press' ? 230 : 190), Math.max(at - lead + hit[0].length, at + ms(modes.length ? 150 : 60)));
    const y = new Float32Array(n), off = at - lead;
    const speed = 1 + g() * .012; // each strike lands a hair differently
    const tiltV = g() * 1.1, levelV = g() * 1.1;
    for (let i = 0; i < NB; i++) {
      const x = hit[i], G = db(gains[i] + levelV + tiltV * Math.log2(CENTERS[i] / 1500) * .4 + g() * .7);
      // reference decay of a band is about 16 ms; the build shortens or lengthens it
      const T = .016 * (CENTERS[i] < 450 ? 1.5 : 1), late = db(v.late[ev][i] / ms(15)), slow = Math.exp((1 / T - 1 / (T * tau[i])) / SR), keep = slow < 1 ? v.tail : 0;
      let e = 1, l = G; const cap = G * 2.2, m = Math.min(x.length, n - off);
      for (let j = 0; j < m; j++) { const q = l * (keep + (1 - keep) * e); y[off + j] += x[j] * q; if (j > lead && q < cap) { e *= slow; l *= late; } }
    }
    for (const p of v.tone[ev]) peak(y, p);
    if (travel) {
      const G = db(v.travel - 2 + g() * 2), hiCut = db((gains[8] + gains[9]) / 2); let s = 0; // same top-end loss as the rest of the build
      const start = Math.max(0, at - ms(9)), m = Math.min(travel.length, n - start);
      for (let j = 0; j < m; j++) { s += .3 * (travel[j] - s); y[start + j] += G * (s + (travel[j] - s) * hiCut); }
    }
    if (v.clickBack && ev === 'release') { // click bars snap on the way up as well, as the stem reaches the top (timing measured on two real Box boards)
      const p = this.bands(set, v.set, clip!, 'press', true).hit, m = Math.min(ms(9), p[0].length); let top = 0, best = 0;
      for (let j = 0; j < m; j++) { let q = 0; for (let i = 7; i < NB; i++) q += p[i][j]; if (Math.abs(q) > best) { best = Math.abs(q); top = j; } }
      const start = Math.max(0, at + ms(2) - top);
      for (let i = 5; i < NB; i++) { const G = v.clickBack * db(v.gain.press[i]); for (let j = 0; j < Math.min(m, n - start); j++) y[start + j] += p[i][j] * G * (1 - j / m); }
    }
    if (v.synthClick && ev === 'press') { // a leaf or jacket snapping: a few very short, very high notes
      for (const [f0, a] of [[3300, .3], [5200, .45], [7600, .9], [9300, 1], [11800, .7]]) {
        const f = f0 * (1 + .04 * g()), w = 2 * Math.PI * f / SR, tau = ms(1.5 + r()), amp = .2 * v.synthClick * a * (1 + .2 * g());
        for (let j = 0; j < Math.min(n, ms(12)); j++) y[j] += amp * Math.sin(w * j) * Math.exp(-j / tau) * Math.min(1, j / 6);
      }
    }
    if (!dry) {
      for (const m of modes) { // each mode is a decaying sine, started by the landing
        const w = 2 * Math.PI * m.f * speed / SR, d = Math.exp(-1 / (m.tau * SR)), a1 = 2 * d * Math.cos(w), a2 = -d * d;
        const att = Math.exp(-1 / (.0007 * SR)); let s1 = 0, s2 = -m.a * Math.sin(w) / d * (1 + .1 * g()), ramp = 1;
        const end = Math.min(n, at + ms(m.tau * 7500));
        for (let j = at; j < end; j++) { const s = a1 * s1 + a2 * s2; s2 = s1; s1 = s; ramp *= att; y[j] += s * (1 - ramp); }
      }
      if (k.stab) this.stabs(y, at, ev, k, r);
    }
    const f = Math.min(ms(14), n >> 2); for (let j = 0; j < f; j++) y[n - 1 - j] *= .5 - .5 * Math.cos(Math.PI * j / f);
    return y;
  }

  /** Stabilizers: a loose wire ticks against its housing a few times just after the hit. */
  private stabs(y: Float32Array, at: number, ev: Ev, k: Key, r: () => number) {
    if (this.b.stabs === 'tuned') { // take the wire noise that is in the recording back down
      let s = 0; const a = 1 - Math.exp(-2 * Math.PI * 2600 / SR);
      for (let j = at + ms(4); j < y.length; j++) { s += a * (y[j] - s); const mix = Math.min(1, (j - at - ms(4)) / ms(3)) * .62; y[j] += (s - y[j]) * mix; }
      return;
    }
    const size = Math.min(1.35, .75 + k.w * .1), base = (ev === 'press' ? .135 : .1) * size, hits = 3 + Math.floor(r() * 3);
    let t = at + ms(1.5 + r() * 2);
    for (let h = 0; h < hits; h++) {
      const amp = base * (.45 + .75 * r()) * .8 ** h, notes = [2900, 4300, 5900, 7700].map(f => f * (1 + .1 * (r() - .5)));
      for (const f of notes) {
        const w = 2 * Math.PI * f / SR, tau = ms(1.1 + 1.6 * r()), g = amp * (3600 / f) ** .8, n = Math.min(y.length - t, ms(14));
        for (let j = 0; j < n; j++) y[t + j] += g * Math.sin(w * j) * Math.exp(-j / tau) * Math.min(1, j / 8);
      }
      t += ms(3 + r() * 7);
    }
  }

  /** One gain for the whole build: parts may change loudness a little, never by a jump. */
  private level() {
    const L = ['KeyA', 'KeyT', 'KeyJ', 'KeyC', 'KeyP', 'Digit5'].map(c => loudness(this.raw(KEY_BY_CODE.get(c)!, 'press', 0))).sort((a, b) => a - b);
    this.ref = (L[2] + L[3]) / 2;
    const target = -34 + Math.max(-9, Math.min(3, this.v.loud));
    this.gain = db(target - this.ref);
  }
  render(code: string, ev: Ev, variant = 0): Float32Array {
    const k = KEY_BY_CODE.get(code)!, y = this.raw(k, ev, variant); let g = this.gain;
    if (ev === 'press') { // a single key may stand out from the letters, within reason
      const over = loudness(y) - this.ref, lim = k.w >= 2 ? 4 : 2.5; g *= db(Math.max(-lim, Math.min(lim, over)) - over);
    }
    let pk = 0; for (let i = 0; i < y.length; i++) { y[i] *= g; const a = Math.abs(y[i]); if (a > pk) pk = a; }
    if (pk > CEIL) for (let i = 0; i < y.length; i++) { const a = Math.abs(y[i]); if (a > KNEE) y[i] = Math.sign(y[i]) * (KNEE + (CEIL - KNEE) * Math.tanh((a - KNEE) / (CEIL - KNEE))); }
    return y;
  }
  /** Switch and cap only, before the board is added. Used by the accuracy test. */
  dry(code: string, ev: Ev, variant = 0) { return this.raw(KEY_BY_CODE.get(code)!, ev, variant, true); }
}
const BOOM = { press: [5, 5, 5, 2], release: [8, 9, 9, 5] }; // dB: what foam and a soft mount take off the lowest four bands of a big key
const CEIL = .5, KNEE = .38;

function fallbackSet(set: string, b: Build): string | null { return set === 'mx-clear' ? setFor(SWITCH_BY_ID.get('mxbrown')!, b.capMat) : null; }

/** Loudness in dB over the first 100 ms, weighted roughly the way ears are (less bass, a bit more 2-5 kHz). */
export function loudness(y: Float32Array): number {
  let lp = 0, e = 0, h2 = 0; const a = 1 - Math.exp(-2 * Math.PI * 350 / SR), c = 1 - Math.exp(-2 * Math.PI * 9000 / SR), n = Math.min(y.length, ms(100));
  for (let i = 0; i < n; i++) { lp += a * (y[i] - lp); const h = y[i] - .82 * lp; h2 += c * (h - h2); e += h2 * h2; }
  return 10 * Math.log10(e / ms(100) + 1e-12);
}
export { NB };
