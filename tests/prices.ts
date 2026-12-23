/** Every option that costs money has a price, and every total is a sensible number. */
import { FIELDS, PRESETS, STOCK, randomBuild } from '../src/build.ts';
import { price, total } from '../src/data/prices.ts';
let bad = 0;
for (const f of FIELDS) for (const o of f.options) {
  const p = price(STOCK, f.key, o.id), free = f.key === 'caseColor' || f.key === 'capColor';
  if (free ? p !== null : !Number.isFinite(p) || p! < 0) { bad++; console.log('FAIL no price for', f.key, o.id, p); }
}
for (let i = 0; i < 2000; i++) { const t = total(randomBuild()); if (!(t > 60 && t < 700)) { bad++; console.log('FAIL odd total', t); } }
for (const p of PRESETS) console.log(p.name.padEnd(8), '~$' + total(p.build));
console.log(bad ? `FAIL ${bad} problems` : 'ok   every option has a price');
process.exitCode = bad ? 1 : 0;
