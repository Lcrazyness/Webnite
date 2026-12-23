"""The four salvagers. Each function dresses the shared body and returns nothing."""
import numpy as np
from geo import v, unit, TAU, spow
from body import *
from head import Head, hairline, CENTRE


def lantern(b, at=(-.205, .015, .845), shade=BRASS):
    c = v(*at)
    b.lathe(c, [(.030, -.062), (.040, -.060), (.040, -.046), (.030, -.044)], shade, 'lantern', n=12)
    b.lathe(c, [(.027, -.046), (.034, -.02), (.034, .012), (.026, .034)], AMBER, 'lantern', n=10, glow=1.0, outline=.3)
    for k in range(4):
        a = k / 4 * TAU + .78
        b.tube([c + v(np.cos(a) * .035, np.sin(a) * .035, z) for z in (-.048, -.004, .034)], [.0036] * 3, shade, 'lantern', n=5, outline=.3)
    b.lathe(c, [(.041, .030), (.041, .038), (.022, .056), (.010, .062)], shade, 'lantern', n=12)
    ring = [c + v(0, np.cos(a) * .024, .078 + np.sin(a) * .024) for a in np.linspace(-.6, np.pi + .6, 8)]
    b.tube(ring, [.0045] * 8, INK, 'lantern', n=6, side=(1, 0, 0), outline=.4)


def belt(b, t, colour, z=.985, off=.022, width=.045, buckle=BRASS):
    t.band(b, lambda a: z, width, off, colour, thick=.010)
    c = t.at(0, z, off + .012)
    b.box(c, (.056, .012, .050), buckle, 'hips', outline=.6)
    b.box(c + v(0, -.005, 0), (.030, .010, .026), INK, 'hips', outline=0)


def pouch(b, t, a, z, size, colour, flap, off=.03, weight='hips'):
    c = t.at(a, z, off + size[1] / 2 - .006)
    b.box(c, size, colour, weight)
    b.box(c + v(0, 0, size[2] * .30), (size[0] * 1.08, size[1] * 1.12, size[2] * .48), flap, weight, outline=.6)
    d = unit(v(np.sin(a), -np.cos(a), 0))
    b.ball(c + d * size[1] * .62 + v(0, 0, size[2] * .12), .007, BRASS, weight, n=6, rows=4, outline=0)


def buttons(b, t, zs, off, colour, x=0.0):
    for z in zs:
        b.ball(t.at(x, z, off), (.009, .009, .009), colour, spine_w, n=7, rows=4, outline=.3)


def hem(b, t, z0, z1, off, flare, colour, slit=0.0):
    """Short tunic or shirt tail around the hips."""
    n = 20
    out = []
    for z, k in ((z1, 0), ((z0 + z1) / 2, .5), (z0, 1), (z0, 1)):
        o = off + flare * k - (.012 if len(out) == 3 else 0)
        out.append([t.at(a, max(z, .90), o) * v(1, 1, 0) + v(0, 0, z - slit * k * (abs(np.sin(a)) ** 6)) for a in np.arange(n) / n * TAU])
    def w(p):
        k = np.clip((.93 - p[2]) / .16, 0, .5) * min(1, abs(p[0]) / .06)
        return {'hips': 1 - k, 'thigh' + side_name(1 if p[0] > 0 else -1): k} if k > .01 else {'hips': 1.0}
    b.rings(out, colour, w, cap=(False, False))


