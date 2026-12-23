import './style.css';
import { price, total, usd, PCB } from './data/prices.ts';
import { BoardView, type Layer } from './scene/board.ts';
import { Player } from './audio/player.ts';
import { closest, isRecorded, fullness } from './audio/model.ts';
import { FIELD, PRESETS, STOCK, decode, encode, find, type Build, type Field } from './build.ts';
import * as P from './data/parts.ts';
import { SWITCHES, SWITCH_BY_ID, PLASTIC_NAME, switchKind, type Switch } from './data/switches.ts';
import { KEY_BY_CODE } from './data/layout.ts';

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!;
const h = (tag: string, attrs: Record<string, any> = {}, ...kids: (Node | string)[]) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) k === 'onclick' ? e.addEventListener('click', v) : k === 'style' ? e.setAttribute('style', v) : k.startsWith('aria-') ? e.setAttribute(k, String(v)) : v === true ? e.setAttribute(k, '') : v !== false && v != null && e.setAttribute(k, String(v)); e.append(...kids); return e; };
const esc = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#999');
const store = { get<T>(k: string, d: T): T { try { return JSON.parse(localStorage.getItem('tkl-bench:' + k) ?? '') as T; } catch { return d; } }, set(k: string, v: unknown) { try { localStorage.setItem('tkl-bench:' + k, JSON.stringify(v)); return true; } catch { return false; } } };

// ---------------------------------------------------------------- state

interface Named { name: string; build: Build }
const slots: [Named, Named | null] = [{ name: PRESETS[0].name, build: { ...PRESETS[0].build } }, null];
let cur = 0, layer: Layer | null = null, filter = 'all', touched = false;
const active = () => slots[cur]!;
const player = new Player(import.meta.env.BASE_URL), view = new BoardView($('#stage'));

const LAYERS: { id: Layer; name: string; fields: Field[]; now: (b: Build) => string; color: (b: Build) => string }[] = [
  { id: 'keycaps', name: 'Keycaps', fields: ['profile', 'capMat', 'thick', 'capColor'], now: b => `${o('profile', b)}, ${o('thick', b).toLowerCase()} ${o('capMat', b)}`, color: b => find(P.CAP_COLORS, b.capColor).base },
  { id: 'switches', name: 'Switches', fields: ['lube', 'films', 'switch'], now: b => `${o('switch', b)}${b.lube === '1' ? ', lubed' : ''}${b.films === '1' ? ', filmed' : ''}`, color: b => SWITCH_BY_ID.get(b.switch)!.colors[2] },
  { id: 'stabs', name: 'Stabilizers', fields: ['stabs'], now: b => o('stabs', b), color: () => '#d8b56a' },
  { id: 'plate', name: 'Plate and mount', fields: ['plate', 'mount'], now: b => `${o('plate', b)}, ${o('mount', b).toLowerCase()}`, color: b => find(P.PLATES, b.plate).color },
  { id: 'plateFoam', name: 'Plate foam', fields: ['plateFoam'], now: b => o('plateFoam', b), color: b => find(P.PLATE_FOAMS, b.plateFoam).color },
  { id: 'peFoam', name: 'PE foam and pads', fields: ['peFoam', 'pads'], now: b => [o('peFoam', b), o('pads', b)].filter(x => x !== 'None').join(', ') || 'None', color: b => find(P.PE_FOAMS, b.peFoam).color || find(P.PADS, b.pads).color },
  { id: 'pcb', name: 'PCB', fields: ['tape'], now: b => (b.tape === '0' ? 'No tape' : `Tape, ${o('tape', b)}`), color: b => (b.tape === '0' ? '#16302b' : '#4f86b5') },
  { id: 'caseFoam', name: 'Case foam', fields: ['caseFoam'], now: b => o('caseFoam', b), color: b => find(P.CASE_FOAMS, b.caseFoam).color },
  { id: 'case', name: 'Case', fields: ['case', 'caseColor', 'weight', 'mount', 'forceBreak'], now: b => `${o('case', b)}${b.weight === 'none' ? '' : `, ${o('weight', b).toLowerCase()}`}`, color: b => { const c = find(P.CASES, b.case).colors; return c[+b.caseColor % c.length]; } },
  { id: 'desk', name: 'Desk', fields: ['desk'], now: b => o('desk', b), color: b => (b.desk === 'mat' ? '#5a6462' : '#a99a86') },
];
function o(f: Field, b: Build) { return FIELD[f].options.find(x => x.id === b[f])!.name; }

