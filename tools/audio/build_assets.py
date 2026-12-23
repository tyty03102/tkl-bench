"""Turn clip caches into web assets: one FLAC per clip set plus a JSON index.

usage: python -I build_assets.py <clip cache dir> <public/audio dir>

Every set is scaled so its median letter-key landing has the same loudness, then clips are laid
end to end. The index stores [start, length, hit] in samples for each key's press and return.
"""
import json, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt

SR = 48000
TKL = '''Escape F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 PrintScreen ScrollLock Pause
Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace Insert Home PageUp
Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash Delete End PageDown
CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter
ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight ArrowUp
ControlLeft MetaLeft AltLeft Space AltRight MetaRight ContextMenu ControlRight ArrowLeft ArrowDown ArrowRight'''.split()
SETS = ['mx-black-abs', 'mx-black-pbt', 'mx-blue-abs', 'mx-blue-pbt', 'mx-brown-abs', 'mx-brown-pbt', 'mx-red-abs', 'eg-purple', 'eg-oreo', 'mx-clear']
ALIAS = {'MetaRight': ['MetaRight', 'MetaLeft'], 'ContextMenu': ['ContextMenu', 'AltRight']}
hp = butter(2, 250, 'hp', fs=SR, output='sos')

def first_strong(c, hit):
    """On clicky switches the click comes first and is as loud as the landing: start from it."""
    h = sosfiltfilt(hp, c); e = np.sqrt(np.convolve(h * h, np.ones(48) / 48, 'same'))
    i = np.where(e > .3 * e.max())[0][0]
    return int(max(0, i - 24))

def energy(c): return np.sqrt(np.sum(sosfiltfilt(hp, c)[:4800] ** 2) / 4800)

def main(src, dst):
    index = {}
    for name in SETS:
        z = np.load(f'{src}/{name}.npz'); meta = json.load(open(f'{src}/{name}.json'))
        clips = {}
        keys = [k for k in meta if k[0] == 'v'] if name == 'mx-clear' else TKL
        for k in keys:
            for cand in ALIAS.get(k, [k]):
                m = meta.get(cand)
                if m and 'same' in m: cand = m['same']; m = meta[cand]
                if m and 'p' in m: clips[k] = (z[cand + '/p'].astype(float), z[cand + '/r'].astype(float), m['p'], m['r']); break
        letters = [k for k in clips if k.startswith('Key') or k[0] == 'v']
        ref = np.median([energy(clips[k][0]) for k in letters]); g = .05 / ref
        flat = [int(np.sum((abs(clips[k][0]) > .985 * abs(clips[k][0]).max()) & (abs(clips[k][0]) > .97))) for k in letters]
        # one take far louder or softer than its neighbours is finger force, not position: pull it most of the way in
        out, idx, pos, seen = [], {}, 0, {}
        for k, (p, r, hp_, hr) in clips.items():
            dev = energy(p) / ref; lim = np.clip(dev, .75, 1.35) if k in letters or len(k) > 5 else dev
            gg = g * (lim / dev if k != 'Space' else 1)
            if 'blue' in name: hp_ = first_strong(p, hp_)
            row = []
            for c, h in ((p, hp_), (r, hr)):
                c = c * gg; key = (len(c), round(float(c.sum()), 9))
                if key in seen: row += seen[key]; continue
                seen[key] = [pos, len(c), h]; row += seen[key]; out.append(c); pos += len(c)
            idx[k] = row
        x = np.concatenate(out); pk = abs(x).max(); s = min(1, .98 / pk)
        rng = np.random.default_rng(1); x = x * s + (rng.random(len(x)) - rng.random(len(x))) / 65536
        sf.write(f'{dst}/{name}.flac', x, SR, subtype='PCM_16')
        index[name] = {'scale': 1 / s, 'keys': idx}
        print(f'{name:13s} {len(idx):3d} keys {pos/SR:5.1f}s gain {20*np.log10(g):5.1f} dB scale {s:.2f} letters with flat tops {sum(f > 3 for f in flat)}/{len(flat)}')
    json.dump(index, open(f'{dst}/index.json', 'w'), separators=(',', ':'))

main(*sys.argv[1:3])
