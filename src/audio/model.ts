/**
 * The physical model: turns a build into numbers the renderer applies to a recorded keystroke.
 *
 *  - EQ per frequency band: how hard the landing is (plate stiffness, housing, stem, keycap mass) and
 *    what absorbs it (foam, tape, lube).
 *  - Decay per band: how fast each band dies away.
 *  - Modes: the notes the plate, case floor and case cavity ring at. They are worked out from size,
 *    stiffness and weight, and how strongly a key excites each one depends on where the key sits.
 *
 * Every effect is a difference against the board the recording was made on, so a part already present
 * in the recording is not applied twice.
 */
import * as P from '../data/parts.ts';
import { SWITCH_BY_ID, SWITCHES, type Switch, type Plastic } from '../data/switches.ts';
import { LAYOUT, type Key } from '../data/layout.ts';
import { find, type Build } from '../build.ts';
import BIG_JSON from '../data/bigkeys.json' with { type: 'json' };
import PROFILES_JSON from '../data/profiles.json' with { type: 'json' };

export const EDGES = [160, 280, 450, 700, 1000, 1400, 2000, 2800, 4000, 5600, 8000, 11000, 15000];
export const NB = EDGES.length + 1;
export const CENTERS = Array.from({ length: NB }, (_, i) => Math.sqrt((EDGES[i - 1] ?? 60) * (EDGES[i] ?? 20000)));
export type Ev = 'press' | 'release';
export interface Mode { f: number; a: number; tau: number }

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const hi = (f: number, fc: number, k = 2) => 1 / (1 + (fc / f) ** k); // rises to 1 above fc
const lo = (f: number, fc: number, k = 2) => 1 - hi(f, fc, k);
const bell = (f: number, fc: number, oct: number) => Math.exp(-((Math.log2(f / fc) / oct) ** 2));

// ---------------------------------------------------------------- recordings

export interface SetInfo { switch: string; capMat: 'abs' | 'pbt'; mic: number; low?: number[]; lowReturn?: number[]; knock?: number; label: string }
/** Clip sets and the keycaps they were recorded with. mic: how much extra top end that recording has, dB.
 *  low: what to take out of each band, dB: desk rumble in the lowest ones (the board model supplies the low end instead),
 *  and for MX Red and Blue the marks of that one board, found by comparing with other real boards that have the same switch.
 *  knock: where the board it was recorded on has its own note, Hz (1130 if not given). See settled(). */
export const SETS: Record<string, SetInfo> = {
  'mx-red-abs': { switch: 'mxred', capMat: 'abs', mic: 5, low: [0, 0, 0, 0, 3, 5, 0, 0, 0, -5, -2], lowReturn: [0, 0, 0, 0, 3, 9, 0, 0, -5, -5, 0], label: 'Mechvibes' },
  'mx-black-abs': { switch: 'mxblack', capMat: 'abs', mic: 5, label: 'Mechvibes' },
  'mx-black-pbt': { switch: 'mxblack', capMat: 'pbt', mic: 5, label: 'Mechvibes' },
  'mx-brown-abs': { switch: 'mxbrown', capMat: 'abs', mic: 5, label: 'Mechvibes' },
  'mx-brown-pbt': { switch: 'mxbrown', capMat: 'pbt', mic: 5, low: [14, 10, 5], label: 'Mechvibes' },
  'mx-blue-abs': { switch: 'mxblue', capMat: 'abs', mic: 4, low: [0, 0, 0, 0, 0, -3, -5, -4, 0, 0, 5, 12, 6], lowReturn: [0, 0, 0, 0, 0, 0, 0, -3, 0, 0, 7, 9, 5], label: 'Mechvibes' },
  'mx-blue-pbt': { switch: 'mxblue', capMat: 'pbt', mic: 4, low: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 5, 0], lowReturn: [0, 0, 0, 0, 0, 0, -3, -3, 0, 0, 7, 12, 6], label: 'Mechvibes' },
  'eg-purple': { switch: 'purple', capMat: 'abs', mic: 6, low: [14, 6], knock: 520, label: 'Mechvibes' },
  'eg-oreo': { switch: 'oreo', capMat: 'abs', mic: 6, low: [24, 16, 8], knock: 520, label: 'Mechvibes' },
  'mx-clear': { switch: 'mxclear', capMat: 'pbt', mic: 5, low: [24, 18, 14, 5], label: 'humi74 on Freesound' },
};
const takeOut = (o: SetInfo, ev: Ev, i: number) => (ev === 'release' && o.lowReturn ? o.lowReturn : o.low)?.[i] ?? 0;
export const isRecorded = (s: Switch) => !!s.set;
/** Clip set for a switch with given keycaps. Some switches were recorded with both ABS and PBT caps. */
export function setFor(s: Switch, capMat: string): string {
  if (!s.set) throw new Error('modeled switch has no recording');
  if (SETS[s.set]) return s.set;
  const want = `${s.set}-${capMat === 'abs' ? 'abs' : 'pbt'}`;
  return SETS[want] ? want : `${s.set}-abs`;
}

