/** Picks how widely the recordings vote. Prints hold-out error for a few widths. */
import { loadBank, median } from './lib.ts'; import { holdout } from './holdout.ts'; import { VOTE } from '../src/audio/model.ts';
const bank = await loadBank(['mx-red-abs','mx-black-abs','mx-brown-abs','mx-blue-abs','eg-purple','eg-oreo','mx-clear','mx-brown-pbt']);
const [w, f] = process.argv.slice(2).map(Number); VOTE.width = w; VOTE.floor = f; const r = await holdout(bank, false), m = (k: string) => median(r.map((x: any) => Math.abs(x[k]))).toFixed(2);
console.log(`width ${w} floor ${f}: pitch ${m('dPitch')} st bright ${m('dBright')} dB decay ${m('dDecay')} ms spec ${m('spec')} | board ${m('bPitch')} ${m('bBright')} ${m('bDecay')} ${m('bSpec')}`);
