#!/usr/bin/env python3
"""Disegna le icone dell'app (icone/*.png). Uso: python3 tools/icone.py   (serve Pillow)"""
import pathlib
from PIL import Image, ImageDraw

DEST = pathlib.Path(__file__).resolve().parent.parent / "icone"
VERDE, BIANCO = (58, 125, 90), (255, 255, 255)


def bez(p0, p1, p2, p3, n=80):
    return [((1-t)**3*p0[0] + 3*(1-t)**2*t*p1[0] + 3*(1-t)*t**2*p2[0] + t**3*p3[0],
             (1-t)**3*p0[1] + 3*(1-t)**2*t*p1[1] + 3*(1-t)*t**2*p2[1] + t**3*p3[1]) for t in [i/n for i in range(n+1)]]


def icona(lato, angoli, scala):
    """Ciotola con vapore (come l'icona del sito). scala = quanto occupa il disegno; angoli = raggio arrotondato (0 = pieno)"""
    k = 4; L = lato*k
    im = Image.new("RGBA", (L, L), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, L-1, L-1], radius=int(L*angoli), fill=VERDE) if angoli else d.rectangle([0, 0, L, L], fill=VERDE)
    u = L/32*scala; ox = L/2 - 16*u; oy = L/2 - 14*u  # il disegno (centro circa 16,14) al centro
    P = lambda x, y: (ox + x*u, oy + y*u)
    d.pieslice([*P(9, 11), *P(23, 25)], 0, 180, fill=BIANCO)
    w = max(1, int(1.8*u))
    for pts in (bez(P(16, 8), P(16, 11), P(14, 12), P(14, 14)), bez(P(18, 8), P(18, 11), P(20, 12), P(20, 14))):
        for x, y in pts: d.ellipse([x-w/2, y-w/2, x+w/2, y+w/2], fill=BIANCO)   # tondini lungo la curva: tratto liscio
    return im.resize((lato, lato), Image.LANCZOS)


DEST.mkdir(exist_ok=True)
icona(192, 0.22, 1.0).save(DEST/"icona-192.png")
icona(512, 0.22, 1.0).save(DEST/"icona-512.png")
icona(512, 0, 0.7).save(DEST/"icona-maschera-512.png")   # a tutto campo, disegno nella zona sicura
icona(180, 0, 0.8).convert("RGB").save(DEST/"icona-apple-180.png")  # iOS vuole lo sfondo pieno
print("icone create in", DEST)
