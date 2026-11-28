#!/usr/bin/env python3
"""Posune data ve vzorových kartách pacientů na zadaný den (výchozí: dnes).

Vzory jsou v ../backend/sample-patients (pobyt začíná v pondělí 23. 11. 2026).
Výsledek jde do karty/ ve frontendu: stejné karty, jen všechny časy, data v textech
(„do 24. 11.“) i dny v týdnu („pondělí 23. 11.“) jsou posunuté o stejný počet dní,
takže 23. 11. = zadaný den. Originály v backendu se nemění (čtou je testy backendu).

    python3 scripts/posun_karty.py               # den 1 = dnes
    python3 scripts/posun_karty.py 2026-11-29    # den 1 = 29. 11. 2026
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

FRONTEND = Path(__file__).resolve().parent.parent
VZORY = FRONTEND.parent / 'backend' / 'sample-patients'
VYSTUP = FRONTEND / 'karty'
DEN1 = dt.date(2026, 11, 23)  # první den pobytu ve vzorech
# Pole, která popisují vznik dat (např. „kartu zkontroloval garant 20. 11. 2026“), neposouváme.
NEPOSOUVAT = {'upozorneni', 'jak_cist'}
DNY = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle']

ISO = re.compile(r'(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(?::\d{2})?)?')
# „pondělí 23. 11.“, „23. 11. 2026“, „24. 11.“ (den v týdnu i rok jsou nepovinné)
TEXT = re.compile(r'(?:(' + '|'.join(DNY) + r')\s+)?\b(\d{1,2})\.\s?(\d{1,2})\.(\s?\d{4})?')


def posun_iso(m, dni):
    d = dt.date(int(m[1]), int(m[2]), int(m[3])) + dt.timedelta(days=dni)
    return d.isoformat() + (m[4] or '')


def posun_text(m, dni, rok):
    den, mesic = int(m[2]), int(m[3])
    if not (1 <= den <= 31 and 1 <= mesic <= 12):
        return m[0]
    r = int(m[4]) if m[4] else rok
    try:
        d = dt.date(r, mesic, den) + dt.timedelta(days=dni)
    except ValueError:
        return m[0]
    vysledek = f'{d.day}. {d.month}.' + (f' {d.year}' if m[4] else '')
    return (DNY[d.weekday()] + ' ' if m[1] else '') + vysledek


def posun(hodnota, dni, klic=None):
    if klic in NEPOSOUVAT:
        return hodnota
    if isinstance(hodnota, dict):
        # klíče v „dny“ jsou data („2026-11-23“)
        return {ISO.sub(lambda m: posun_iso(m, dni), k) if klic == 'dny' else k: posun(v, dni, k) for k, v in hodnota.items()}
    if isinstance(hodnota, list):
        return [posun(v, dni, klic) for v in hodnota]
    if isinstance(hodnota, str):
        s = ISO.sub(lambda m: posun_iso(m, dni), hodnota)
        return TEXT.sub(lambda m: posun_text(m, dni, DEN1.year), s)
    return hodnota


def main():
    cil = dt.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else dt.date.today()
    dni = (cil - DEN1).days
    VYSTUP.mkdir(exist_ok=True)
    for vzor in sorted(VZORY.glob('pacient_*.json')):
        karta = posun(json.loads(vzor.read_text()), dni)
        (VYSTUP / vzor.name).write_text(json.dumps(karta, ensure_ascii=False, indent=2) + '\n')
        print(f'{vzor.name}: posunuto o {dni:+d} dní')
    print(f'Hotovo: den 1 pobytu = {DNY[cil.weekday()]} {cil.day}. {cil.month}. {cil.year}, karty jsou v {VYSTUP}')


if __name__ == '__main__':
    main()
