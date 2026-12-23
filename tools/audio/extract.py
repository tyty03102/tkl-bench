"""Cut the licensed keyboard recordings into per-key press and return clips.

usage: python -I extract.py <raw dir> <freesound dir> <clip cache dir>

Mechvibes packs give a time window per key; inside it we locate the landing (bottom-out) and
the top-out (key return) and split at the quietest point between them. MX Clear comes from a
continuous recording, so isolated press/return pairs are found by onset detection.
Clips are written as float32 .npz at 48 kHz; build_assets.py turns them into web assets.
"""
import json, os, sys
import numpy as np, soundfile as sf
from concurrent.futures import ProcessPoolExecutor
from scipy.signal import butter, find_peaks, sosfiltfilt, resample_poly
from fractions import Fraction

SR = 48000
PACKS = {  # clip set -> folder
    'mx-black-abs': 'cherrymx-black-abs', 'mx-black-pbt': 'cherrymx-black-pbt',
    'mx-blue-abs': 'cherrymx-blue-abs', 'mx-blue-pbt': 'cherrymx-blue-pbt',
    'mx-brown-abs': 'cherrymx-brown-abs', 'mx-brown-pbt': 'cherrymx-brown-pbt',
    'mx-red-abs': 'cherrymx-red-abs',
    'eg-purple': 'eg-crystal-purple', 'eg-oreo': 'eg-oreo',
}

def load(path):
    x, sr = sf.read(path, always_2d=True)
    x = x.mean(1)
    if sr != SR:
        f = Fraction(SR, sr); x = resample_poly(x, f.numerator, f.denominator)
    return sosfiltfilt(butter(2, 45, 'hp', fs=SR, output='sos'), x)

def env(x, ms=1.0):
    h = sosfiltfilt(butter(2, 250, 'hp', fs=SR, output='sos'), x)
    n = int(SR * ms / 1000); w = np.hanning(2 * n + 1); w /= w.sum()
    return np.sqrt(np.convolve(h * h, w, 'same') + 1e-14)

def onset(e, peak, back_ms=6, frac=.18):
    """Walk back from an envelope peak to where the hit starts."""
    lo = max(0, peak - int(back_ms * SR / 1000)); i = peak
    while i > lo and e[i] > frac * e[peak]: i -= 1
    return i