// ---------------------------------------------------------------- applying changes

const same = (a: Build, b: Build) => encode(a) === encode(b);
const soundCode = (b: Build) => encode({ ...b, caseColor: '0', capColor: 'ink' });
const prepared = ['', ''];
async function sound(i: number, demo = false) {
  const s = slots[i]; if (!s) return; const code = soundCode(s.build); if (prepared[i] === code) { if (demo) burst(); return; }
  prepared[i] = code; const p = player.prepare(s.build, i).catch(() => { prepared[i] = ''; });
  if (demo) { const wait = (n: number) => void setTimeout(() => { if (prepared[i] !== code || cur !== i || playing) return; player.ready(DEMO, i) ? burst() : n && wait(n - 1); }, 40); wait(200); } await p;
}
const DEMO = ['KeyD', 'KeyK', 'KeyF', 'Space'];
let burstTimers: number[] = [];
/** A few keys after a swap, so the change is heard at once. */
function burst() { if (!touched || player.ctx.state !== 'running') return; burstTimers.forEach(clearTimeout); burstTimers = [['KeyD', 0], ['KeyK', 135], ['KeyF', 255], ['Space', 400]].flatMap(([c, t]) => [setTimeout(() => strike(c as string, true), t as number), setTimeout(() => strike(c as string, false), (t as number) + 85)] as unknown as number[]); }

function apply(demo = false) { view.set(active().build); draw(); url(); void sound(cur, demo); }
function change(f: Field, id: string) { const s = active(); if (s.build[f] === id) return; const p = PRESETS.find(p => same(p.build, s.build)); s.build = { ...s.build, [f]: id }; if (p && s.name === p.name) s.name = `My ${p.name.toLowerCase()}`; apply(f !== 'caseColor' && f !== 'capColor'); }
function load(n: Named) { slots[cur] = { name: n.name, build: { ...n.build } }; apply(true); }
function go(i: number) { if (!slots[i]) return; stopReplay(); cur = i; player.active = i; view.set(active().build); draw(); url(); void sound(i); }

function url() { const q = new URLSearchParams({ b: encode(slots[0].build), n: slots[0].name }); if (slots[1]) { q.set('c', encode(slots[1].build)); q.set('m', slots[1].name); if (cur) q.set('on', 'b'); } history.replaceState(null, '', '#' + q); }
function fromUrl(): boolean {
  const q = new URLSearchParams(location.hash.slice(1)), code = q.get('b'); if (!code) return false; const b = decode(code); if (!b) { toast('That link could not be read. Showing a starter build instead.'); return false; }
  const nm = (x: string | null, d: string) => (x ?? d).slice(0, 40); slots[0] = { name: nm(q.get('n'), 'Shared build'), build: b }; const c = q.get('c') ? decode(q.get('c')!) : null; slots[1] = c ? { name: nm(q.get('m'), 'Shared build B'), build: c } : null; cur = c && q.get('on') === 'b' ? 1 : 0; player.active = cur; return true;
}
addEventListener('hashchange', () => { if (fromUrl()) { view.set(active().build); draw(); void sound(0); void sound(1); } });

// ---------------------------------------------------------------- interface

