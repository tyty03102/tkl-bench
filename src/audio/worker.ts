/// <reference lib="webworker" />
import { Renderer, type Bank } from './render.ts';
import { LAYOUT } from '../data/layout.ts';
import type { Build } from '../build.ts';
import type { Ev } from './model.ts';

export const VARIANTS = 3;
type In = { type: 'set'; name: string; pcm: Float32Array; keys: Record<string, number[]> } | { type: 'render'; job: number; slot: number; build: Build; first: string[]; part: number; parts: number };
export type Out = { job: number; slot: number; clips: [id: string, pcm: Float32Array][]; done: boolean } | { job: number; slot: number; error: string };

const bank: Bank = new Map(), cache = new Map<string, any>();
const queue = new Map<number, { job: number; slot: number; r: Renderer; n: number; todo: [string, Ev, number][] }>();
const chan = new MessageChannel(); let ticking = false; // yields between batches so a newer build can cut in
chan.port1.onmessage = step;

// letters and the space bar first: they are what people hit straight after a change
const rank = (code: string) => (/^Key|Space/.test(code) ? 0 : /Enter|Backspace|Shift|Comma|Period/.test(code) ? 1 : 2);
self.onmessage = (e: MessageEvent<In>) => {
  const m = e.data;
  if (m.type === 'set') { bank.set(m.name, { pcm: m.pcm, keys: m.keys }); return; }
  try {
    const need = Renderer.setsFor(m.build), other = [...queue.values()].filter(q => q.slot !== m.slot).flatMap(q => Renderer.setsFor(q.r.b));
    if (cache.size > 380) for (const k of cache.keys()) if (![...need, ...other].includes(k.slice(0, k.indexOf(':')))) cache.delete(k);
    const r = new Renderer(m.build, bank, cache), todo: [string, Ev, number][] = [];
    const keys = [...LAYOUT.keys].sort((a, b) => (rank(a.code) - +m.first.includes(a.code) * 3) - (rank(b.code) - +m.first.includes(b.code) * 3));
    for (let v = 0; v < VARIANTS; v++) for (const k of keys) todo.push([k.code, 'press', v], [k.code, 'release', v]);
    queue.set(m.slot, { job: m.job, slot: m.slot, r, n: 0, todo: todo.filter((_, i) => (i >> 1) % m.parts === m.part) });
    if (!ticking) { ticking = true; chan.port2.postMessage(0); }
  } catch (err) { self.postMessage({ job: m.job, slot: m.slot, error: String(err) } satisfies Out); }
};
function step() {
  const q = [...queue.values()].sort((a, b) => a.n - b.n || b.job - a.job)[0]; // two builds: the one that has least so far, newest first
  if (!q) { ticking = false; return; }
  const clips: [string, Float32Array][] = [], t = performance.now();
  try { while (q.todo.length && performance.now() - t < 14) { const [c, ev, v] = q.todo.shift()!; q.n++; clips.push([`${c}/${ev}/${v}`, q.r.render(c, ev, v)]); } }
  catch (err) { queue.delete(q.slot); self.postMessage({ job: q.job, slot: q.slot, error: String(err) } satisfies Out); chan.port2.postMessage(0); return; }
  if (!q.todo.length) queue.delete(q.slot);
  self.postMessage({ job: q.job, slot: q.slot, clips, done: !q.todo.length } satisfies Out, clips.map(c => c[1].buffer));
  chan.port2.postMessage(0);
}