// ---------------------------------------------------------------- switches

const HARD: Record<Plastic, number> = { nylon: 0, pa12: -.3, pc: 1, pom: .15, ink: -.45, boba: -.35, pok: -.2, upe: -1.1, unknown: .2 };
/** Distance between two switches in the terms the sound depends on. Used to pick the closest recording. */
export function distance(a: Switch, b: Switch): number {
  const h = (s: Switch) => [HARD[s.bottom] * .65 + HARD[s.stem] * .2 + HARD[s.top] * .15, HARD[s.top]];
  const [p, r] = h(a), [q, t] = h(b);
  return Math.hypot((p - q) * 1.2, (r - t) * .8, (a.bump - b.bump) * 1.4, (a.bottomOut - b.bottomOut) / 25, (a.travel - b.travel) / 1.2)
    + ((a.type === 'clicky') !== (b.type === 'clicky') ? 10 : 0);
}
export function closest(s: Switch, exclude: string[] = [s.id]): Switch {
  return SWITCHES.filter(x => x.set && !exclude.includes(x.id)).reduce((m, x) => (distance(s, x) < distance(s, m) ? x : m), SWITCHES.find(x => x.set && !exclude.includes(x.id))!);
}

const lubeOf = (s: Switch, b: Build | null) => (b?.lube === '1' ? 1 : s.lubed);

/** Sound of the switch itself, dB in one band. Only differences between two switches are ever used. */
function switchLevel(s: Switch, ev: Ev, f: number, lubed: number, films: boolean): number {
  const H = ev === 'press' ? HARD[s.bottom] * .65 + HARD[s.stem] * .2 + HARD[s.top] * .15 : HARD[s.top] * .75 + HARD[s.stem] * .25;
  let L = H * (3 * hi(f, 4200) + 1.1 * bell(f, 2300, .8) - 1.2 * lo(f, 900));
  if (ev === 'press') {
    if (s.longPole) L += 2.2 * bell(f, 2300, .9) + .6 - 1 * hi(f, 7000);
    L -= (s.bottomOut - 60) * .035; // a heavier spring slows the landing
    L -= (4 - s.travel) * .8 * lo(f, 1200);
    if (s.type !== 'clicky') L += s.bump * .8 * hi(f, 1500);
  } else L += (s.bottomOut - 60) * .04; // and speeds up the return
  if (s.silent) L -= ev === 'press' ? 5 + 11 * hi(f, 1300) : 6 + 12 * hi(f, 1100);
  if (s.click) {
    L += 8 * Math.log(s.clickSize ?? 1) * hi(f, 1500);
    if (s.click === 'bar') L += 2.5 * bell(f, 4600, .8) - 4 * hi(f, 8500, 3);
  }
  L -= 3.2 * lubed * hi(f, 6000) + 1 * lubed * bell(f, 3500, .8);
  if (films) L += -1.6 * hi(f, 5200) + .5 * bell(f, 1300, 1);
  return L;
}

/**
 * What tone and decay to expect from a switch that has no recording: every recorded switch votes, corrected
 * for the difference in materials, and closer switches count for more. One recording on its own carries the
 * quirks of its board and microphone; the average does not.
 */