function draw() { drawLayers(); drawPanel(); drawStarters(); drawAB(); drawTags(); drawBoom(); }
function drawStarters() { $('#starters').replaceChildren(...PRESETS.map(p => h('button', { title: p.blurb, 'aria-pressed': same(p.build, active().build), onclick: () => load(p) }, p.name))); }
function drawLayers() { const b = active().build, box = $('#layers'), y = box.scrollTop, x = box.scrollLeft; box.replaceChildren(...LAYERS.map(l => { const c = l.color(b); return h('button', { class: `layer${c ? '' : ' off'}`, 'data-l': l.id, style: c ? `--c:${esc(c)}` : '', 'aria-pressed': layer === l.id, onclick: () => open(l.id) }, h('b', {}, l.name), h('span', {}, l.now(b))); }), h('p', { class: 'total', title: 'Rough cost of every part here, from shop prices in December 2026. Before tax and shipping.' }, 'All parts ', h('b', {}, usd(total(b))))); box.scrollTop = y; box.scrollLeft = x; }
function drawBoom() { const e = view.exploded; $('#boom').textContent = e ? 'Close up' : 'Take apart'; document.body.classList.toggle('apart', e); $('#boom').setAttribute('aria-expanded', String(e)); }
function open(l: Layer) { layer = l; view.select(l); if (!view.exploded && l !== 'desk') view.explode(true); inset(); draw(); if (!phone.matches && !low.matches) return; $(`[data-l=${l}]`).scrollIntoView({ inline: 'center', block: 'nearest' }); }
function closeUp() { layer = null; view.select(null); view.explode(false); inset(); draw(); }
const phone = matchMedia('(max-width: 820px)'), low = matchMedia('(max-height: 500px) and (max-width: 950px)'); // low: a phone on its side
function inset(instant = false) { $('#panel').hidden = !layer; if (low.matches) view.setInset(0, layer ? 300 : 0, 50, view.exploded ? 108 : 54, instant); else if (phone.matches) view.setInset(0, 0, 92, layer ? innerHeight * .46 : 172, instant); else view.setInset(262, layer ? 362 : 24, 62, 96, instant); }