def odile(b):
    skin, shade, hair = '#C98B5E', '#B4714A', '#241C22'
    t = Torso('slim')
    h = Head(wide=.96, jaw=.32, cheek=.009)
    t.shell(b, 1.30, 1.45, .0, skin, rows=[1.33]); neck(b, skin)
    t.shell(b, .90, 1.375, .013, TEAL, rows=[1.0, 1.08, 1.16])
    t.shell(b, 1.355, 1.395, .017, BONE)
    hem(b, t, .800, .97, .026, .034, TEAL, slit=-.03)
    t.band(b, lambda a: 1.02, .085, .020, RUST, thick=.012)               # sash
    b.tube([t.at(.75, 1.02, .034), t.at(.8, .93, .058), t.at(.82, .82, .072)], [(.030, .010), (.034, .010), (.040, .008)], RUST, 'hips', n=8, side=(1, .6, 0), e=3)
    b.ball(t.at(.72, 1.02, .040), (.026, .022, .026), '#8A3B22', 'hips', n=8, rows=6)
    t.band(b, lambda a: 1.21 + .135 * np.cos(a + .9), .030, .016, LEATHER)   # chest strap
    arms(b, TEAL, skin, .125, cuff=BONE, wrap=BONE)
    legs(b, BONE, r=1.10, end=.36, skin=skin, cuff='#D3C6A6')
    boots(b, LEATHER, top=.215, trim=DARK_LEATHER, r=.94)
    # Coiled rope at the left hip.
    for k in range(3):
        c = t.at(1.62, .885, .050 + k * .016)
        pts = [c + v(0, np.cos(a) * (.062 - k * .004), np.sin(a) * (.078 - k * .004)) for a in np.linspace(0, TAU, 15)]
        b.tube(pts, [.0115] * 15, '#D0B98A' if k % 2 == 0 else '#BFA677', 'hips', n=6, side=(1, 0, 0), cap=(False, False), outline=.6)
    b.tube([t.at(1.62, .985, .045), t.at(1.62, .93, .085), t.at(1.62, .86, .10)], [(.016, .01)] * 3, LEATHER, 'hips', n=8, side=(0, 1, 0))
    lantern(b)
    pouch(b, t, np.pi + .5, .95, (.085, .04, .075), LEATHER, DARK_LEATHER)
    # Head
    h.mesh(b, skin); h.ears(b, skin, shade); h.nose(b, skin, shade, .82, .9)
    h.mouth(b, ('#5B2320', '#B65F4C'), smile=.011, width=.031, open_=.005)
    h.eyes(b, skin, '#3E8C82'); h.brows(b, hair, .0056, .02)
    h.hair_cap(b, hair, hairline(40, 6, -34), .020, grooves=8, depth=.35)
    h.locks(b, hair, [
        ([(8, 66, .012), (26, 50, .024), (46, 34, .024), (64, 12, .016), (68, -14, .010)], .024, .5),
        ([(4, 68, .012), (-22, 54, .026), (-44, 38, .026), (-62, 18, .018), (-70, -2, .010)], .026, .5),
        ([(10, 62, .014), (2, 50, .024), (-12, 40, .020), (-22, 30, .010)], .015, .5),
        ([(80, 14, .012), (86, -8, .014), (82, -30, .010)], .013, .55),
        ([(-82, 14, .012), (-88, -8, .014), (-84, -26, .010)], .013, .55)])
    path = [v(0, .138, 1.585), v(0, .162, 1.535), v(0, .172, 1.48), v(0, .176, 1.425), v(0, .180, 1.37), v(0, .183, 1.315), v(0, .184, 1.26), v(0, .184, 1.205), v(0, .183, 1.155)]
    bw = lambda p: 'braid1' if p[2] > 1.42 else 'braid2' if p[2] > 1.26 else 'braid3'
    for i, c in enumerate(path):
        r = np.interp(i, [0, 2, 8], [.034, .037, .023])
        for s in (1, -1):
            bone = bw(c)
            b.ball(c + v(s * r * .52, 0, s * .010), (r * .80, r * .82, r * 1.12), hair, bone, n=7, rows=5, axis=(-s * .55, 0, 1), outline=.8)
    b.tube([v(0, .183, 1.130), v(0, .183, 1.105)], [.021, .020], RUST, 'braid3', n=8)
    b.tube([v(0, .183, 1.10), v(0, .184, 1.06), v(0, .180, 1.00)], [.018, .025, .004], hair, 'braid3', n=8)
    goggles(b, h, TEAL)


def goggles(b, h, glass):
    """Round diving goggles worn up on the forehead."""
    for s in (1, -1):
        d = unit(v(.38 * s, -1, .74))
        c = h.at(d, .030)
        side = unit(np.cross(d, v(0, 0, 1)))
        up = np.cross(side, d)
        disc = lambda r, o, n=14: [c + d * o + (side * np.cos(a) + up * np.sin(a)) * r for a in np.arange(n) / n * TAU]
        b.rings([disc(.030, -.024), disc(.037, -.016), disc(.038, .006), disc(.032, .012), disc(.028, .006)], BRASS, 'hat', cap=(True, False))
        b.rings([disc(.029, .004), disc(.020, .010)], '#5FA7A3', 'hat', cap=(False, True), outline=0)
        g = [c + d * .0125 + side * x + up * z for x, z in ((-.016, .004), (-.008, .014), (-.004, .012), (-.013, .001))]
        b.add(g, [[0, 1, 2, 3]], '#DDF0E6', 'hat', outline=0)
    b.tube([h.at((x, -1, .80), .026) for x in (-.13, 0, .13)], [.008] * 3, BRASS, 'hat', n=6)
    n = 20
    ring = lambda o, dz: [h.at(v(np.sin(a), -np.cos(a), 0.74 - .42 * (1 - np.cos(a)) / 2), o) + v(0, 0, dz) for a in np.arange(n) / n * TAU]
    b.rings([ring(.014, -.012), ring(.030, -.010), ring(.030, .010), ring(.014, .012)], DARK_LEATHER, 'hat', cap=(False, False))


