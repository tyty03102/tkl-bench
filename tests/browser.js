// Paste into the console of the running page (or run through a browser tool). Measures, on the real audio output:
//  - time from a key event to the first audible sample, in the app and at the device
//  - gaps, clicks or overloads during fast overlapping typing
window.audioTest = async (n = 120, gapMs = 45, holdMs = 95) => {
  const p = bench.player, ctx = p.ctx, SR = ctx.sampleRate; await ctx.resume();
  const code = `registerProcessor('rec', class extends AudioWorkletProcessor { process(i, o) { const x = i[0][0], y = i[0][1] ?? x; this.port.postMessage({ f: currentFrame, l: x ? x.slice() : null, r: y ? y.slice() : null }); return true; } })`;
  if (!window.recReady) { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); window.recReady = true; }
  const node = new AudioWorkletNode(ctx, 'rec', { numberOfOutputs: 1 }), blocks = []; node.port.onmessage = e => blocks.push(e.data); p.out.connect(node); node.connect(ctx.destination);
  const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(150);
  const ev = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, key: c.slice(-1).toLowerCase(), bubbles: true })), out = {};
  // single presses, far apart
  const app = [], heard = [], land = [];
  for (let i = 0; i < 24; i++) {
    const c = 'Key' + 'ASDFJKLGHERT'[i % 12], from = blocks.length; const t = performance.now(), ct = ctx.currentTime; ev('keydown', c); const ts = ctx.getOutputTimestamp();
    await wait(130 + (i * 37) % 23); const seg = blocks.slice(from); let f = -1, peak = 0, pf = 0;
    for (const b of seg) if (b.l) for (let k = 0; k < b.l.length; k++) { const a = Math.max(Math.abs(b.l[k]), Math.abs(b.r[k])); if (a > peak) { peak = a; pf = b.f + k; } }
    for (const b of seg) if (b.l && f < 0) for (let k = 0; k < b.l.length; k++) if (Math.max(Math.abs(b.l[k]), Math.abs(b.r[k])) > peak * .05) { f = b.f + k; break; }
    const tail = ctx.getOutputTimestamp(), base = tail.performanceTime - tail.contextTime * 1000; // when a context time reaches the device
    app.push((f / SR - ct) * 1000); heard.push(f / SR * 1000 + base - t); land.push((pf - f) / SR * 1000); ev('keyup', c); await wait(120);
  }
  const q = (a, k) => +[...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(k * a.length))].toFixed(1);
  out.first_sound_after_key_ms = { median: q(app, .5), worst: q(app, 1), at_device_median: q(heard, .5), at_device_worst: q(heard, 1) }; out.first_sound_to_peak_ms = q(land, .5);
  out.handler_ms = p.latency();
  // Fast overlapping typing while the 3D board redraws as fast as it can. A steady tone runs through the same audio thread:
  // one lost or repeated sample would break its phase.
  const tone = ctx.createOscillator(), quiet = ctx.createGain(), probe = new AudioWorkletNode(ctx, 'rec', { numberOfOutputs: 1 }), tb = []; tone.frequency.value = 440; quiet.gain.value = 1; probe.port.onmessage = e => tb.push(e.data.l); tone.connect(probe); probe.connect(ctx.destination); tone.start(); await wait(100);
  const st = () => ctx.playbackStats ? { e: ctx.playbackStats.underrunEvents, d: ctx.playbackStats.underrunDuration } : null, s0 = st(), from = blocks.length, tf = tb.length, before = p.stats.count, draws = []; let on = true, missed = 0, voices = 0;
  const draw = () => { if (!on) return; const t = performance.now(); bench.view.need = true; bench.view.tick(t); draws.push(performance.now() - t); setTimeout(draw, Math.max(0, 16 - (performance.now() - t))); }; draw();
  const play = p.play.bind(p); p.play = (...a) => { const r = play(...a); if (!r) missed++; return r; };
  const keys = 'thequickbrownfoxjumpsoverthelazydog'.toUpperCase();
  await Promise.all([...Array(n)].map(async (_, i) => { await wait(i * gapMs); const c = i % 7 === 6 ? 'Space' : 'Key' + keys[i % keys.length]; ev('keydown', c); voices = Math.max(voices, p.voices.size); await wait(holdMs); ev('keyup', c); })); await wait(300); on = false; delete p.play;
  let peak = 0; for (const b of blocks.slice(from)) if (b.l) for (let k = 0; k < b.l.length; k++) peak = Math.max(peak, Math.abs(b.l[k]), Math.abs(b.r[k]));
  const tn = tb.slice(tf).flatMap(x => x ? [...x] : Array(128).fill(0)), w = 2 * Math.cos(2 * Math.PI * 440 / SR); let bad = 0; for (let i = 2; i < tn.length; i++) if (Math.abs(tn[i] - w * tn[i - 1] + tn[i - 2]) > 2e-3) bad++; // a sine obeys x[n] = 2cos(w)x[n-1] - x[n-2]
  const s1 = st(); tone.stop(); probe.disconnect();
  out.fast_typing = { keys: n, per_second: +(1000 / gapMs).toFixed(1), most_sounds_at_once: voices, started: p.stats.count - before, missed, broken_tone_samples: bad, tone_samples_checked: tn.length, underruns_reported_by_browser: s0 && { events: s1.e - s0.e, seconds: s1.d - s0.d }, peak: +peak.toFixed(3), draws: draws.length, draw_ms: { median: q(draws, .5), worst: q(draws, 1) }, handler_ms: p.latency().handler };
  p.out.disconnect(node); node.disconnect(); return out;
};