const radio = (f: Field, body: (o: { id: string; name: string; note?: string }) => HTMLElement) => FIELD[f].options.map(x => { const e = body(x); e.setAttribute('role', 'radio'); e.setAttribute('aria-checked', String(active().build[f] === x.id)); e.dataset.o = `${f}:${x.id}`; e.addEventListener('click', () => change(f, x.id)); return e; });
const cost = (f: Field, id: string) => { const n = price(active().build, f, id); return n === null ? '' : h('em', { class: 'price' }, usd(n)); };
function field(f: Field): HTMLElement {
  const def = FIELD[f], b = active().build;
  if (f === 'switch') return switchField();
  if (f === 'caseColor') { const c = find(P.CASES, b.case).colors; if (c.length < 2) return h('span'); return h('fieldset', {}, h('legend', {}, 'Finish'), h('div', { class: 'dots', role: 'radiogroup', 'aria-label': 'Finish' }, ...radio(f, x => h('button', { class: 'dot', style: `--c:${esc(c[+x.id] ?? c[0])}`, 'aria-label': x.name })).slice(0, c.length))); }
  if (f === 'capColor') return h('fieldset', {}, h('legend', {}, 'Colors'), h('div', { class: 'dots', role: 'radiogroup', 'aria-label': 'Colors' }, ...radio(f, x => { const c = find(P.CAP_COLORS, x.id); return h('button', { class: 'dot', style: `--c:linear-gradient(90deg,${c.base} 50%,${c.mod} 50%)`, 'aria-label': x.name, title: x.name }); })));
  const short = ['tape', 'lube', 'films', 'forceBreak', 'thick'].includes(f), g = h('fieldset', {}, h('legend', {}, def.label));
  g.append(h('div', { class: short ? 'opts row' : 'opts', role: 'radiogroup', 'aria-label': def.label }, ...radio(f, x => (short ? h('button', { class: 'opt' }, x.name, cost(f, x.id)) : h('button', { class: 'opt' }, h('b', {}, x.name, cost(f, x.id)), h('small', {}, x.note ?? ''))))));
  const note = short ? def.options.find(x => x.id === b[f])!.note! : ''; let extra = '';
  if (f === 'tape' && b.tape !== '0' && fullness(b) > .45) extra = ' This board is already full of foam, so tape changes little.';
  if (f === 'forceBreak' && !find(P.CASES, b.case).metal) extra = ' Only metal cases ping, so it does almost nothing here.';
  if (f === 'capMat') extra = 'Keycap prices are for a full set with everything else you picked here.';
  if (f === 'tape') extra += ` The PCB itself is about $${PCB}.`;
  if (note || extra) g.append(h('p', { class: 'fieldnote' }, note + extra)); return g;
}
function spec(s: Switch) { const e = (k: string) => (s.est?.includes(k) ? ' est.' : ''), mats = s.top === s.bottom ? `${PLASTIC_NAME[s.top]} housing` : `${PLASTIC_NAME[s.top]} over ${PLASTIC_NAME[s.bottom]}`; return `${s.act} g${e('act')}, bottoms out at ${s.bottomOut} g${e('bottomOut')}, ${s.travel.toFixed(1)} mm${e('travel')}. ` + (s.top === 'unknown' ? 'Housing material not published.' : `${mats[0].toUpperCase()}${mats.slice(1)}, ${s.stem === 'unknown' ? 'stem material not published' : `${PLASTIC_NAME[s.stem]} stem`}.`); }
function explain(s: Switch): string { return isRecorded(s) ? `${s.name} is recorded: you hear a real one, reshaped by the parts around it.${s.id === 'mxclear' ? ' Its big keys borrow from Cherry MX Brown, which was recorded on every key.' : ''}` : `${s.name} is modeled. No recording with a clear license turned up, so its sound is worked out from its materials, spring and travel, starting from ${closest(s).name}.`; }
function switchField() {
  const kinds = [['all', 'All'], ['linear', 'Linear'], ['tactile', 'Tactile'], ['clicky', 'Clicky'], ['silent', 'Silent']], ok = (s: Switch) => filter === 'all' || (filter === 'silent' ? s.silent : s.type === filter && !s.silent);
  return h('fieldset', {}, h('legend', {}, 'Switch'), h('p', { class: 'explain', style: 'margin-top:0' }, explain(SWITCH_BY_ID.get(active().build.switch)!)), h('p', { class: 'fieldnote', style: 'margin:0 0 9px' }, 'Prices are for all 87 switches.'),
    h('div', { class: 'seg' }, ...kinds.map(([id, n]) => h('button', { 'aria-pressed': filter === id, onclick: () => { filter = id; drawPanel(); } }, n))),
    h('div', { class: 'opts', role: 'radiogroup', 'aria-label': 'Switch', style: 'margin-top:9px' }, ...radio('switch', x => { const s = SWITCH_BY_ID.get(x.id)!, r = isRecorded(s); return h('button', { class: 'opt sw', hidden: !ok(s) }, h('i', { style: `--h:${s.colors[0]};--s:${s.colors[2]}` }), h('b', {}, s.name, cost('switch', s.id)), h('span', { class: `src${r ? ' rec' : ''}` }, r ? 'Recorded' : 'Modeled'), h('small', {}, `${switchKind(s)[0].toUpperCase()}${switchKind(s).slice(1)}. ${s.note}`), h('small', {}, spec(s))); })));
}
function drawPanel() {
  const p = $('#panel'), l = LAYERS.find(x => x.id === layer); if (!l) { p.hidden = true; return; }
  const old = p.querySelector('.body'), y = p.dataset.l === l.id && old ? old.scrollTop : 0, focus = (document.activeElement as HTMLElement)?.dataset?.o; p.dataset.l = l.id; p.hidden = false;
  const body = h('div', { class: 'body' }, ...l.fields.map(field)); p.replaceChildren(h('div', { class: 'head' }, h('h2', {}, l.name), h('button', { onclick: () => { layer = null; view.select(null); inset(); draw(); } }, 'Done')), body); body.scrollTop = y; if (focus) p.querySelector<HTMLElement>(`[data-o="${focus}"]`)?.focus();
}
function drawTags() { const t = $('#tags'); for (const e of t.children as unknown as HTMLElement[]) e.setAttribute('aria-pressed', String(layer === e.dataset.t)); }
view.onAnchors = a => {
  const t = $('#tags'); if (!a) { t.replaceChildren(); return; }
  if (t.children.length !== a.length) { t.replaceChildren(...a.map(x => h('button', { class: 'tag', 'data-t': x.layer, tabindex: -1, onclick: () => open(x.layer) }, LAYERS.find(l => l.id === x.layer)!.name))); drawTags(); }
  let prev = -99; const max = innerWidth - (layer ? 362 : 12); a.forEach((x, i) => { const y = Math.max(x.y, prev + 29); prev = y; const e = t.children[i] as HTMLElement; e.style.transform = `translate(${Math.min(x.x + 24, max - e.offsetWidth)}px, ${y}px) translateY(-50%)`; });
};
view.onHover = l => { for (const e of document.querySelectorAll<HTMLElement>('[data-l], [data-t]')) e.classList.toggle('hot', !!l && (e.dataset.l === l || e.dataset.t === l)); };
view.onLayer = open;
for (const id of ['#layers', '#tags']) { $(id).addEventListener('pointerover', e => { const x = (e.target as HTMLElement).closest<HTMLElement>('[data-l], [data-t]'); view.setHover((x?.dataset.l ?? x?.dataset.t ?? null) as Layer | null); }); $(id).addEventListener('pointerleave', () => view.setHover(null)); }