def neck(b, skin, r=1.0):
    b.tube([v(0, .012, 1.40), v(0, .008, 1.46), v(0, .004, 1.52), v(0, 0, 1.55)], [.064 * r, .056 * r, .054 * r, .056 * r], skin, spine_w, n=12, side=(1, 0, 0))


def coat_skirt(b, t, colour, lining, z_end=.42):
    """Long open-front coat below the belt, as a thick shell."""
    m, rows = 21, 6
    def pt(i, k, off):
        a = np.interp(i, [0, m - 1], [.16 + .20 * k, TAU - .16 - .20 * k])
        z = .99 + (z_end - .99) * k
        fold = 1 + .035 * np.cos(a * 9) * k
        base = t.at(a, max(z, .93), .030 + .085 * k ** .8 + off)
        return v(base[0] * fold, base[1] * fold, z)
    grid_o = [[pt(i, k / (rows - 1), 0) for i in range(m)] for k in range(rows)]
    grid_i = [[pt(i, k / (rows - 1), -.012) for i in range(m)] for k in range(rows)]
    # Outer and inner sheets share a rim, so outlines and shadows stay clean.
    loop = [grid_o[r] + grid_i[r][::-1] for r in range(rows)]
    n = 2 * m
    def w(p):
        k = float(np.clip((.965 - p[2]) / .11, 0, 1))
        s = side_name(1 if p[0] > 0 else -1)
        f = float(np.clip(.5 - p[1] / .14, 0, 1))
        c = float(np.clip(abs(p[0]) / .05, 0, 1)) * .5 + .5
        o = side_name(-1 if p[0] > 0 else 1)
        out = {'hips': 1 - k, 'coatFront' + s: k * f * c, 'coatBack' + s: k * (1 - f) * c, 'coatFront' + o: k * f * (1 - c), 'coatBack' + o: k * (1 - f) * (1 - c)}
        return dict(sorted(((a, q) for a, q in out.items() if q > .01), key=lambda x: -x[1])[:4])
    b.rings(loop, lambda i, c: colour if (i % n) < m - 1 else lining, w, cap=(False, True))


