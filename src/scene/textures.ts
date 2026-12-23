/** All surface textures are drawn here at start-up; no image files are used. */
import * as T from 'three';
import { LAYOUT } from '../data/layout.ts';

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: false })!] as const; };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const cache = new Map<string, T.Texture>();
const memo = (id: string, make: () => T.Texture) => { let t = cache.get(id); if (!t) cache.set(id, t = make()); return t; };
const tex = (c: HTMLCanvasElement, repeat: [number, number] | null, color = true, channel = 0) => {
  const t = new T.CanvasTexture(c); if (color) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.channel = channel;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); } return t;
};

/** Fine grain for bump and roughness. */
export const grain = (size: number, repeat: number, contrast = 70, channel = 0) => memo(`g${size}/${repeat}/${contrast}/${channel}`, () => {
  const [c, g] = canvas(size, size), d = g.createImageData(size, size);
  for (let i = 0; i < d.data.length; i += 4) { const v = 150 + (rnd() - .5) * contrast * 2; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return tex(c, [repeat, repeat], false, channel);
});
/** Long horizontal scratches for brushed metal. */
export const brushed = () => memo('brush', () => {
  const [c, g] = canvas(1024, 512); g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 5200; i++) { const v = 105 + rnd() * 110 | 0; g.fillStyle = `rgba(${v},${v},${v},.32)`; g.fillRect(rnd() * 1300 - 280, rnd() * 512, 90 + rnd() * 460, .5 + rnd() * .9); }
  return tex(c, [.12, .16], false);
});
export const wood = (base: string, dark: string, scale: number, id: string, planks = 0) => memo('w' + id, () => {
  const [c, g] = canvas(2048, 1024); g.fillStyle = base; g.fillRect(0, 0, 2048, 1024);
  const col = new T.Color(dark), css = (a: number, k = 1) => `rgba(${col.r ** (1 / 2.2) * 255 * k | 0},${col.g ** (1 / 2.2) * 255 * k | 0},${col.b ** (1 / 2.2) * 255 * k | 0},${a})`;
  const bands = planks || 1, bh = 1024 / bands;
  for (let b = 0; b < bands; b++) {
    g.save(); g.beginPath(); g.rect(0, b * bh, 2048, bh); g.clip();
    g.fillStyle = css(rnd() * .16); g.fillRect(0, b * bh, 2048, bh);
    const p = rnd() * 9, q = rnd() * 9, amp = 10 + rnd() * 26;
    const wave = (x: number, y: number) => y + Math.sin(x / 610 + p + y / 190) * amp + Math.sin(x / 233 + q + y / 80) * amp * .28;
    for (let y = -40; y < bh + 40; y += 2.4 + rnd() * 6) { g.strokeStyle = css(.05 + rnd() * .2, .8 + rnd() * .4); g.lineWidth = .6 + rnd() * 2.6; g.beginPath(); for (let x = 0; x <= 2048; x += 48) { const Y = b * bh + wave(x, y); x ? g.lineTo(x, Y) : g.moveTo(x, Y); } g.stroke(); }
    for (let i = 0; i < 1500 / bands; i++) { const x = rnd() * 2048, y = rnd() * bh; g.strokeStyle = css(.12 + rnd() * .25, .6); g.lineWidth = .8; g.beginPath(); g.moveTo(x, b * bh + wave(x, y)); const L = 10 + rnd() * 46; g.lineTo(x + L, b * bh + wave(x + L, y)); g.stroke(); } // pores
    g.restore(); if (planks) { g.fillStyle = css(.55, .5); g.fillRect(0, b * bh, 2048, 1.5); }
  }
  return tex(c, [scale, scale]);
});
export const felt = (hex: string) => memo('f' + hex, () => {
  const [c, g] = canvas(512, 512); g.fillStyle = hex; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) for (let x = 0; x < 512; x += 3) { g.fillStyle = rnd() > .5 ? `rgba(255,255,255,${rnd() * .055})` : `rgba(0,0,0,${rnd() * .13})`; g.fillRect(x + (y / 3 % 2) * 1.5, y, 2.4, 2.4); }
  return tex(c, [.35, .35]);
});
export const carbon = () => memo('cf', () => {
  const [c, g] = canvas(128, 128);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const over = (x + y) % 4 < 2, gr = over ? g.createLinearGradient(x * 16, 0, x * 16 + 16, 0) : g.createLinearGradient(0, y * 16, 0, y * 16 + 16); gr.addColorStop(0, '#15171a'); gr.addColorStop(.5, over ? '#4a4f56' : '#2c3035'); gr.addColorStop(1, '#15171a'); g.fillStyle = gr; g.fillRect(x * 16, y * 16, 16, 16); }
  return tex(c, [2.2, 2.2]);
});
/** Circuit board: solder mask, traces, switch pads. Covers the board once. */
export const pcb = () => memo('pcb', () => {
  const S = 100, W = LAYOUT.cols * S, H = LAYOUT.rows * S, [c, g] = canvas(W, H); g.fillStyle = '#16302b'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#1f463f'; g.lineWidth = 3;
  for (let i = 0; i < 150; i++) { let x = rnd() * W, y = rnd() * H; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 3; j++) { const l = 40 + rnd() * 240, d = rnd() > .5 ? 1 : -1; if (j % 2) { x += l * .3 * d; y += l * .3; } else x += l * d; g.lineTo(x, y); } g.stroke(); }
  const dot = (x: number, y: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  for (const k of LAYOUT.keys) {
    const x = k.x * S, y = k.y * S; g.strokeStyle = 'rgba(214,226,220,.55)'; g.lineWidth = 1.6; g.strokeRect(x - 36, y - 36, 72, 72);
    dot(x, y, 10.5, '#0b1311'); dot(x - 26.7, y, 5, '#0b1311'); dot(x + 26.7, y, 5, '#0b1311');
    for (const [a, b] of [[-20, -13.4], [13.4, -26.7]]) { dot(x + a, y + b, 7.5, '#c7a462'); dot(x + a, y + b, 3.6, '#0b1311'); }
    g.fillStyle = '#0c0d0e'; g.fillRect(x + 16, y + 20, 15, 8); g.fillStyle = '#b9bcbd'; g.fillRect(x + 12, y + 21, 4, 6); g.fillRect(x + 31, y + 21, 4, 6);
  }
  return tex(c, null);
});

