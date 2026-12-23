/** Every keycap shape, checked for folded or inside-out faces on its visible top. */
import { capGeometry } from '../src/scene/geometry.ts';
import { PROFILES, THICKNESS } from '../src/data/parts.ts';
import { LAYOUT } from '../src/data/layout.ts';
const RING = 28; let shapes = 0, bad = 0;
for (const p of PROFILES) for (const t of THICKNESS) for (const id of new Set(LAYOUT.keys.map(k => `${k.w}/${k.row}/${k.code === 'Space'}`))) {
  const [w, r, sp] = id.split('/'), g = capGeometry(+w, +r, p, t.mm, sp === 'true'), P = g.getAttribute('position'), I = g.index!, top = P.count - 1; let folds = 0; shapes++;
  for (let i = 0; i < I.count; i += 3) {
    const v = [0, 1, 2].map(j => I.getX(i + j)); if (Math.floor(Math.min(...v) / RING) < 10) continue; const [a, b, c] = v.map(k => [P.getX(k), P.getY(k), P.getZ(k)]);
    const u = b.map((x, k) => x - a[k]), q = c.map((x, k) => x - a[k]), n = [u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]], l = Math.hypot(...n); if (l > 1e-7 && n[1] / l < .02) folds++;
  }
  if ((P.count - 1) % RING || top < 1) throw new Error('ring size changed'); if (folds) { bad++; console.log('folded', p.id, t.id, id, folds); }
}
console.log(`${shapes} keycap shapes, ${bad} with folded faces`); if (bad) process.exit(1);
