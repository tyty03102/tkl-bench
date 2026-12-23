/** Runs every test at once, each in its own process. */
import { spawn } from 'node:child_process';
const jobs = [['caps.ts'], ['prices.ts'], ['parts.ts'], ['holdout.ts'], ['real.ts'], ['boards.ts'], ['fresh.ts'], ...[0, 1, 2, 3].map(i => ['random.ts', String(i), '4', '400'])];
const res = await Promise.all(jobs.map(j => new Promise<{ j: string; out: string; code: number }>(ok => { let out = ''; const p = spawn(process.execPath, [new URL(j[0], import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1').replaceAll('%20', ' '), ...j.slice(1)]); p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', code => ok({ j: j.join(' '), out, code: code ?? 1 })); })));
for (const r of res) console.log(`\n== ${r.j} ${r.code ? 'FAILED' : 'passed'}\n${r.out.trimEnd()}`);
process.exitCode = res.some(r => r.code) ? 1 : 0;
