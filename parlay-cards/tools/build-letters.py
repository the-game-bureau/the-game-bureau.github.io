# Writes letters.js: the outlines of the capital letters and digits in the Head font (Saira Condensed Bold), for the cards' lettering.
# The cards use outlines instead of live text because outlined text can print badly from a PDF.
# Run: python3 parlay-cards/tools/build-letters.py   (needs fonttools). Only needed if the font changes or a word needs a new character.
import json, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
font = TTFont(os.path.join(root, 'fonts/SairaCondensed-Bold.ttf'))
glyphs, cmap, k = font.getGlyphSet(), font.getBestCmap(), 100 / font['head'].unitsPerEm
out = {}
for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+!\'- ':
    g = glyphs[cmap[ord(c)]]
    pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    g.draw(TransformPen(pen, (k, 0, 0, -k, 0, 0)))
    out[c] = [round(g.width * k, 1), pen.getCommands()]
with open(os.path.join(root, 'letters.js'), 'w') as f:
    f.write('// Made by tools/build-letters.py: [width, outline] of each letter at 100 px, with the baseline at 0.\nwindow.LETTERS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
