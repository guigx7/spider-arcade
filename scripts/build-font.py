"""Gera src/assets/fonts/spidercade-pixel.woff2: numerais e B/T/C/c/Ç/ç próprios.

Complementa a Pixelify Sans, em que 5 se confunde com S, C com O, B com G e T com uma seta. Desenho
original em grade 8x11; nenhuma curva foi copiada da Pixelify Sans.

    pip install fonttools brotli && python scripts/build-font.py
"""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

CELL_W, CELL_H, LEFT, BOTTOM, ADVANCE = 60, 59, 61, -11, 603

GLYPHS = {
    "0": ".######. ######## ##....## ##....## ##....## ##....## ##....## ##....## ##....## ######## .######.",
    "1": "...##... ..###... .####... .####... ...##... ...##... ...##... ...##... ...##... .######. .######.",
    "2": ".######. ######## ##....## ......## .....### ...####. ..####.. .###.... ###..... ######## ########",
    "3": ".######. ######## ##....## ......## ..#####. ..#####. ......## ......## ##....## ######## .######.",
    "4": "....###. ...####. ..##.##. .##..##. ##...##. ##...##. ######## ######## .....##. .....##. .....##.",
    "5": "######## ######## ##...... ##...... #######. ######## ......## ......## ##....## ######## .######.",
    "6": ".######. ######## ##....## ##...... #######. ######## ##....## ##....## ##....## ######## .######.",
    "7": "######## ######## ......## .....##. .....##. ....##.. ....##.. ...##... ...##... ..##.... ..##....",
    "8": ".######. ######## ##....## ##....## .######. .######. ##....## ##....## ##....## ######## .######.",
    "9": ".######. ######## ##....## ##....## ##....## ######## .####### ......## ##....## ######## .######.",
    "B": "#######. ######## ##....## ##....## #######. #######. ##....## ##....## ##....## ######## #######.",
    "T": "######## ######## ...##... ...##... ...##... ...##... ...##... ...##... ...##... ...##... ...##...",
    "C": ".######. ######## ##....## ##...... ##...... ##...... ##...... ##...... ##....## ######## .######.",
    "c": ".######. ######## ##....## ##...... ##...... ##....## ######## .######.",
    "Ç": ".######. ######## ##....## ##...... ##...... ##...... ##...... ##...... ##....## ######## .######. ...##... ..###...",
    "ç": ".######. ######## ##....## ##...... ##...... ##....## ######## .######. ...##... ..###...",
}
DESCENT_ROWS = {"Ç": 2, "ç": 2}


def outline(rows, descent):
    pen = TTGlyphPen(None)
    count = len(rows)
    for j, row in enumerate(rows):
        top = BOTTOM + (count - descent - j) * CELL_H
        i = 0
        while i < len(row):
            if row[i] != "#":
                i += 1
                continue
            start = i
            while i < len(row) and row[i] == "#":
                i += 1
            x0, x1 = LEFT + start * CELL_W, LEFT + i * CELL_W
            # Um ponto de sobra na vertical evita frestas entre linhas no antialias.
            pen.moveTo((x0, top - CELL_H - 1))
            pen.lineTo((x0, top))
            pen.lineTo((x1, top))
            pen.lineTo((x1, top - CELL_H - 1))
            pen.closePath()
    return pen.glyph()


names = {ch: f"u{ord(ch):04X}" for ch in GLYPHS}
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder([".notdef", *names.values()])
fb.setupCharacterMap({ord(ch): name for ch, name in names.items()})
fb.setupGlyf({".notdef": TTGlyphPen(None).glyph(), **{names[ch]: outline(r.split(" "), DESCENT_ROWS.get(ch, 0)) for ch, r in GLYPHS.items()}})
fb.setupHorizontalMetrics({".notdef": (ADVANCE, 0), **{name: (ADVANCE, LEFT) for name in names.values()}})
fb.setupHorizontalHeader(ascent=920, descent=-280)
fb.setupNameTable({"familyName": "Spidercade Pixel", "styleName": "Regular"})
fb.setupOS2(sTypoAscender=920, sTypoDescender=-280, usWinAscent=920, usWinDescent=280, sCapHeight=638, sxHeight=467)
fb.setupPost()
fb.font.flavor = "woff2"
target = Path(__file__).parent.parent / "src/assets/fonts/spidercade-pixel.woff2"
fb.save(target)
print(target, target.stat().st_size, "bytes")