def fade(c, tail=.012, head=.0008):
    c = c.copy(); h = int(head * SR); t = min(int(tail * SR), len(c) // 3)
    c[:h] *= np.linspace(0, 1, h); c[-t:] *= np.cos(np.linspace(0, np.pi / 2, t)) ** 2
    return c

def cut(x, e, a, hit, end, lead_ms=34):
    s = max(0, min(max(a, hit - int(lead_ms * SR / 1000)), hit - 24))
    return fade(x[s:end]), int(hit - s)

def trim_tail(x, e, start, end, floor):
    """End where the ring has sunk into the recording's own noise floor."""
    n = int(.008 * SR); i = start + int(.05 * SR)
    while i < end and e[i:i + n].mean() > floor * 1.8: i += n // 2
    return min(end, i + int(.012 * SR))

def split_window(x, e, a, b, nxt, floor):
    ms = SR // 1000; b = min(b, nxt - 4 * ms); n = b - a
    seg = e[a:b]
    # the return hit is the strongest peak in the last part, the landing the strongest before it
    lo, hi = int(n * .52), n
    rel = a + lo + int(np.argmax(seg[lo:hi]))
    ph = a + int(np.argmax(seg[: int(n * .50)]))
    # quietest 6 ms between the two events is where the finger lifts
    w = 6 * ms; gap = e[ph + 12 * ms: rel - 6 * ms]
    if len(gap) > 2 * w:
        valley = ph + 12 * ms + int(np.argmin(np.convolve(gap, np.ones(w) / w, 'valid'))) + w // 2
    else: valley = (ph + rel) // 2
    valley = min(valley, onset(e, rel) - 2 * ms)
    if valley - onset(e, ph) < 25 * ms: valley = -1  # events too close to separate: skip this take
    end = trim_tail(x, e, rel, min(b + int(.16 * SR), nxt - 4 * ms, len(x)), floor)
    return ph, valley, rel, end

def pack(args):
    raw, name, folder, out = args
    x = load(f'{raw}/{folder}/a.ogg'); e = env(x)
    d = json.load(open(f'{raw}/{folder}/config.json', encoding='utf8'))['definitions']
    floor = np.percentile(e, 10)
    wins = {k: (int(v['timing'][0][0] * SR / 1000), int(v['timing'][-1][1] * SR / 1000)) for k, v in d.items() if v.get('timing')}
    starts = np.array(sorted({a for a, _ in wins.values()}))
    res, meta, seen = {}, {}, {}
    for k, (a, b) in wins.items():
        near = [s for s in seen if abs(s - a) < SR * .04]
        if near: meta[k] = {'same': seen[near[0]]}; continue
        seen[a] = k
        later = starts[starts > a + SR * .06]; nxt = int(later[0]) if len(later) else len(x)
        # some packs start the window on the hit itself: reach back for the travel part, but not into the previous key
        prev = max([wb for wa, wb in wins.values() if wa < a - SR * .04], default=0)
        a = max(a - int(.036 * SR), min(prev + int(.012 * SR), a - 240), 0)
        ph, va, re, end = split_window(x, e, a, min(b, len(x)), nxt, floor)
        if va < 0 or end - re < 25 * 48: meta[k] = {'bad': [int(v) // 48 for v in (ph - a, va - a, re - a, end - a)]}; continue
        p, ptail = cut(x, e, a, onset(e, ph), va)
        r, rtail = cut(x, e, va, onset(e, re), end, 26)
        res[k + '/p'], res[k + '/r'] = p.astype('f4'), r.astype('f4')
        meta[k] = {'p': ptail, 'r': rtail, 'pp': float(abs(p).max()), 'rp': float(abs(r).max())}
    np.savez(f'{out}/{name}.npz', **res); json.dump(meta, open(f'{out}/{name}.json', 'w'))
    P = [m for m in meta.values() if 'p' in m]
    db = lambda v: 20 * np.log10(np.median(v))
    return (f'{name:13s} keys {len(meta)} unique {len(P)} bad { {k: v["bad"] for k, v in meta.items() if "bad" in v} } press {db([m["pp"] for m in P]):.1f} dB return {db([m["rp"] for m in P]):.1f} dB'
            f' travel {np.median([m["p"] for m in P])/48:.0f} ms len {np.median([len(v) for k,v in res.items() if k.endswith("/p")])/48:.0f}/{np.median([len(v) for k,v in res.items() if k.endswith("/r")])/48:.0f} ms')

def clear(args):
    """MX Clear: find a landing and return that stand alone in a continuous recording."""
    fs, out = args; res, meta, i = {}, {}, 0
    for n in ('412925', '412926'):
        x = load(f'{fs}/{n}.ogg'); e = env(x); d = 20 * np.log10(e[::48]); floor = np.percentile(e, 20)
        pk, _ = find_peaks(d, height=-34, distance=40)
        for a, b in zip(pk, pk[1:]):
            if not 60 <= b - a <= 260 or d[a] < -27: continue
            if d[max(0, a - 260): a - 45].max(initial=-99) > -45 or d[b + 45: b + 190].max(initial=-99) > -42: continue
            if d[a + 30: b - 45].max(initial=-99) > -36: continue
            A = a * 48 - 48 + int(np.argmax(e[a * 48 - 48: a * 48 + 48])); B = b * 48
            va = A + 24 * 48 + int(np.argmin(np.convolve(e[A + 24 * 48: B - 6 * 48], np.ones(288) / 288, 'valid'))) + 144
            end = trim_tail(x, e, B, min(B + 190 * 48, len(x)), floor)
            p, pt = cut(x, e, 0, onset(e, A), va); r, rt = cut(x, e, va, onset(e, B), end, 26)
            k = f'v{i}'; i += 1
            res[k + '/p'], res[k + '/r'] = p.astype('f4'), r.astype('f4')
            meta[k] = {'p': pt, 'r': rt, 'pp': float(abs(p).max()), 'rp': float(abs(r).max()), 'src': n, 't': a / 1000}
    np.savez(f'{out}/mx-clear.npz', **res); json.dump(meta, open(f'{out}/mx-clear.json', 'w'))
    return f'mx-clear      isolated strokes {i}'

if __name__ == '__main__':
    raw, fs, out = sys.argv[1:4]
    with ProcessPoolExecutor(4) as ex:
        c = ex.submit(clear, (fs, out))
        for r in ex.map(pack, [(raw, n, f, out) for n, f in PACKS.items()]): print(r)
        print(c.result())