function drawAB() {
  const slot = (i: number) => h('button', { class: 'slot', 'aria-pressed': cur === i, title: `Alt+${'AB'[i]}`, onclick: () => go(i) }, h('b', {}, 'AB'[i]), h('span', {}, slots[i]!.name));
  $('#ab').classList.toggle('one', !slots[1]); $('#ab').replaceChildren(slot(0), ...(slots[1] ? [slot(1), h('button', { title: 'Stop comparing', 'aria-label': 'Stop comparing', onclick: () => { slots[0] = active(); slots[1] = null; prepared[1] = ''; cur = 0; player.active = 0; prepared[0] = ''; apply(); } }, 'Keep ' + 'AB'[cur])] : [h('button', { title: 'Copy this build to B, then change B', onclick: () => { slots[1] = { name: `${active().name} B`, build: { ...active().build } }; go(1); toast('B starts as a copy of A. Change it, then switch between them.'); } }, 'Compare')]));
  drawReplay();
}

// ---------------------------------------------------------------- typing

const held = new Set<string>(); let text = '', log: { c: string; d: boolean; t: number }[] = [], lastType = 0;
function strike(code: string, down: boolean, stamp = 0) { view.key(code, down); player.play(code, down ? 'press' : 'release', 0, cur, stamp); }
function press(code: string, stamp: number, char?: string) {
  touched = true; player.wake(); strike(code, true, stamp); if (view.exploded) closeUp(); stopReplay();
  const t = performance.now(); if (t - lastType > 4000) log = []; lastType = t; log.push({ c: code, d: true, t }); if (log.length > 600) log.splice(0, 200);
  const k = KEY_BY_CODE.get(code)!; if (code === 'Backspace') text = text.slice(0, -1); else if (code === 'Enter') text = ''; else if (code === 'Space') text += ' '; else if ((k.letter || k.label.length === 1) && !/^Arrow/.test(code)) text += char && char.length === 1 ? char : k.label.toLowerCase(); text = text.slice(-46); drawTyped(); if (log.length < 3) drawReplay();
}
function release(code: string) { strike(code, false); if (log.length) log.push({ c: code, d: false, t: performance.now() }); }
function drawTyped() { const e = $('#typed'); e.classList.toggle('idle', !text); e.replaceChildren(text ? h('span', {}, text) : phone.matches || low.matches || matchMedia('(pointer: coarse)').matches ? 'Tap the keys to hear this build' : 'Type on your keyboard to hear this build'); }

