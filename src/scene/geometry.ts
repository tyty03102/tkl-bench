/** Geometry for every part, built from real dimensions. One scene unit is one key unit, 19.05 mm. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAYOUT, type Key } from '../data/layout.ts';
import type { Profile } from '../data/parts.ts';

export const mm = 1 / 19.05;
export const keyX = (k: Key) => k.x - LAYOUT.cols / 2, keyZ = (k: Key) => k.y - LAYOUT.rows / 2;
export const TILT = 5.5 * Math.PI / 180;
export const CASE_W = LAYOUT.cols + 1.05, CASE_D = LAYOUT.rows + 1.05;
/** Heights in mm with the top of the plate at 0. */
export const Y = { rim: 8.8, capSeat: 6.2, plateT: 1.5, pcbTop: -5, pcbT: 1.6, floor: -11.6, bottom: -14 };

type P3 = [number, number, number];
function loft(rings: P3[][], closeEnd = true): T.BufferGeometry {
  const n = rings[0].length, pos: number[] = [], idx: number[] = [];
  for (const r of rings) for (const p of r) pos.push(...p);
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
  if (closeEnd) { const last = rings[rings.length - 1], c: P3 = [0, 0, 0]; for (const p of last) for (let k = 0; k < 3; k++) c[k] += p[k] / n; const ci = pos.length / 3; pos.push(...c); const o = (rings.length - 1) * n; for (let j = 0; j < n; j++) idx.push(o + j, ci, o + (j + 1) % n); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Points round a rounded rectangle, seen from above. */
function rrect(w: number, d: number, r: number, per = 5): [number, number][] {
  const o: [number, number][] = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= per; i++) { const a = (a0 + i / per) * Math.PI / 2; o.push([sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r]); }
  return o;
}

/** The same outline with points along the straight edges too, so a curved top shades smoothly. */
function capRing(w: number, d: number, r: number): [number, number][] {
  const c = rrect(w, d, r, 3), o: [number, number][] = [];
  for (let i = 0; i < 16; i++) { o.push(c[i]); if (i % 4 === 3) { const n = c[(i + 1) % 16]; for (const t of [.25, .5, .75]) o.push([c[i][0] + (n[0] - c[i][0]) * t, c[i][1] + (n[1] - c[i][1]) * t]); } }
  return o;
}
export function capGeometry(w: number, row: number, prof: Profile, wall: number, space: boolean): T.BufferGeometry {
  const [h, deg] = prof.rows[row - 1], tilt = -Math.tan(deg * Math.PI / 180), W = w * 19.05 - 1, D = 18.05, cut = D * (1 - prof.top), tw = W - cut, td = D - cut * (prof.id === 'xda' ? 1 : .86);
  const round = prof.id === 'sa' || prof.id === 'mt3', sphere = round || prof.id === 'xda', dish = { cherry: .9, oem: .9, sa: 1.15, mt3: 1.9, xda: .45 }[prof.id] ?? .8;
  const back = prof.id === 'cherry' || prof.id === 'oem' ? -.9 : 0, rTop = sphere ? 4 : 2.6;
  const top = (x: number, z: number) => { const u = x / (tw / 2), v = z / (td / 2); if (space) return .7 * (1 - v * v) * (sphere ? .6 : 1); const wide = w >= 1.5; return -dish * (sphere ? Math.max(0, 1 - (wide ? u ** 6 : u * u)) * Math.max(0, 1 - v * v) : 1 - Math.abs(u) ** (wide ? 3 : 2)); };
  const rings: P3[][] = [], ring = (rw: number, rd: number, r: number, y: (x: number, z: number) => number, dz = 0) => rings.push(capRing(rw, rd, Math.min(r, rw / 2.01, rd / 2.01)).map(([x, z]) => [x * mm, y(x, z) * mm, (z + dz) * mm] as P3));
  const t = wall, th = h - 1.6 - t * .5;
  // inside, from the ceiling down
  ring(tw * .5, td * .5, 1.5, () => th - 1.2); ring(tw - t * 1.6, td - t * 1.6, 1.6, () => th - 1.6, back); ring(W - 2 * t, D - 2 * t, .7, () => 0); ring(W - 2 * t, D - 2 * t, .7, () => 0);
  ring(W - .3, D - .3, 1, () => 0); ring(W, D, 1.1, () => .2);
  const bulge = round ? 1.5 : .35;
  for (const s of [.25, .5, .75, .93]) { const b = Math.sin(s * Math.PI) * bulge; ring(W + (tw - W) * s + b, D + (td - D) * s + b, 1.1 + (rTop - 1.1) * s, (x, z) => (h - .55 + z * tilt) * s, back * s); }
  const e = round ? 1.5 : .8; // rounded top edge
  for (const [i, y] of [[-.05, -.28], [.3, -.07], [.8, 0]] as const) ring(tw - 2 * e * i, td - 2 * e * i, rTop - i * .3, (x, z) => h + z * tilt + y * e + top(x, z) * Math.max(0, i) * 1.1, back);
  const iw = tw - 1.6 * e, id = td - 1.6 * e; // from the inner edge of the rim
  for (const s of [.9, .76, .58, .38, .17]) ring(iw * s, id * s, rTop * s + .1, (x, z) => h + z * tilt + top(x, z), back);
  return loft(rings);
}
/** Same shape, own patch of the legend picture. */
export function capFor(k: Key, shape: T.BufferGeometry): T.BufferGeometry {
  const g = new T.BufferGeometry(), p = shape.getAttribute('position'); g.setIndex(shape.index); g.setAttribute('position', p); g.setAttribute('normal', shape.getAttribute('normal'));
  const uv = new Float32Array(p.count * 2), fine = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); uv[i * 2] = (k.x + x * .97) / LAYOUT.cols; uv[i * 2 + 1] = 1 - (k.y + z * .97) / LAYOUT.rows; fine[i * 2] = k.x + x + y * .6; fine[i * 2 + 1] = k.y + z + y * .8; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('uv1', new T.BufferAttribute(fine, 2)); return g;
}

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new T.BoxGeometry(w * mm, h * mm, d * mm).translate(x * mm, y * mm, z * mm);
const frustum = (w0: number, d0: number, y0: number, w1: number, d1: number, y1: number, r = .8, dz = 0) => { const R = (w: number, d: number, y: number, z = 0): P3[] => rrect(w, d, r, 2).map(([a, b]) => [a * mm, y * mm, (b + z) * mm]); return loft([R(w0 * .5, d0 * .5, y0), R(w0, d0, y0), R(w0, d0, y0), R(w1, d1, y1, dz), R(w1, d1, y1, dz)]).toNonIndexed(); };
const flat = (g: T.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); n.deleteAttribute('uv'); return n; };
export const switchParts = {
  top: () => mergeGeometries([flat(frustum(15.6, 15.6, 0, 15.6, 15.6, 1)), flat(frustum(14, 14, 1, 10.6, 9.6, 6.4, .8, -.4)), flat(box(5.4, .5, 2.6, 0, 5.2, 5.2))]),
  bottom: () => mergeGeometries([flat(frustum(12.6, 12.6, -5, 13.8, 13.8, -.05)), flat(new T.CylinderGeometry(2 * mm, 1.7 * mm, 3 * mm, 14).translate(0, -6.4 * mm, 0)), flat(box(1.2, 2.6, 4.6, 6.7, -1.6)), flat(box(1.2, 2.6, 4.6, -6.7, -1.6))]),
  stem: () => mergeGeometries([flat(box(7.2, 1.4, 5.6, 0, 6.6)), flat(box(4.1, 3.7, 1.25, 0, 8.9)), flat(box(1.15, 3.7, 4.1, 0, 8.9))]),
  pins: () => mergeGeometries([flat(new T.CylinderGeometry(.75 * mm, .75 * mm, 3.3 * mm, 8).translate(-3.8 * mm, -6.6 * mm, -2.5 * mm)), flat(new T.CylinderGeometry(.75 * mm, .75 * mm, 3.3 * mm, 8).translate(2.5 * mm, -6.6 * mm, -5 * mm))]),
  film: () => { const s = new T.Shape(); path(s, 15.9 * mm, 15.9 * mm, .8 * mm); const h = new T.Path(); path(h, 13.4 * mm, 13.4 * mm, .5 * mm); s.holes.push(h); return lay(new T.ExtrudeGeometry(s, { depth: .3 * mm, bevelEnabled: false }), .0); },
  pad: () => { const s = new T.Shape(); path(s, 14.8 * mm, 14.8 * mm, 1 * mm); for (const [x, y, r] of [[0, 0, 2.3], [-3.8, 2.5, 1.2], [2.5, 5, 1.2]]) { const c = new T.Path(); c.absarc(x * mm, y * mm, r * mm, 0, Math.PI * 2, true); s.holes.push(c); } return lay(new T.ExtrudeGeometry(s, { depth: .45 * mm, bevelEnabled: false, curveSegments: 8 }), 0); },
};
const stabHalf = (k: Key) => (k.w >= 6 ? 50 : 11.94);
export function stabParts() {
  const housings: T.BufferGeometry[] = [], wires: T.BufferGeometry[] = [];
  for (const k of LAYOUT.keys) if (k.stab) {
    const x = keyX(k) / mm, z = keyZ(k) / mm, s = stabHalf(k);
    for (const q of [-s, s]) housings.push(flat(box(6.6, 9, 12.2, x + q, .4, z + .6)), flat(box(3.8, 5.6, 1.2, x + q, 7.2, z)), flat(box(1.15, 5.6, 3.8, x + q, 7.2, z)));
    wires.push(flat(box(2 * s, 1.5, 1.5, x, 1.2, z + 8)), flat(box(1.5, 1.5, 8, x - s, 1.2, z + 4.4)), flat(box(1.5, 1.5, 8, x + s, 1.2, z + 4.4)));
  }
  return { housings: mergeGeometries(housings), wires: mergeGeometries(wires) };
}

