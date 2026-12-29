# Turns Kevin's card pictures (PNG, one color on a clear background) into the SVG files in images/: the same shapes with sharp edges,
# in the picture's own color, which is also our color for that result, trimmed to the picture.
# Run: python3 parlay-cards/tools/trace-pictures.py <folder of PNG files>   (needs potracer and pillow)
# The touchdown picture was changed after that: images/card-touchdown-2.svg has white hands like the ones on card-turn-over.svg. Its first
# version, with solid green hands, is in commit 1d73fd8.
import os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import potrace
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'images')
GREEN, YELLOW, ORANGE = '#179B46', '#FFCD00', '#FF6700'
COLORS = {'touchdown': GREEN, 'run': GREEN, 'pass': GREEN, 'field-goal': YELLOW, 'good': YELLOW, 'miss': YELLOW,
          'turn-over': ORANGE, 'punt': ORANGE, 'other': ORANGE}

def trace(path):
    name = os.path.splitext(os.path.basename(path))[0]
    alpha = Image.open(path).convert('RGBA').getchannel('A')
    scale = 2
    big = np.array(alpha.resize((alpha.width * scale, alpha.height * scale), Image.LANCZOS)) > 127
    ys, xs = np.where(big)
    big = big[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    p = lambda q: f'{q.x / scale:.1f} {q.y / scale:.1f}'
    d = ''
    for c in potrace.Bitmap(~big).trace(turdsize=60, alphamax=.9, opttolerance=.4):
        d += 'M' + p(c.start_point) + ''.join(f'L{p(s.c)}L{p(s.end_point)}' if s.is_corner else f'C{p(s.c1)} {p(s.c2)} {p(s.end_point)}' for s in c) + 'Z'
    h, w = big.shape
    with open(os.path.join(OUT, f'card-{name}.svg'), 'w') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w / scale:g} {h / scale:g}"><path fill="{COLORS[name.replace("-narrow", "")]}" fill-rule="evenodd" d="{d}"/></svg>\n')
    return f'{name} {w / scale:g}x{h / scale:g} {len(d)} bytes'

if __name__ == '__main__':
    files = [os.path.join(sys.argv[1], f) for f in sorted(os.listdir(sys.argv[1])) if f.endswith('.png')]
    with ProcessPoolExecutor() as pool:
        print('\n'.join(pool.map(trace, files)))