interface Expect { level: number[]; late: number[] }
const RAW = PROFILES_JSON as Record<string, Expect[]>;
function profileOf(s: Switch, ev: Ev): Expect { // as if recorded with ABS caps, rumble removed, averaged over that switch's sets
  const sets = Object.entries(SETS).filter(([, i]) => i.switch === s.id), e = ev === 'press' ? 0 : 1;
  const lv = CENTERS.map((f, i) => sets.reduce((a, [n, o]) => a + RAW[n][e].level[i] - takeOut(o, ev, i) - o.mic * hi(f, 7000) - (o.capMat === 'pbt' ? ABS_TO_PBT[i] * (e ? .7 : 1) : 0), 0) / sets.length);
  return { level: lv, late: CENTERS.map((_, i) => sets.reduce((a, [n]) => a + RAW[n][e].late[i], 0) / sets.length) };
}
export const VOTE = { width: 1.1, floor: .12 };
export function expectFor(t: Switch, ev: Ev, hide: string[]): Expect {
  const level = CENTERS.map(() => 0), late = CENTERS.map(() => 0); let W = 0;
  for (const r of SWITCHES) {
    if (!r.set || hide.includes(r.id)) continue;
    const d = distance(t, r), w = d > 8 ? 1e-6 : Math.exp(-((d / VOTE.width) ** 2) / 2) + VOTE.floor, p = profileOf(r, ev);
    W += w; CENTERS.forEach((f, i) => { level[i] += w * (p.level[i] + switchLevel(t, ev, f, t.lubed, false) - switchLevel(r, ev, f, r.lubed, false)); late[i] += w * p.late[i]; });
  }
  return { level: level.map(x => x / W), late: late.map(x => x / W) };
}

// ---------------------------------------------------------------- the board

interface Board {
  fill: number; press: number[]; release: number[]; tauMul: number[];
  D: number; m: number; eta: number; soft: number; capMass: number;
}
const capMassOf = (b: Pick<Build, 'capMat' | 'profile' | 'thick'>) =>
  find(P.PROFILES, b.profile).vol * (find(P.THICKNESS, b.thick).mm / 1) ** .8 * (find(P.CAP_MATS, b.capMat).rho / 1050);

/** The board the recordings were made on, as far as we can tell: a plastic tray-mount board with a steel plate and nothing inside. */
const REF = { plate: 'steel', capMat: 'abs', profile: 'oem', thick: 'thin', mount: 'tray', case: 'abs' };

/** Measured: PBT minus ABS caps, averaged over press and return of the three switches recorded with both
 *  (tests/pairs.ts). The two lowest bands are capped: the raw numbers there are desk rumble. */
export const ABS_TO_PBT = [1.5, 1.8, 2, 1.2, .8, .1, .2, 0, -1.2, -1.7, -2.7, -2.2, -2.2, -3];

function impedance(plate: P.PlatePart) {
  const pcbD = 7, pcbM = 3;
  if (plate.id === 'none') return { D: pcbD, m: pcbM, Z: 8 * Math.sqrt(pcbD * pcbM) * .55 };
  const h = plate.mm / 1000, D = plate.E * 1e9 * h ** 3 / (12 * .9), m = plate.rho * h;
  return { D: D * .35 + pcbD * .8, m: m * .62 + pcbM, Z: 8 * Math.sqrt(D * m) };
}
const Z_HARD = impedance(find(P.PLATES, 'steel')).Z, Z_SOFT = impedance(find(P.PLATES, 'pc')).Z;
const softness = (p: P.PlatePart) => Math.log(Z_HARD / impedance(p).Z) / Math.log(Z_HARD / Z_SOFT); // 0 steel … 1 polycarbonate

/** How full the board already is. Mods that work on the same vibration do less as this rises. */
export function fullness(b: Build): number {
  return clamp(find(P.CASE_FOAMS, b.caseFoam).fill * .52 + find(P.PLATE_FOAMS, b.plateFoam).fill * .3 + find(P.PE_FOAMS, b.peFoam).fill * .25 + find(P.PADS, b.pads).fill * .2, 0, 1);
}
export const tapeEffect = (b: Build) => [0, 1, 1.6, 2][+b.tape] * (1 - .72 * fullness(b));

/**
 * How far a build is from the hollow plastic boards the recordings were made on, 0 to 1. Those boards add a
 * knock near 1.1 kHz that rings on. Soft mounts, foam and soft plates take it away, and what is left is the
 * short note of the switch and cap near 2.2 kHz. Set from two real foam-filled aluminum gasket boards (tests/real.ts).
 */
