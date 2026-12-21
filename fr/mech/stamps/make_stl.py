#!/usr/bin/env python3
"""Writes chip-1.stl .. chip-5.stl: 40 mm player chips with three 7 mm feet,
finger-1.stl .. finger-4.stl: fingertip caps (a sleeve on a 30 mm base with
three 6 mm feet; print with the open end of the sleeve on the bed), and
finger-ring.stl: a color ring that slides over the sleeve (ordinary plastic).
The feet triangles match the "chip" and "finger" sets in ../touch.html. Units are mm.
Print in conductive PLA with the feet facing up."""
import math, os
SHAPES = [[13, 13, 13], [13, 13, 24], [13, 24, 24], [26, 26, 26], [19.5, 19.5, 19.5]]
R, H, FOOT_R, FOOT_H, SEG = 20.0, 4.0, 3.5, 1.2, 72

def feet(a, b, c):
    x = (c * c + a * a - b * b) / (2 * c); y = math.sqrt(max(0.0, a * a - x * x))
    P = [(0, 0), (c, 0), (x, y)]
    if c * c >= a * a + b * b: u = (c / 2, 0)          # obtuse: center on the longest side
    else:
        d = 2 * (P[0][0] * (P[1][1] - P[2][1]) + P[1][0] * (P[2][1] - P[0][1]) + P[2][0] * (P[0][1] - P[1][1]))
        q = lambda p: p[0] ** 2 + p[1] ** 2
        u = ((q(P[0]) * (P[1][1] - P[2][1]) + q(P[1]) * (P[2][1] - P[0][1]) + q(P[2]) * (P[0][1] - P[1][1])) / d,
             (q(P[0]) * (P[2][0] - P[1][0]) + q(P[1]) * (P[0][0] - P[2][0]) + q(P[2]) * (P[1][0] - P[0][0])) / d)
    return [(p[0] - u[0], p[1] - u[1]) for p in P]

def cyl(cx, cy, r, z0, z1):
    t = []
    for i in range(SEG):
        a0, a1 = 2 * math.pi * i / SEG, 2 * math.pi * (i + 1) / SEG
        p0 = (cx + r * math.cos(a0), cy + r * math.sin(a0)); p1 = (cx + r * math.cos(a1), cy + r * math.sin(a1))
        t += [((cx, cy, z0), (*p1, z0), (*p0, z0)), ((cx, cy, z1), (*p0, z1), (*p1, z1)),
              ((*p0, z0), (*p1, z0), (*p1, z1)), ((*p0, z0), (*p1, z1), (*p0, z1))]
    return t

def write(name, tris):
    with open(name, "w") as f:
        f.write("solid chip\n")
        for a, b, c in tris:
            u = [b[i] - a[i] for i in range(3)]; v = [c[i] - a[i] for i in range(3)]
            n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
            l = math.sqrt(sum(k * k for k in n)) or 1
            f.write("facet normal %.5f %.5f %.5f\nouter loop\n" % tuple(k / l for k in n))
            for p in (a, b, c): f.write("vertex %.4f %.4f %.4f\n" % p)
            f.write("endloop\nendfacet\n")
        f.write("endsolid chip\n")

here = os.path.dirname(os.path.abspath(__file__))
for i, s in enumerate(SHAPES):
    tris = cyl(0, 0, R, 0, H)                     # chip body
    for fx, fy in feet(*s):                       # feet stick out of the top face, overlapping the body by 0.3 mm
        assert math.hypot(fx, fy) + FOOT_R <= R - 0.5, s
        tris += cyl(fx, fy, FOOT_R, H - 0.3, H + FOOT_H)
    write(os.path.join(here, "chip-%d.stl" % (i + 1)), tris)

# ---------- fingertip caps ----------
FINGER = [[11, 11, 11], [11, 11, 20], [11, 20, 20], [20, 20, 20]]
BASE_R, BASE_H, F_R, IN_R, OUT_R, SLEEVE_H = 15.0, 2.0, 3.0, 9.0, 11.0, 16.0   # sleeve fits an 18 mm fingertip

def tube(ri, ro, z0, z1):
    t = []
    for i in range(SEG):
        a0, a1 = 2 * math.pi * i / SEG, 2 * math.pi * (i + 1) / SEG
        c0, s0, c1, s1 = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
        o0, o1, i0, i1 = (ro * c0, ro * s0), (ro * c1, ro * s1), (ri * c0, ri * s0), (ri * c1, ri * s1)
        t += [((*o0, z0), (*o1, z0), (*o1, z1)), ((*o0, z0), (*o1, z1), (*o0, z1)),      # outside wall
              ((*i0, z0), (*i1, z1), (*i1, z0)), ((*i0, z0), (*i0, z1), (*i1, z1)),      # inside wall
              ((*i0, z1), (*o0, z1), (*o1, z1)), ((*i0, z1), (*o1, z1), (*i1, z1)),      # top
              ((*i0, z0), (*o1, z0), (*o0, z0)), ((*i0, z0), (*i1, z0), (*o1, z0))]      # bottom
    return t

for i, s in enumerate(FINGER):
    # built upside down: sleeve opening at z=0 on the bed, base above it, feet on top
    tris = tube(IN_R, OUT_R, 0, SLEEVE_H + 0.3) + cyl(0, 0, BASE_R, SLEEVE_H, SLEEVE_H + BASE_H)
    for fx, fy in feet(*s):
        assert math.hypot(fx, fy) + F_R <= BASE_R - 0.4, s
        tris += cyl(fx, fy, F_R, SLEEVE_H + BASE_H - 0.3, SLEEVE_H + BASE_H + FOOT_H)
    write(os.path.join(here, "finger-%d.stl" % (i + 1)), tris)
write(os.path.join(here, "finger-ring.stl"), tube(OUT_R + 0.2, BASE_R, 0, 6.0))
