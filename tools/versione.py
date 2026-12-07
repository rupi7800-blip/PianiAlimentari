#!/usr/bin/env python3
"""Aggiorna il numero di versione di css/js in index.html (?v=N), così i telefoni scaricano i file nuovi.
Uso: python3 tools/versione.py   (da lanciare dopo ogni modifica a js/ o css/)"""
import re, pathlib
p = pathlib.Path(__file__).resolve().parent.parent / "index.html"
t = p.read_text(encoding="utf-8")
n = max([int(x) for x in re.findall(r"\?v=(\d+)", t)] + [0]) + 1
t = re.sub(r"((?:stile\.css|app\.js))\?v=\d+", rf"\1?v={n}", t)
p.write_text(t, encoding="utf-8")
print("versione", n)