def bartholomew(b):
    skin, shade, hair = '#D9A27E', '#C57F61', '#EFE9DA'
    coat, dark = '#3A5560', '#26393F'
    t = Torso('broad')
    h = Head(wide=1.03, jaw=.20, cheek=.010)
    neck(b, skin, 1.08)
    t.shell(b, 1.05, 1.445, .008, BONE)
    for k in range(3):                                                   # knitted collar
        z = 1.435 + k * .017
        b.lathe(v(0, .010, z), [(.074 - k * .003, -.009), (.082 - k * .003, 0), (.074 - k * .003, .009)], BONE if k % 2 == 0 else '#D8CBAE', 'neck', n=14, outline=.5)
    # Coat body: left and right fronts overlap at the button line.
    t.shell(b, .955, 1.395, .024, coat, rows=[1.08, 1.17])
    for s in (1, -1):                                                    # lapels
        pts = [t.at(.10 * s, 1.21, .034), t.at(.26 * s, 1.29, .038), t.at(.42 * s, 1.37, .034), t.at(.95 * s, 1.415, .040), t.at(2.4 * s, 1.43, .036)]
        b.tube(pts, [(.012, .007), (.030, .009), (.038, .010), (.034, .012), (.034, .014)], dark, spine_w, n=8, side=(1, 0, 0), e=3)
    t.patch(b, [(1.22, -.05, .05), (1.30, -.30, .30), (1.40, -.55, .55)], .030, BONE)
    b.tube([t.at(0.0, z, .026) for z in (1.20, 1.12, 1.03, .97)], [(.010, .004)] * 4, dark, spine_w, n=6, side=(1, 0, 0), outline=0)
    buttons(b, t, (1.175, 1.105, 1.035), .032, BRASS, .30); buttons(b, t, (1.175, 1.105, 1.035), .032, BRASS, -.30)
    coat_skirt(b, t, coat, dark)
    belt(b, t, LEATHER, z=.985, off=.032)
    arms(b, coat, skin, .478, r=1.16, cuff=dark, glove=None)
    for s in (1, -1):                                                    # shoulder caps
        b.ball(mirror(SHOULDER + v(-.012, 0, .012), s), (.082, .086, .062), dark, 'clavicle' + side_name(s), n=12, rows=7)
    legs(b, '#4A4038', r=.90, end=.26)
    boots(b, '#2B2A2C', top=.33, trim=RUST, r=1.05)
    lantern(b, at=(-.250, -.02, .835))
    pouch(b, t, 1.35, .945, (.075, .045, .085), LEATHER, DARK_LEATHER, off=.045)
    h.mesh(b, skin); h.ears(b, skin, shade); h.nose(b, skin, '#CC7D62', 1.12, 1.2)
    h.eyes(b, skin, '#5E86A0', droop=7); h.brows(b, hair, .0105, .0, -.01)
    h.hair_cap(b, hair, hairline(44, 4, -52), .016, grooves=10, depth=.4)
    beard(b, h, hair, '#D9D0BC')
    hat = lambda p, a: p + v(0, 0, (.020 * np.cos(2 * a) - .012 * np.sin(a)) * max(0, np.hypot(p[0], p[1]) - .11) / .12)
    c = v(0, .012, 1.688)
    b.lathe(c, [(.128, -.010), (.232, -.026), (.240, -.018), (.234, -.010), (.140, .010), (.133, .030), (.129, .075), (.112, .112), (.066, .132), (.015, .137)], '#46626C', 'hat', n=30, sy=1.10, warp=hat)
    b.lathe(c, [(.138, .012), (.144, .016), (.141, .040), (.133, .042)], RUST, 'hat', n=22, sy=1.10)
    b.box(c + v(.0, -.156, .030), (.036, .014, .036), BRASS, 'hat', outline=.5)


def beard(b, h, hair, shade):
    """Full beard as layered carved locks."""
    L = []
    for a in (-84, -68, 84, 68):
        L.append(([(a, 6, .004), (a * .97, -16, .016), (a * .84, -40, .024), (a * .62, -62, .022)], .026, .62))
    for a in (-52, -28, 0, 28, 52):
        L.append(([(a, -39, .006), (a * .95, -54, .026), (a * .8, -68, .042), (a * .5, -78, .064 + .022 * (1 - abs(a) / 52))], .030, .75))
    h.locks(b, hair, L)
    h.locks(b, shade, [([(a, -44, .014), (a * .9, -58, .034), (a * .7, -74, .056)], .015, .7) for a in (-40, -14, 14, 40)])
    for s in (1, -1):                                                    # moustache
        h.locks(b, hair, [([(3 * s, -20, .010), (14 * s, -23, .020), (30 * s, -29, .020), (46 * s, -31, .014), (54 * s, -24, .010)], .0135, .85)])
    h.mouth(b, ('#5A2A22', '#B8705A'), smile=.003, width=.019, open_=.003)


