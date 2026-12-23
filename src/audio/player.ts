import { BankLoader } from './bank.ts';
import { Renderer, SR } from './render.ts';
import { KEY_BY_CODE, LAYOUT } from '../data/layout.ts';
import type { Build } from '../build.ts';
import type { Out } from './worker.ts';
import type { Ev } from './model.ts';

const VARIANTS = 3, VOICES = 40;
interface Slot { job: number; left: number; live: Map<string, AudioBuffer>; old: Map<string, AudioBuffer> }

/** Plays prepared clips. A key press only starts a finished buffer, so its cost does not depend on the build. */
export class Player {
  ctx: AudioContext; active = 0; // which build is being typed on
  onstate: (s: 'loading' | 'ready' | 'error', detail?: string) => void = () => {};
  readonly stats = { count: 0, handler: [] as number[] };
  private out: GainNode; private workers = Array.from({ length: (navigator.hardwareConcurrency || 4) >= 4 ? 2 : 1 }, () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
  private loader: BankLoader; private sent = new Set<string>(); private job = 0; private turn = new Map<string, number>(); private voices = new Set<AudioBufferSourceNode>();
  private slots: Slot[] = [0, 1].map(() => ({ job: -1, left: 0, live: new Map(), old: new Map() }));
  private waiting = new Map<number, () => void>(); private recent: string[] = ['KeyF', 'KeyD', 'KeyK', 'Space'];

  constructor(base: string) {
    this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: SR });
    this.out = this.ctx.createGain(); this.out.gain.value = 1;
    // straight line up to 0.8, then bends: only touched when many loud keys land together
    const shape = this.ctx.createWaveShaper(), n = 4097, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 4, a = Math.abs(x); curve[i] = Math.sign(x) * (a < .8 ? a : .8 + .18 * Math.tanh((a - .8) / .18)); }
    shape.curve = curve; const pre = this.ctx.createGain(); pre.gain.value = .25;
    this.out.connect(pre).connect(shape).connect(this.ctx.destination);
    this.loader = new BankLoader(async f => { const r = await fetch(`${base}audio/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); },
      async b => { const a = await new OfflineAudioContext(1, 1, SR).decodeAudioData(b); return a.getChannelData(0).slice(); });
    for (const w of this.workers) { w.onmessage = (e: MessageEvent<Out>) => this.receive(e.data); w.onerror = e => this.onstate('error', e.message); }
  }
  set volume(v: number) { this.out.gain.setTargetAtTime(v, this.ctx.currentTime, .01); }

  /** Prepare a build in a slot. The previous sounds stay playable until each new one is ready. */
  async prepare(build: Build, slot: number): Promise<void> {
    const job = ++this.job, s = this.slots[slot]; s.job = job; if (slot === this.active) this.onstate('loading');
    const sets = Renderer.setsFor(build);
    for (const [k, v] of s.live) s.old.set(k, v); s.live = new Map();
    try { await this.loader.load(sets); } catch (e) { if (s.job === job) this.onstate('error', 'Could not load the recordings. Check your connection and pick the switch again.'); throw e; }
    if (s.job !== job) return;
    for (const n of sets) if (!this.sent.has(n)) { this.sent.add(n); const c = this.loader.bank.get(n)!; for (const w of this.workers) w.postMessage({ type: 'set', name: n, pcm: c.pcm, keys: c.keys }); }
    const done = new Promise<void>(ok => this.waiting.set(job, ok));
    s.left = this.workers.length; this.workers.forEach((w, part) => w.postMessage({ type: 'render', job, slot, build, first: this.recent, part, parts: this.workers.length }));
    return done;
  }
  private receive(m: Out) {
    const s = this.slots[m.slot]; if (m.job !== s.job) { this.waiting.delete(m.job); return; }
    if ('error' in m) { this.onstate('error', m.error); return; }
    for (const [id, pcm] of m.clips) { const b = this.ctx.createBuffer(1, pcm.length, SR); b.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0); s.live.set(id, b); }
    if (m.done && !--s.left) { s.old.clear(); this.waiting.get(m.job)?.(); this.waiting.delete(m.job); if (m.slot === this.active) this.onstate('ready'); }
  }
  /** Are the current build's own sounds ready for these keys? */
  ready(codes: string[], slot = this.active) { return codes.every(c => this.slots[slot].live.has(`${c}/press/0`) && this.slots[slot].live.has(`${c}/release/0`)); }
  /** Browsers keep audio off until the first click, tap or key. */
  wake() { if (this.ctx.state !== 'running') void this.ctx.resume(); }

  play(code: string, ev: Ev, when = 0, slot = this.active, stamp = 0): boolean {
    const s = this.slots[slot], id = `${code}/${ev}`, t = (this.turn.get(id) ?? -1) + 1;
    this.turn.set(id, t);
    // never the same take twice in a row
    let b: AudioBuffer | undefined; for (let i = 0; i < VARIANTS && !b; i++) b = s.live.get(`${id}/${(t + i) % VARIANTS}`);
    b ??= s.old.get(`${id}/${t % VARIANTS}`); if (!b) return false;
    if (ev === 'press' && !this.recent.includes(code)) { this.recent.unshift(code); this.recent.length = Math.min(this.recent.length, 10); }
    if (this.voices.size >= VOICES) { const v = this.voices.values().next().value!; v.stop(); this.voices.delete(v); }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner(), k = KEY_BY_CODE.get(code)!;
    src.buffer = b; src.playbackRate.value = 1 + (Math.random() - .5) * .014; g.gain.value = .93 + Math.random() * .12;
    p.pan.value = (k.x / LAYOUT.cols - .5) * .45;
    src.connect(g).connect(p).connect(this.out); src.onended = () => { this.voices.delete(src); p.disconnect(); };
    src.start(when); this.voices.add(src);
    if (stamp) { this.stats.count++; this.stats.handler.push(performance.now() - stamp); if (this.stats.handler.length > 400) this.stats.handler.shift(); }
    return true;
  }
  stopAll() { for (const v of this.voices) v.stop(); this.voices.clear(); }
  /** Key event to sound leaving the app, in ms: time to handle the event plus the browser's audio buffer. */
  latency() { const h = [...this.stats.handler].sort((a, b) => a - b); return { handler: h[h.length >> 1] ?? 0, buffer: this.ctx.baseLatency * 1000, device: (this.ctx.outputLatency || 0) * 1000 }; }
}