function path(p: T.Path, w: number, d: number, r: number, cx = 0, cy = 0) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - d / 2, y1 = cy + d / 2, q = Math.PI / 2;
  p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.absarc(x1 - r, y0 + r, r, -q, 0, false); p.lineTo(x1, y1 - r); p.absarc(x1 - r, y1 - r, r, 0, q, false); p.lineTo(x0 + r, y1); p.absarc(x0 + r, y1 - r, r, q, 2 * q, false); p.lineTo(x0, y0 + r); p.absarc(x0 + r, y0 + r, r, 2 * q, 3 * q, false);
}
/** Extrusions are drawn standing up; lay them flat with their underside at y (mm). */
const lay = (g: T.BufferGeometry, y: number) => g.rotateX(-Math.PI / 2).translate(0, y * mm, 0);
/** Texture coordinates in key units, seen from above, so grain and brushing run the same way on every part. */
function planar(g: T.BufferGeometry, fit = false) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (fit) { uv[i * 2] = x / LAYOUT.cols + .5; uv[i * 2 + 1] = .5 - z / LAYOUT.rows; } else if (Math.abs(n.getX(i)) > .7) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else { uv[i * 2] = x; uv[i * 2 + 1] = Math.abs(n.getZ(i)) > .7 ? y : z; } }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
}
const SHEET_W = LAYOUT.cols + .3, SHEET_D = LAYOUT.rows + .3;
/** A flat sheet with a square hole under every switch. */
export function sheet(top: number, thick: number, hole: number, opt: { bevel?: boolean; stabs?: boolean; w?: number; d?: number; fit?: boolean } = {}) {
  const s = new T.Shape(); path(s, opt.w ?? SHEET_W, opt.d ?? SHEET_D, .12);
  if (hole) for (const k of LAYOUT.keys) {
    const x = keyX(k), y = -keyZ(k), h = new T.Path(); path(h, hole * mm, hole * mm, .4 * mm, x, y); s.holes.push(h);
    if (opt.stabs && k.stab) for (const q of [-1, 1]) { const c = new T.Path(); path(c, 7 * mm, 13.6 * mm, .5 * mm, x + q * stabHalf(k) * mm, y - 1 * mm); s.holes.push(c); }
  }
  const b = opt.bevel ? .12 : 0; return planar(lay(new T.ExtrudeGeometry(s, { depth: (thick - 2 * b) * mm, bevelEnabled: !!b, bevelSize: b * mm, bevelOffset: -b * mm, bevelThickness: b * mm, bevelSegments: 1, curveSegments: 4 }), top - thick + b), opt.fit);
}