def juno(b):
    skin, shade, hair = '#7C4A33', '#643827', '#1D1716'
    shirt, over = '#D9C79C', RUST
    t = Torso('slim')
    h = Head(wide=1.0, jaw=.26, cheek=.010)
    neck(b, skin)
    t.shell(b, 1.0, 1.44, .010, shirt)
    for s in (1, -1):                                                    # collar points
        b.tube([v(s * .010, -.062, 1.432), v(s * .052, -.058, 1.440), v(s * .078, .0, 1.452), v(s * .04, .065, 1.458)], [(.010, .007), (.022, .008), (.020, .008), (.018, .007)], shirt, 'neck', n=8, side=(0, 0, 1), e=3)
    b.ball(v(0, -.080, 1.418), (.022, .015, .017), TEAL, 'upperChest', n=8, rows=6)   # neckerchief knot
    for s in (1, -1):
        b.tube([v(0, -.082, 1.414), v(s * .024, -.106, 1.385), v(s * .038, -.120, 1.335)], [(.010, .006), (.017, .006), (.004, .004)], TEAL, 'upperChest', n=7, side=(1, 0, 0))
    t.shell(b, .945, 1.07, .020, over, rows=[.99])                          # trousers waist
    n = 9                                                                 # bib
    grid = [[t.at(a, z, .024) for a in np.linspace(-w_, w_, n)] for z, w_ in ((1.04, .95), (1.12, .86), (1.20, .74), (1.285, .64))]
    back = [[p + v(0, .014, 0) for p in r] for r in grid]
    b.rings([g + q[::-1] for g, q in zip(grid, back)], over, spine_w)
    b.box(t.at(0, 1.185, .032), (.095, .016, .075), '#8C3B21', spine_w, outline=.6)
    b.tube([t.at(.16, 1.19, .044), t.at(.16, 1.265, .044)], [.006, .006], BRASS, spine_w, n=6, outline=.5)
    for s in (1, -1):
        pts = [t.at(.50 * s, 1.27, .030), t.at(.55 * s, 1.36, .026), v(.092 * s, -.03, 1.446), v(.094 * s, .035, 1.446), t.at(np.pi - .52 * s, 1.36, .024), t.at(np.pi - .25 * s, 1.22, .024), t.at(np.pi, 1.06, .026)]
        b.tube(pts, [(.019, .006)] * len(pts), '#8C3B21', spine_w, n=8, side=(1, 0, 0), e=3.5, outline=.7)
        b.ball(t.at(.50 * s, 1.262, .034), .012, BRASS, spine_w, n=8, rows=5, outline=.5)
    arms(b, shirt, skin, .235, r=1.10, cuff='#C3AF80', wrap=None)
    for s in (1, -1):                                                     # work gloves
        c = mirror(WRIST + ARM * -.02, s)
        b.tube([c, c + mirror(ARM * .034, s)], [.042, .038], DARK_LEATHER, arm_w(s), n=12, bevel=.25)
    legs(b, over, r=1.14, end=.27, patch='#8C3B21')
    boots(b, '#5A3A26', top=.285, trim=BONE, r=1.06)
    belt(b, t, LEATHER, z=.975, off=.030, width=.055)
    pouch(b, t, 1.25, .915, (.080, .05, .10), '#8A5733', LEATHER, off=.045)
    pouch(b, t, 2.1, .925, (.070, .045, .080), '#8A5733', LEATHER, off=.045)
    c = t.at(1.72, .90, .075)                                             # wrench through the belt loop
    b.tube([c + v(0, 0, .09), c + v(0, 0, -.10)], [(.012, .007)] * 2, FOG, 'hips', n=8, side=(0, 1, 0), e=3)
    for s in (1, -1):
        b.tube([c + v(0, s * .010, .088), c + v(0, s * .030, .112), c + v(0, s * .024, .142)], [.011, .012, .008], FOG, 'hips', n=7, outline=.8)
    lantern(b, at=(-.225, .005, .840))
    h.mesh(b, skin); h.ears(b, skin, shade); h.nose(b, skin, shade, .98, 1.25)
    h.mouth(b, ('#3A1613', '#9A4A3E'), smile=.012, width=.035, open_=.0065)
    h.eyes(b, skin, '#8A5A24'); h.brows(b, hair, .0068, .03, .008)
    h.hair_cap(b, hair, hairline(46, 12, -30), .014, grooves=16, depth=.5)
    for s in (1, -1):                                                     # two full puffs
        c0 = v(.092 * s, .070, 1.742)
        b.ball(c0, .062, hair, 'head', n=11, rows=8)
        for k in range(7):
            q = k / 7 * TAU
            b.ball(c0 + unit(v(s * .55 + .5 * np.cos(q), .35 * np.sin(q) + .2, .55 + .75 * np.sin(q))) * .040, .034, hair, 'head', n=7, rows=5, outline=.9)
        b.tube([v(.066 * s, .052, 1.712), v(.076 * s, .058, 1.722)], [.040, .040], TEAL, 'head', n=10)
        b.ball(h.at((s, .10, -.24), .008), .009, BRASS, 'head', n=8, rows=5, outline=.4)
    visor(b, h)