const inField = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches('input[type=text], textarea') || !!t.closest('dialog'));
window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (inField(e.target)) return;
  if (e.altKey && !e.ctrlKey && (e.code === 'KeyA' || e.code === 'KeyB')) { e.preventDefault(); if (!e.repeat) { e.code === 'KeyB' && !slots[1] ? $('#ab').querySelectorAll('button')[1].click() : go(+(e.code === 'KeyB')); } return; }
  if (!KEY_BY_CODE.has(e.code)) return; const f = document.activeElement as HTMLElement | null, onControl = !!f && f !== document.body && f.matches('button, a, input');
  if (onControl && /^(Tab|Enter|Space|Arrow|Escape)/.test(e.code)) { if (e.code === 'Escape') f!.blur(); return; } // leave page navigation to keyboard users
  if ((e.ctrlKey || e.metaKey) && !/^(Control|Meta)/.test(e.code)) return; if (/^F(5|11|12)$/.test(e.code)) { strike(e.code, true, e.timeStamp); return; }
  if (e.code === 'Tab' && performance.now() - lastType > 2500) return; e.preventDefault(); if (e.repeat || held.has(e.code)) return; held.add(e.code); press(e.code, e.timeStamp, e.key);
});
window.addEventListener('keyup', (e: KeyboardEvent) => { if (e.code === 'PrintScreen' && !held.has(e.code)) { press(e.code, e.timeStamp); setTimeout(() => release(e.code), 70); return; } if (held.delete(e.code)) { e.preventDefault(); release(e.code); } });
addEventListener('blur', () => { for (const c of held) release(c); held.clear(); });
addEventListener('pointerdown', () => { touched = true; player.wake(); }, { capture: true });
addEventListener('pointerup', () => setTimeout(() => { const a = document.activeElement as HTMLElement; if (a && !a.matches('input[type=text]') && !a.closest('dialog')) a.blur(); }), { capture: true }); // so the space bar types instead of clicking again
view.onKey = (c, d, s) => (d ? press(c, s) : release(c));

// ---------------------------------------------------------------- replay

const SAMPLE = 'the quick brown fox jumps over it';
let timers: number[] = [], playing = false;
function stopReplay() { timers.forEach(clearTimeout); timers = []; if (playing) { playing = false; for (const c of KEY_BY_CODE.keys()) view.key(c, false); drawReplay(); } }
function sample() { const out: typeof log = []; let t = 0, s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (const ch of SAMPLE) { const c = ch === ' ' ? 'Space' : 'Key' + ch.toUpperCase(); out.push({ c, d: true, t }, { c, d: false, t: t + 72 + r() * 34 }); t += 104 + r() * 62 + (ch === ' ' ? 26 : 0); } return out.sort((a, b) => a.t - b.t); }
function replay() {
  if (playing) { stopReplay(); return; } touched = true; player.wake(); const mine = log.filter(x => x.d).length >= 4, seq = mine ? [...log] : sample(), t0 = seq[0].t; if (view.exploded) closeUp(); playing = true; drawReplay();
  const need = [...new Set(seq.map(x => x.c))], go = () => { if (!playing) return; if (!(slots[1] ? [0, 1] : [cur]).every(i => player.ready(need, i))) { timers.push(setTimeout(go, 60) as unknown as number); return; }
  const both = slots[1] ? [0, 1] : [cur], len = seq[seq.length - 1].t - t0 + 650; both.forEach((i, n) => { timers.push(setTimeout(() => { if (i !== cur) { cur = i; player.active = i; view.set(active().build); drawAB(); drawLayers(); drawStarters(); } }, n * len) as unknown as number); for (const x of seq) timers.push(setTimeout(() => strike(x.c, x.d), n * len + 120 + x.t - t0) as unknown as number); });
  timers.push(setTimeout(() => { playing = false; drawReplay(); }, both.length * len) as unknown as number); }; go();
}
function drawReplay() { $('#replay').textContent = playing ? 'Stop' : slots[1] ? 'Play A, then B' : log.length > 3 ? 'Play it back' : 'Play a sample'; }