/** Openings in the upper case, following the key clusters. */
const M = .055;
const OPEN: [number, number][][] = [
  ...[[0, 1], [2, 6], [6.5, 10.5], [11, 15], [15.25, 18.25]].map(([a, b]) => [[a, 0], [b, 0], [b, 1], [a, 1]] as [number, number][]),
  [[0, 1.25], [15, 1.25], [15, 6.25], [0, 6.25]], [[15.25, 1.25], [18.25, 1.25], [18.25, 3.25], [15.25, 3.25]],
  [[16.25, 4.25], [17.25, 4.25], [17.25, 5.25], [18.25, 5.25], [18.25, 6.25], [15.25, 6.25], [15.25, 5.25], [16.25, 5.25]],
];
function inflate(pts: [number, number][], m: number): [number, number][] { // clockwise on screen, square corners
  return pts.map((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], d = (q: [number, number], r: [number, number]) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]); return [(r[0] - q[0]) / l, (r[1] - q[1]) / l]; }, u = d(a, p), v = d(p, b); return [p[0] + (u[1] + v[1]) * m, p[1] - (u[0] + v[0]) * m]; });
}
const R_CASE = .3, SEAM = -1.6; // the case halves meet here
export function caseTop(): T.BufferGeometry {
  const s = new T.Shape(), bv = .07; path(s, CASE_W, CASE_D, R_CASE);
  for (const o of OPEN) { const h = new T.Path(), q = inflate(o, M + bv * 0).map(([x, y]) => [x - LAYOUT.cols / 2, LAYOUT.rows / 2 - y]); roundPoly(h, q, .05); s.holes.push(h); }
  const lip = .5, slab = lay(new T.ExtrudeGeometry(s, { depth: (Y.rim - lip) * mm - 2 * bv, bevelEnabled: true, bevelSize: bv, bevelOffset: -bv, bevelThickness: bv, bevelSegments: 3, curveSegments: 8 }), lip + bv / mm);
  const k = new T.Shape(); path(k, CASE_W, CASE_D, R_CASE); const i = new T.Path(); path(i, SHEET_W + .06, SHEET_D + .06, .14); k.holes.push(i); // skirt that surrounds the plate
  return mergeGeometries([planar(slab), planar(lay(new T.ExtrudeGeometry(k, { depth: (lip + 1.6) * mm + 2.5 * bv, bevelEnabled: false, curveSegments: 8 }), SEAM))]);
}
function roundPoly(p: T.Path, q: number[][], r: number) {
  q.forEach((c, i) => { const a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length], to = (t: number[]) => { const l = Math.hypot(t[0] - c[0], t[1] - c[1]); return [c[0] + (t[0] - c[0]) / l * r, c[1] + (t[1] - c[1]) / l * r]; }, s = to(a), e = to(b); i ? p.lineTo(s[0], s[1]) : p.moveTo(s[0], s[1]); p.quadraticCurveTo(c[0], c[1], e[0], e[1]); }); p.closePath();
}
/** Local height at which the underside sits flat on the desk once the board is tilted. */
export const underside = (z: number) => Y.bottom * mm + (z - CASE_D / 2) * Math.tan(TILT);
/** Lower case: walls and a floor. The back is deeper, which gives the typing angle. */
export function caseTub(wall: number): T.BufferGeometry {
  const top = SEAM - .08, s = new T.Shape(); path(s, CASE_W, CASE_D, R_CASE);
  const h = new T.Path(), wt = Math.min(.36, Math.max(.2, wall * mm)); path(h, CASE_W - 2 * wt, CASE_D - 2 * wt, .16); s.holes.push(h);
  const wallG = lay(new T.ExtrudeGeometry(s, { depth: (top - Y.floor) * mm, bevelEnabled: false, curveSegments: 8 }), Y.floor);
  const f = new T.Shape(); path(f, CASE_W, CASE_D, R_CASE); const bv = .06, floor = lay(new T.ExtrudeGeometry(f, { depth: (Y.floor - Y.bottom) * mm - bv, bevelEnabled: true, bevelSize: bv, bevelOffset: -bv, bevelThickness: bv, bevelSegments: 2, curveSegments: 8 }), Y.bottom + bv / mm);
  const p = floor.getAttribute('position'); for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < (Y.bottom + 1.3) * mm) p.setY(i, underside(p.getZ(i)) + (y - Y.bottom * mm)); else p.setY(i, Y.floor * mm); }
  floor.computeVertexNormals(); return mergeGeometries([planar(wallG), planar(floor)]);
}
export function weight() { const s = new T.Shape(); path(s, 8.6, 2.2, .2); return planar(lay(new T.ExtrudeGeometry(s, { depth: 2.2 * mm, bevelEnabled: true, bevelSize: .03, bevelOffset: -.03, bevelThickness: .03, bevelSegments: 2 }), 0)); }
/** The hardware that shows how the plate is held. */
export function mountParts(kind: string): T.BufferGeometry | null {
  const g: T.BufferGeometry[] = [], w = SHEET_W / mm, d = SHEET_D / mm;
  if (kind === 'gasket') { for (const x of [-.36, -.12, .12, .36]) for (const z of [-1, 1]) g.push(flat(box(26, 3.4, 3.6, x * w, -.75, z * (d / 2 + .3)))); for (const x of [-1, 1]) for (const z of [-.22, .22]) g.push(flat(box(3.6, 3.4, 16, x * (w / 2 + .3), -.75, z * d))); }
  else if (kind === 'top') for (const x of [-.38, 0, .38]) for (const z of [-1, 1]) g.push(flat(box(15, 1.5, 5, x * w, -.75, z * (d / 2 + .6))), flat(new T.CylinderGeometry(2.6 * mm, 2.6 * mm, 1.6 * mm, 18).translate(x * w * mm, .7 * mm, z * (d / 2 + .7) * mm)));
  else if (kind === 'oring') { const c = new T.CatmullRomCurve3(rrect(w + 1.4, d + 1.4, 4, 6).flatMap(([a, b], i, all) => { const n = all[(i + 1) % all.length], far = Math.hypot(n[0] - a, n[1] - b) > 20; return far ? [0, .25, .5, .75].map(t => new T.Vector3((a + (n[0] - a) * t) * mm, -.75 * mm, (b + (n[1] - b) * t) * mm)) : [new T.Vector3(a * mm, -.75 * mm, b * mm)]; }), true, 'centripetal'); g.push(flat(new T.TubeGeometry(c, 260, 1.7 * mm, 8, true))); }
  return g.length ? mergeGeometries(g) : null;
}
/** Tray-mount posts rise from the case floor to the PCB. */
export function posts() { return mergeGeometries([[.08, .28], [.36, .3], [.64, .3], [.92, .28], [.2, .72], [.5, .74], [.82, .72]].map(([u, v]) => flat(new T.CylinderGeometry(2.4 * mm, 3 * mm, 4.7 * mm, 14).translate((u - .5) * LAYOUT.cols, (Y.floor + 2.35) * mm, (v - .5) * LAYOUT.rows)))); }