export function settled(b: Build): number {
  const iso = clamp((1 - find(P.MOUNTS, b.mount).couple) / .66, 0, 1);
  return clamp(.42 * iso + .5 * fullness(b) + .08 * clamp(softness(find(P.PLATES, b.plate)), 0, 1), 0, 1);
}
/** Narrow filters that go with settled(): [Hz, Q, dB]. The tone bands overlap too much to do this cleanly. */
export const settledTone = (calm: number, ev: Ev, knock = 1130): [number, number, number][] => calm < .01 ? [] : ev === 'press'
  ? [[knock * 1.05, .9, -17 * calm], [2350, 1.6, 6 * calm], [3300, 2, -4 * calm]]
  : [[knock, .8, -17 * calm], [2250, 1.6, 8 * calm], [3400, 1.4, -6 * calm]];

/**
 * Space, Enter, Shift and Backspace. Each set holds one take of each, with whatever boom its board gave it. This is how far a set's
 * big key strays from the usual difference between that key and the letters, taken over all recorded sets.
 */
const BIG = BIG_JSON as Record<string, Record<string, number[][]>>;
export function bigKey(set: string, code: string, ev: Ev): number[] | null {
  const e = ev === 'press' ? 0 : 1, own = BIG[set]?.[code]?.[e]; if (!own) return null;
  const all = Object.values(BIG).filter(s => s[code]).map(s => s[code][e]);
  return own.map((x, i) => { const s = all.map(a => a[i]).sort((p, q) => p - q), m = (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; return clamp(m - x, -20, i < 4 ? 0 : 8); });
}

function capLevel(b: Pick<Build, 'capMat' | 'profile' | 'thick'>, f: number): number {
  const mat = find(P.CAP_MATS, b.capMat), prof = find(P.PROFILES, b.profile);
  // mass from shape and thickness only: the plastic itself is measured, see ABS_TO_PBT
  const m = Math.log(prof.vol * find(P.THICKNESS, b.thick).mm ** .8);
  let L = -9.5 * m * hi(f, 3300) - 2.5 * m * bell(f, 2600, .8) + 2.6 * m * lo(f, 1100);
  // a tall hollow cap has its own note; thick walls and lossy plastic flatten it
  const fc = 3900 / prof.hollow ** .55;
  L += 2.6 * (prof.hollow - 1) * bell(f, fc, .55) / find(P.THICKNESS, b.thick).mm * (1 - mat.loss * 6);
  if (mat.id === 'pom') L += -1.6 * hi(f, 4000) + .8 * bell(f, 1300, 1);
  return L;
}

export function board(b: Build): Board {
  const plate = find(P.PLATES, b.plate), mount = find(P.MOUNTS, b.mount), cas = find(P.CASES, b.case);
  const cf = find(P.CASE_FOAMS, b.caseFoam), pf = find(P.PLATE_FOAMS, b.plateFoam), pe = find(P.PE_FOAMS, b.peFoam), pad = find(P.PADS, b.pads);
  const calm = settled(b), imp = impedance(plate), soft = softness(plate), capMass = capMassOf(b), fill = fullness(b), tape = tapeEffect(b);
  const area = .36 * .13;
  const m = imp.m + 5.5 + 1.9 * capMass + (pf.mass + pe.mass + pad.mass) / area;
  const eta = .036 + plate.loss * .6 + mount.loss + .055 * pf.fill + .05 * cf.fill + .03 * pe.fill + .03 * pad.fill + .005 * +b.tape * (1 - .7 * fill) + cas.loss * .4 * mount.couple;
  const press: number[] = [], release: number[] = [], tauMul: number[] = [];
  const ref = { ...b, ...REF } as Build;
  for (let i = 0; i < NB; i++) {
    const f = CENTERS[i];
    let L = capLevel(b, f) - capLevel(ref, f);
    const plateL = -7.5 * soft * hi(f, 4000) - 1 * soft * bell(f, 2000, .8) + 1.6 * soft * lo(f, 1000);
    L += plateL;
    L -= (5.8 * pf.hf * (1 - .15 * soft) + 2.6 * cf.hf * (.5 + .5 * mount.couple) + 3.4 * pad.hf) * hi(f, 3300);
    // PE sheet: a pop in the mids, softer top. Less obvious when plate foam already fills the same gap.
    const pex = (pe.fill ? 1 : 0) * (1 - .45 * pf.fill);
    L += pex * (4.2 * bell(f, 1700, .7) - 3 * hi(f, 4400));
    L += (pad.id === 'pe' ? 1.1 : 0) * bell(f, 1700, .7);
    L -= tape * 2.9 * hi(f, 2700) - tape * .9 * bell(f, 600, 1.2);
    L += (mount.couple - 1) * 2.2 * hi(f, 3500);
    L += { alu: 1, pc: -1.5, acrylic: .3, abs: 0, mahogany: -1.8, walnut: -1.2 }[cas.id]! * hi(f, 3500);
    // empty cases throw some mid back up through the plate
    L += (1 - cf.fill) * .8 * bell(f, 850, .8);
    press.push(L);
    release.push(L * .8 - calm * 10 * hi(f, 4400, 3)); // foam also takes the edge off the return
    const damp = 1 + 1.1 * pf.fill * hi(f, 500) + .7 * cf.fill * lo(f, 5000) + .35 * pe.fill + .3 * pad.fill + .22 * tape * hi(f, 1500) + .35 * soft + (mount.loss * 5) + 4.5 * calm * hi(f, 500)
      - (cas.metal ? .12 * mount.couple : 0);
    tauMul.push(1 / Math.max(.6, damp));
  }
  return { fill, press, release, tauMul, D: imp.D, m, eta, soft, capMass };
}

const A = .36, W = .13; // board footprint in metres
const POSTS = [[.08, .28], [.36, .3], [.64, .3], [.92, .28], [.2, .72], [.5, .74], [.82, .72]]; // tray-mount standoffs

/** Everything that rings after the key lands: plate, case floor, case cavity, desk. */
export function boardModes(b: Build, bd: Board, k: Key, ev: Ev): Mode[] {
  const mount = find(P.MOUNTS, b.mount), cas = find(P.CASES, b.case), cf = find(P.CASE_FOAMS, b.caseFoam), plate = find(P.PLATES, b.plate);
  const pf = find(P.PLATE_FOAMS, b.plateFoam), wt = find(P.WEIGHTS, b.weight);
  const s = SWITCH_BY_ID.get(b.switch)!;
  const u = k.x / LAYOUT.cols, v = k.y / LAYOUT.rows, mu = .47, mv = .42; // key and microphone, as shares of the board
  const post = Math.min(...POSTS.map(p => Math.hypot((p[0] - u) * 2.7, p[1] - v)));
  const uneven = 1 + mount.uneven * (clamp(post / .3, 0, 1) - .55) * .5; // <1 beside a post, >1 between posts
  // a soft landing is a longer push, which feeds the low notes and starves the high ones
  const fcF = 620 * (1 - .35 * bd.soft) / bd.capMass ** .22 * (s.longPole ? 1.15 : 1) * (1 - .3 * (b.pads === 'none' ? 0 : 1));
  const force = (f: number) => 1 / (1 + (f / fcF) ** 2);
  const evg = (ev === 'press' ? 1 : .25) * (s.silent ? (ev === 'press' ? .5 : .3) : 1) * (k.w >= 2 ? 1.5 - .3 * settled(b) : 1) * (1 + .12 * Math.log(bd.capMass)) * .45 * (1 - .08 * settled(b)); // foam and soft mounts pass on less of the push
  const out: Mode[] = [];
  const add = (f: number, a: number, eta: number, max = .045) => {
    if (f < 55 || f > 5200 || Math.abs(a) < 2e-5) return;
    out.push({ f, a: a * evg, tau: Math.min(max, 1 / (Math.PI * f * eta)) });
  };
  // plate and PCB, held at the edge by the mount
  const root = Math.sqrt(bd.D / bd.m) * mount.edge * Math.PI / 2;
  const kPlate = 1.55 / bd.m * uneven * (1 + .1 * tapeEffect(b));
  for (let n = 1; n <= 4; n++) for (let m = 1; m <= 9; m++) {
    const f = root * ((m / A) ** 2 + (n / W) ** 2);
    if (f > 2600) break;
    const edge = .22; // edges give a little, so outer keys still move the plate
    const sh = (q: number, x: number) => edge * Math.cos(q * Math.PI * x) * .5 + Math.sin(q * Math.PI * (x * .92 + .04));
    const phi = sh(m, u) * sh(n, v), mic = sh(m, mu) * sh(n, mv);
    const jit = 1 + .03 * Math.sin(m * 12.9 + n * 78.2); // real plates are never perfect rectangles
    add(f * jit, kPlate * force(f) * (f / (f + 170)) * phi * (.35 * Math.sign(mic) + .65 * mic), bd.eta * (1 + f / 2600));
  }
  // air trapped under the plate acts as a spring: the hollow note
  const open = 1 - .92 * cf.fill;
  const reach = .45 + .55 * mount.couple;
  const fAir = Math.sqrt(1.42e5 / (.014 * bd.m)) / (2 * Math.PI) * (1 - .1 * cf.fill);
  const centre = .7 + .3 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
  const etaAir = .06 + (cas.look === 'wood' ? .03 : 0) + .3 * cf.fill + .05 * pf.fill + .012 * +b.tape * open;
  const taped = 1 - .09 * tapeEffect(b);
  add(fAir, .036 * cas.body * reach * open * centre * taped, etaAir, .05);
  add(fAir * 1.93, .032 * cas.body * reach * open * Math.cos(Math.PI * u) * taped, etaAir, .05);
  for (const [f, a, shape] of [[476, .05, Math.cos(Math.PI * u)], [952, .026, Math.cos(2 * Math.PI * u)], [1290, .02, Math.cos(Math.PI * v)], [1428, .014, Math.cos(3 * Math.PI * u)]] as const)
    add(f, a * cas.body * reach * open * taped * (.35 + .65 * shape), .045 + .25 * cf.fill, .03);
  // case floor
  const h = cas.wall / 1000, wood = cas.look === 'wood' ? .35 : 1;
  const mc = cas.rho * h + wt.mass * .55 / (A * W), Dc = cas.E * 1e9 * h ** 3 / 10.7 * wood;
  const rc = Math.sqrt(Dc / mc) * Math.PI / 2;
  const brk = cas.metal && b.forceBreak === '1' ? .4 : 1;
  const etaC = cas.loss + (cas.metal ? .006 : .018) + .035 * cf.fill + (b.desk === 'mat' ? .008 : 0) + mount.loss * .35 + (cas.metal && b.forceBreak === '1' ? .02 : 0) + (wt.mass ? .004 : 0);
  const kCase = (cas.metal ? 1.7 : .4) * mount.couple ** 1.2 * cas.body * brk * (1 - .45 * cf.fill) / (mc + 2.5);
  for (let n = 1; n <= 3; n++) for (let m = 1; m <= 5; m++) {
    const f = rc * ((m / A) ** 2 + (n / W) ** 2);
    if (f > 5000) break;
    const phi = Math.sin(m * Math.PI * (u * .9 + .05)) * Math.sin(n * Math.PI * (v * .9 + .05));
    // metal rings longer than plastic or wood, but the plate, gaskets and desk still soak up the high notes
    add(f * (1 + .02 * Math.sin(m * 5.1 + n * 3.7)), kCase * phi * (cas.metal ? 1 / (1 + (f / 1500) ** 2) : force(f) * 1.4) * (f / (f + 170)), etaC * (cas.metal ? 1 + f / 1500 : 1 + f / 2500), .045);
  }
  // the desk
  const dk = b.desk === 'bare' ? 1 : .22;
  add(92, .02 * dk * (.5 + .5 * mount.couple), .22); add(146, .017 * dk, .2);
  void plate;
  return out;
}

// ---------------------------------------------------------------- putting it together

export interface Voice {
  set: string; base: Switch; target: Switch; recorded: boolean;
  gain: { press: number[]; release: number[] }; tauMul: number[]; releaseTau: number[];
  late: { press: number[]; release: number[] }; // dB the ring is raised or lowered 15 ms after the hit
  travel: number; // dB on the sound of the stem moving
  tail: number; // share of the recording's soft, noisy tail that stays however damped the board is
  tone: { press: [number, number, number][]; release: [number, number, number][] };
  big: number; // how much of bigKey() to apply
  calm: number;
  hitMs: number; loud: number; lubed: number; clickBack: number; synthClick: number;
}

export function voice(b: Build, bd: Board, forceBase?: Switch): Voice {
  const target = SWITCH_BY_ID.get(b.switch)!;
  const base = forceBase ?? (target.set ? target : closest(target));
  const calm = settled(b), set = setFor(base, b.capMat), info = SETS[set];
  const lubed = lubeOf(target, b), films = b.films === '1';
  const same = base === target;
  const plastic = (f: number) => { // difference between the caps in the build and the caps in the recording
    const i = CENTERS.indexOf(f), want = b.capMat === 'abs' ? 0 : 1, have = info.capMat === 'abs' ? 0 : 1;
    return ABS_TO_PBT[i] * (want - have);
  };
  const shift = (ev: Ev): Expect => { // from the stand-in recording to what this switch should measure
    if (same) return { level: CENTERS.map(() => 0), late: CENTERS.map(() => 0) };
    const raw = RAW[set][ev === 'press' ? 0 : 1], want = expectFor(target, ev, [target.id]);
    const have = CENTERS.map((f, i) => raw.level[i] - takeOut(info, ev, i) - info.mic * hi(f, 7000) - (info.capMat === 'pbt' ? ABS_TO_PBT[i] * (ev === 'press' ? 1 : .7) : 0));
    const d = want.level.map((x, i) => x - have[i] - switchLevel(target, ev, CENTERS[i], target.lubed, false) + switchLevel(base, ev, CENTERS[i], base.lubed, false));
    return { level: d.map(x => clamp(x, -14, 14)), late: want.late.map((x, i) => clamp(x - raw.late[i], -12, 7)) };
  };
  const sh = { press: shift('press'), release: shift('release') };
  const eq = (ev: Ev) => CENTERS.map((f, i) => clamp(sh[ev].level[i] +
    bd[ev][i] + plastic(f) * (ev === 'press' ? 1 : .7) - info.mic * hi(f, 7000) - takeOut(info, ev, i)
    + switchLevel(target, ev, f, lubed, films) - switchLevel(base, ev, f, base.lubed, false), -34, 14));
  const quick = target.silent && !base.silent ? .55 : 1;
  const tight = (f: number) => (1 - .45 * (lubed - base.lubed) * hi(f, 2500)) * (films ? .94 : 1) * quick;
  return {
    set, base, target, recorded: same, gain: { press: eq('press'), release: eq('release') },
    tauMul: bd.tauMul.map((t, i) => t * tight(CENTERS[i])), releaseTau: bd.tauMul.map((t, i) => (.35 * (1 - calm) + (.65 + .35 * calm) * t) * (1 - .45 * calm) * tight(CENTERS[i])),
    tone: { press: settledTone(calm, 'press', info.knock), release: settledTone(calm, 'release', info.knock) },
    late: { press: sh.press.late, release: sh.release.late },
    travel: -11 * (lubed - base.lubed) + (same ? 0 : 5 * (target.bump - base.bump)) - (target.silent ? 5 : 0) + (target.stem === 'pom' && target.bottom === 'pom' ? 2.5 * (1 - lubed) : 0),
    // the recordings already hold the real spring noise; lube takes it down, nothing artificial is added
    tail: clamp(.36 * (1 - .75 * Math.max(0, lubed - base.lubed)), .08, .36),
    big: Math.max(same ? .35 : .7, calm), calm,
    hitMs: target.type === 'clicky' && base.type === 'clicky' ? 1 : clamp(2.6 + (target.travel - target.pre) * 2, 4, 7.5),
    loud: (target.silent ? -9 : target.type === 'clicky' ? 1.5 + 2 * Math.log(target.clickSize ?? 1) : 0) - 2.2 * bd.fill + (target.longPole ? .5 : 0) + (find(P.CASES, b.case).body - 1) * 3 - 1.2 * bd.soft,
    lubed, clickBack: target.click === 'bar' ? .32 : 0,
    synthClick: target.type === 'clicky' && base.type !== 'clicky' ? (target.clickSize ?? 1) : 0, // only when no clicky recording is allowed
  };
}