const SHIFTED: Record<string, string> = { '`': '~', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%', '6': '^', '7': '&', '8': '*', '9': '(', '0': ')', '-': '_', '=': '+', '[': '{', ']': '}', '\\': '|', ';': ':', "'": '"', ',': '<', '.': '>', '/': '?' };
export interface CapColors { base: string; mod: string; accent: string; ink: string }
/** One picture of the whole keyboard; every keycap looks up its own patch. */
export function legends(col: CapColors, topShare: number): T.CanvasTexture {
  const S = 176, [c, g] = canvas(LAYOUT.cols * S, LAYOUT.rows * S);
  const lum = (h: string) => { const x = new T.Color(h); return x.r * .3 + x.g * .6 + x.b * .1; };
  g.textBaseline = 'middle'; g.lineCap = 'round';
  for (const k of LAYOUT.keys) {
    const accent = k.code === 'Escape' || k.code === 'Enter', alpha = /^(Key|Digit|Space$|Comma|Period|Slash|Semicolon|Quote|Bracket|Minus|Equal|Backquote|Backslash|F[5-8]$)/.test(k.code);
    const bg = accent ? col.accent : alpha ? col.base : col.mod, ink = lum(bg) > .22 ? (lum(col.ink) < .2 ? col.ink : '#22262a') : '#e9e9e4';
    g.fillStyle = bg; g.fillRect((k.x - k.w / 2) * S, (k.y - .5) * S, k.w * S, S); g.fillStyle = ink;
    const x0 = (k.x - k.w / 2 + (1 - topShare) / 2 + .1) * S, y0 = (k.y - topShare / 2 + .02) * S, h = topShare * S;
    if (k.letter) { g.font = `600 ${S * .27}px Barlow`; g.fillText(k.label, x0, y0 + h * .28); }
    else if (SHIFTED[k.label]) { g.font = `600 ${S * .185}px Barlow`; g.fillText(SHIFTED[k.label], x0, y0 + h * .2); g.fillText(k.label, x0, y0 + h * .62); }
    else if (/^Arrow/.test(k.code)) { const cx = k.x * S, cy = (k.y - .04) * S, r = S * .085, a = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[k.code]! * Math.PI / 2; g.save(); g.translate(cx, cy); g.rotate(a); g.beginPath(); g.moveTo(0, -r); g.lineTo(r, r * .8); g.lineTo(-r, r * .8); g.fill(); g.restore(); }
    else if (k.label) { g.font = `600 ${S * .15}px Barlow`; g.fillText(k.label, x0, y0 + h * .26, (k.w - (1 - topShare) - .14) * S); }
  }
  const t = tex(c, null); t.anisotropy = 12; return t;
}