def visor(b, h):
    """Welding visor flipped up above the forehead."""
    n = 20
    ring = lambda o, dz: [h.at(v(np.sin(a), -np.cos(a), .62 - .25 * (1 - np.cos(a)) / 2), o) + v(0, 0, dz) for a in np.arange(n) / n * TAU]
    b.rings([ring(.012, -.013), ring(.026, -.011), ring(.026, .011), ring(.012, .013)], LEATHER, 'hat', cap=(False, False))
    grid_o, grid_i = [], []
    for k in np.linspace(0, 1, 5):
        row, inn = [], []
        for a in np.linspace(-1.05, 1.05, 11):
            r = .150 + .010 * np.sin(k * np.pi)
            p = v(np.sin(a) * r * .92, -np.cos(a) * r * 1.02 - .040 * k, 1.688 + .112 * k - .030 * abs(a) * (1 - k) * .5)
            row.append(p); inn.append(p * v(.93, .93, 1) + v(0, .0, .0))
        grid_o.append(row); grid_i.append(inn)
    b.rings([o + i[::-1] for o, i in zip(grid_o, grid_i)], '#5B6B70', 'hat')
    f = lambda x, z, o: v(x, -np.sqrt(max(.0, 1 - (x / .150) ** 2)) * .161 - .040 * (z - 1.688) / .112 - o, z)
    for (w_, hh, o, c) in ((.062, .024, .004, INK), (.052, .016, .007, '#3F8F73')):
        xs = np.linspace(-w_, w_, 6)
        top, bot = [f(x, 1.752 + hh, o) for x in xs], [f(x, 1.752 - hh, o) for x in xs]
        b.add(top + bot + [p + v(0, .012, 0) for p in top + bot], [[i, i + 1, 7 + i, 6 + i] for i in range(5)] + [[12 + i, 13 + i, i + 1, i] for i in range(5)] + [[6 + i, 7 + i, 19 + i, 18 + i] for i in range(5)], c, 'hat', outline=0)
    for s in (1, -1):
        b.ball(v(.138 * s, -.055, 1.690), (.020, .020, .012), BRASS, 'hat', n=10, rows=5, axis=(1, 0, 0))