// ---------------------------------------------------------------- saving and sharing

function toast(m: string) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(+t.dataset.t!); t.dataset.t = String(setTimeout(() => t.classList.remove('on'), 3200)); }
const dlg = $<HTMLDialogElement>('#dlg'); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
function savedDialog() {
  const list = store.get<{ name: string; code: string }[]>('builds', []).filter(x => typeof x?.name === 'string' && typeof x?.code === 'string' && decode(x.code)), name = h('input', { type: 'text', maxlength: 40, 'aria-label': 'Build name', value: active().name }) as HTMLInputElement;
  const save = () => { const n = name.value.trim() || 'Untitled build'; active().name = n; const next = [{ name: n, code: encode(active().build) }, ...list.filter(x => x.name !== n)]; if (store.set('builds', next)) { drawAB(); url(); savedDialog(); toast(`Saved “${n}” in this browser`); } else toast('This browser is blocking storage. Use Share to keep a link instead.'); }; name.addEventListener('keydown', e => e.key === 'Enter' && save());
  dlg.replaceChildren(h('h2', {}, 'My builds'), h('div', { class: 'line' }, name, h('button', { class: 'solid', onclick: save }, 'Save this build')),
    list.length ? h('ul', {}, ...list.map((x, i) => h('li', {}, h('button', { onclick: () => { load({ name: x.name, build: decode(x.code)! }); dlg.close(); } }, x.name), h('button', { 'aria-label': `Delete ${x.name}`, onclick: () => { store.set('builds', list.filter((_, j) => j !== i)); savedDialog(); } }, 'Delete')))) : h('p', {}, 'Saved builds stay in this browser. Nothing is sent anywhere.'), h('p', { class: 'end' }, h('a', { href: './credits.html', class: 'm-credits', style: 'margin-right:14px' }, 'Credits'), h('button', { onclick: () => dlg.close() }, 'Close'))); if (!dlg.open) dlg.showModal();
}
async function share() { url(); try { await navigator.clipboard.writeText(location.href); toast(slots[1] ? 'Link to both builds copied' : 'Link copied. It opens this exact build.'); } catch { const i = h('input', { type: 'text', readonly: true, value: location.href, 'aria-label': 'Link' }) as HTMLInputElement; dlg.replaceChildren(h('h2', {}, 'Share this build'), h('div', { class: 'line' }, i), h('p', { class: 'end' }, h('button', { onclick: () => dlg.close() }, 'Close'))); dlg.showModal(); i.select(); } }

$('#boom').addEventListener('click', () => { if (view.exploded) closeUp(); else { view.explode(true); inset(); draw(); } });
$('#replay').addEventListener('click', replay); $('#saved').addEventListener('click', savedDialog); $('#share').addEventListener('click', () => void share());
const vol = $<HTMLInputElement>('#vol'); vol.value = String(store.get('vol', 1)); player.volume = +vol.value; vol.addEventListener('input', () => { player.volume = +vol.value; store.set('vol', +vol.value); });
player.onstate = (s, d) => { document.body.dataset.sound = s; $('#status').textContent = s === 'loading' ? 'Working out the sound…' : s === 'error' ? d ?? 'Something went wrong with the sound.' : describe(); };
function describe() { const s = SWITCH_BY_ID.get(active().build.switch)!; return isRecorded(s) ? `${s.name}, recorded` : `${s.name}, modeled from ${closest(s).name}`; }
addEventListener('resize', () => inset(true));

// ---------------------------------------------------------------- start

fromUrl(); inset(true); view.set(active().build); draw(); drawTyped(); void sound(0); void sound(1);
void document.fonts.load('600 40px Barlow').then(() => view.refreshInk()); 
Object.assign(window, { bench: { player, view, slots, strike, change, go, open, closeUp, load, replay, get cur() { return cur; }, SWITCHES, STOCK } });
