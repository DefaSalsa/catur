#!/usr/bin/env python3
"""Membuat ikon aplikasi Catur (PNG): raja pink di atas latar putih.
Butuh: Pillow dan font DejaVu Sans (untuk bentuk bidak).   python3 tools/gen_icon.py
"""
import os
from PIL import Image, ImageDraw, ImageFont

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
PINK = '#ec4899'
EDGE = '#e4e4e7'          # garis tipis agar ikon putih tetap terlihat di layar putih
CH = '\u265a'             # raja
RES = os.path.join(os.path.dirname(__file__), '..', 'app', 'src', 'main', 'res')


def render(size, round_):
    k = 4; S = size * k
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    e = max(2, int(S * 0.012))
    box = (0, 0, S - 1, S - 1)
    if round_:
        d.ellipse(box, fill=EDGE); d.ellipse((e, e, S - 1 - e, S - 1 - e), fill='#ffffff')
    else:
        r = int(S * 0.22)
        d.rounded_rectangle(box, radius=r, fill=EDGE)
        d.rounded_rectangle((e, e, S - 1 - e, S - 1 - e), radius=r - e, fill='#ffffff')
    fnt = ImageFont.truetype(FONT, int(S * 0.66))
    l, t, r_, b = fnt.getbbox(CH)
    d.text((S / 2 - (l + r_) / 2, S / 2 - (t + b) / 2), CH, font=fnt, fill=PINK)
    return img.resize((size, size), Image.LANCZOS)


for dens, px in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
    for nm, rd in (('ic_launcher', False), ('ic_launcher_round', True)):
        p = os.path.join(RES, 'mipmap-' + dens, nm + '.png')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        render(px, rd).save(p)
render(512, False).save(os.path.join(os.path.dirname(__file__), '..', 'icon.png'))
print('ok')
