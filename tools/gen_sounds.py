#!/usr/bin/env python3
"""Membuat efek suara Catur (sintesis, tanpa file audio luar) dan menulisnya
sebagai data-URI ke app/src/main/assets/www/js/sfx-data.js.
Jalankan ulang:  python3 tools/gen_sounds.py
"""
import base64, io, math, os, random, wave

R = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'app', 'src', 'main', 'assets', 'www', 'js', 'sfx-data.js')


def buf(sec):
    return [0.0] * int(R * sec)


def mix(dst, src, at=0.0, gain=1.0):
    o = int(R * at)
    for i, v in enumerate(src):
        if o + i < len(dst):
            dst[o + i] += v * gain


def tok(freq, dur, decay, noise, seed=1):
    """Bunyi 'tok' bidak kayu: nada rendah meluruh + sedikit derau."""
    rnd = random.Random(seed)
    n = int(R * dur)
    out, y = [], 0.0
    for i in range(n):
        t = i / R
        body = math.sin(2 * math.pi * freq * t) * math.exp(-t * decay)
        body += 0.35 * math.sin(2 * math.pi * freq * 2.31 * t) * math.exp(-t * decay * 1.7)
        y += 0.3 * (rnd.uniform(-1, 1) - y)
        click = y * math.exp(-t * decay * 3.5) * noise
        a = min(1.0, t / 0.002)
        out.append((body * 0.7 + click) * a)
    return out


def note(freq, dur, decay=7.0, harm=0.25):
    n = int(R * dur)
    out = []
    for i in range(n):
        t = i / R
        a = min(1.0, t / 0.006)
        e = math.exp(-t * decay)
        out.append((math.sin(2 * math.pi * freq * t) + harm * math.sin(4 * math.pi * freq * t)) * e * a)
    return out


def finish(b, peak=0.85):
    m = max(1e-9, max(abs(v) for v in b))
    f = int(R * 0.01)
    for i in range(min(f, len(b))):
        b[-1 - i] *= i / f
    return [max(-1.0, min(1.0, v / m * peak)) for v in b]


def wav_uri(samples):
    bio = io.BytesIO()
    w = wave.open(bio, 'wb')
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(R)
    w.writeframes(b''.join(int(v * 32767).to_bytes(2, 'little', signed=True) for v in samples))
    w.close()
    return 'data:audio/wav;base64,' + base64.b64encode(bio.getvalue()).decode()


def seq(notes, total, step, decay=7.0, gain=1.0):
    b = buf(total)
    for i, f in enumerate(notes):
        mix(b, note(f, 0.5, decay), i * step, gain)
    return b


S = {}
S['move'] = finish(tok(190, 0.11, 38, 0.55, 1), 0.8)
S['capture'] = finish(tok(150, 0.17, 26, 0.9, 2), 0.95)
b = buf(0.28); mix(b, tok(190, 0.11, 38, 0.55, 3), 0.0); mix(b, tok(230, 0.11, 38, 0.55, 4), 0.12)
S['castle'] = finish(b, 0.85)
b = buf(0.36); mix(b, note(988, 0.15, 14), 0.0); mix(b, note(988, 0.2, 12), 0.13)
S['check'] = finish(b, 0.8)
S['promote'] = finish(seq([392, 523, 784], 0.45, 0.075, 9), 0.85)
S['win'] = finish(seq([523, 659, 784, 1047], 0.95, 0.14, 4.5), 0.9)
S['lose'] = finish(seq([392, 311, 262, 196], 1.0, 0.16, 4.5), 0.85)
S['draw'] = finish(seq([440, 349], 0.7, 0.18, 5), 0.8)
S['notify'] = finish(seq([880, 1319], 0.4, 0.09, 9), 0.8)

lines = ['/* Dibuat oleh tools/gen_sounds.py - jangan diedit manual */', 'window.SFX = {']
keys = list(S)
for i, k in enumerate(keys):
    lines.append("  %s: '%s'%s" % (k, wav_uri(S[k]), ',' if i < len(keys) - 1 else ''))
lines.append('};')
with open(OUT, 'w') as f:
    f.write('\n'.join(lines) + '\n')
print('ok', os.path.getsize(OUT), 'bytes')