def tobin(b):
    skin, shade, hair = '#EBBE98', '#DA9576', '#A85E30'
    vest, shirt = KELP, BONE
    t = Torso('slim')
    h = Head(wide=.95, jaw=.30, cheek=.006)
    neck(b, skin, .95)
    t.shell(b, .97, 1.42, .008, shirt)
    t.shell(b, .915, 1.385, .019, vest, rows=[1.0, 1.08, 1.16])
    hem(b, t, .845, .965, .026, .022, vest)
    t.patch(b, [(1.20, -.03, .03), (1.30, -.26, .26), (1.40, -.55, .55)], .0225, shirt)
    b.tube([t.at(0, z, .0195) for z in (1.19, 1.10, 1.0, .94)], [(.007, .004)] * 4, '#2C4D35', spine_w, n=6, side=(1, 0, 0), outline=0)
    buttons(b, t, (1.165, 1.105, 1.045), .025, BRASS)
    b.lathe(v(0, .006, 1.443), [(.066, -.026), (.096, -.018), (.102, .0), (.088, .020), (.064, .024)], RUST, 'neck', n=16)    # scarf
    b.lathe(v(0, .004, 1.468), [(.060, -.014), (.084, -.008), (.086, .006), (.062, .016)], '#B85A38', 'neck', n=16, outline=.7)
    b.tube([v(.040, -.085, 1.43), v(.052, -.122, 1.37), v(.058, -.130, 1.29), v(.060, -.132, 1.225)], [(.022, .014), (.028, .011), (.030, .010), (.032, .008)], RUST, 'upperChest', n=8, side=(1, 0, 0), e=3)
    b.tube([v(.059, -.131, 1.262), v(.060, -.132, 1.246)], [(.033, .012)] * 2, BONE, 'upperChest', n=8, side=(1, 0, 0), e=3, outline=.3)
    arms(b, shirt, skin, .455, r=1.10, cuff='#D3C6A6')
    legs(b, '#6B5844', r=1.05, end=.37, cuff='#54452F')
    for s in (1, -1):                                                     # striped long socks
        w = leg_w(s)
        for i in range(5):
            z = .375 - i * .031
            b.tube([v(s * .103, .012, z), v(s * .103, .013, z - .031)], [.060 - i * .001, .059 - i * .001], BONE if i % 2 else RUST, w, n=12, side=(1, 0, 0), bevel=0, outline=.7, cap=(False, False))
    boots(b, '#5A3A26', top=.215, trim=DARK_LEATHER, r=.95)
    belt(b, t, DARK_LEATHER, z=.985, off=.026, width=.036)
    # Oversized satchel on the left hip, slung from the right shoulder.
    t.band(b, lambda a: 1.185 + .215 * np.cos(a + 1.75), .034, .030, LEATHER, thick=.009, n=28)
    c = v(.232, .035, .895)
    b.box(c, (.085, .235, .195), '#8E5D37', 'hips', n=16)
    b.box(c + v(.010, 0, .050), (.090, .247, .115), LEATHER, 'hips', n=16)
    for y in (-.06, .06):
        b.box(c + v(.055, y, .0), (.012, .024, .10), DARK_LEATHER, 'hips', outline=.4)
        b.box(c + v(.061, y, -.022), (.010, .030, .026), BRASS, 'hips', outline=.3)
    b.box(c + v(.02, .035, .118), (.028, .12, .05), BONE, 'hips', outline=.7)
    lantern(b, at=(-.212, .01, .845))
    # Rolled charts on the back.
    for k, (x, tilt, col, long) in enumerate(((-.060, .10, BONE, .25), (.004, -.03, '#D8CBAE', .30), (.062, -.16, BONE, .23))):
        a, e = v(x, .170, 1.03 + .01 * k), v(x + tilt * .35, .172, 1.10 + long * 1.35)
        d = unit(e - a)
        b.tube([a, e], [.031, .031], col, 'pack', n=11, side=(1, 0, 0), bevel=.12)
        b.tube([e - d * .002, e + d * .006], [.018, .018], INK, 'pack', n=9, side=(1, 0, 0), bevel=0, outline=0)
        b.tube([a + (e - a) * .72, a + (e - a) * .80], [.034, .034], RUST if k != 1 else TEAL, 'pack', n=11, side=(1, 0, 0), bevel=.1, outline=.4)
    b.box(v(0, .163, 1.10), (.205, .080, .13), LEATHER, 'pack', n=14)
    h.mesh(b, skin); h.ears(b, skin, shade); h.nose(b, skin, '#E09A7C', .92, .9)
    h.mouth(b, ('#6A2F28', '#DB9A80'), smile=.006, width=.026, open_=.0035)
    h.eyes(b, skin, '#4C6E3C'); h.brows(b, hair, .0060, .035, .012)
    h.hair_cap(b, hair, hairline(42, 8, -32), .024, grooves=9, depth=.45)
    h.locks(b, hair, [
        ([(-30, 72, .014), (-8, 62, .036), (14, 50, .040), (34, 38, .030), (46, 26, .014)], .030, .6),
        ([(-40, 66, .014), (-24, 54, .032), (-6, 42, .034), (12, 33, .018)], .026, .6),
        ([(-56, 62, .014), (-48, 46, .030), (-36, 34, .026), (-28, 25, .012)], .024, .6),
        ([(40, 64, .014), (58, 48, .028), (70, 28, .024), (76, 6, .010)], .026, .6),
        ([(-66, 50, .014), (-76, 30, .024), (-82, 6, .010)], .024, .6),
        ([(170, 84, .010), (150, 80, .040), (120, 86, .062)], .018, .6),
        ([(120, 10, .012), (124, -16, .024), (118, -38, .016)], .026, .6), ([(-120, 10, .012), (-124, -16, .024), (-118, -38, .016)], .026, .6),
        ([(160, 0, .012), (162, -24, .024), (158, -46, .018)], .028, .6), ([(-160, 0, .012), (-162, -24, .024), (-158, -46, .018)], .028, .6)])
    spectacles(b, h)


def spectacles(b, h):
    for s in (1, -1):
        c = v(.0435 * s, -.137, 1.622)
        pts = [c + v(np.cos(a) * .033, abs(np.cos(a)) * .002, np.sin(a) * .031) for a in np.linspace(0, TAU, 13)]
        b.tube(pts, [.0034] * 17, BRASS, 'head', n=6, side=(0, 1, 0), cap=(False, False), outline=.35)
        b.tube([c + v(.033 * s, .002, .004), v(.108 * s, -.06, 1.632), v(.114 * s, .012, 1.632)], [.0032] * 3, BRASS, 'head', n=6, side=(0, 0, 1), outline=.35)
    b.tube([v(-.012, -.137, 1.628), v(0, -.142, 1.634), v(.012, -.137, 1.628)], [.0034] * 3, BRASS, 'head', n=6, side=(0, 0, 1), outline=.35)


SALVAGERS = {'odile': odile, 'bartholomew': bartholomew, 'juno': juno, 'tobin': tobin}
