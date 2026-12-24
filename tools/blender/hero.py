"""Heroes: original characters built finer than the salvagers, on the same skeleton.

A hero has a sculpted face with the nose, lips and cheeks in one surface, combed hair, cloth with folds,
and soft shade baked into its colours by build_salvagers.py.
"""
import numpy as np
from geo import v, unit, TAU, spow, blend
from body import ARM, ELBOW, EYE, SHOULDER, WRIST, Torso, arm_w, hand, leg_w, mirror, side_name, spine_w

G = lambda x, w: np.exp(-(x / w) ** 2)
FACE = v(0, .004, 1.622)


def curve(points, m=12):
    """A smooth line through the points (Catmull-Rom)."""
    p = [np.asarray(q, float) for q in points]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for t in np.linspace(0, len(p) - 3 - 1e-9, m):
        i, k = int(t), t - int(t)
        a, c, d, e = p[i:i + 4]
        out.append(.5 * (2 * c + (d - a) * k + (2 * a - 5 * c + 4 * d - e) * k * k + (3 * c - a - 3 * d + e) * k ** 3))
    return out


def sweep(b, pts, radius, colour, weight, n=22, side=(1, 0, 0), cap=(True, True), **kw):
    """A tube whose radius may differ all the way round: radius(index, angle). Angle 0 is `side`, a quarter turn on is the front."""
    s, rings = np.asarray(side, float), []
    for i, p in enumerate(pts):
        t = unit(np.asarray(pts[min(i + 1, len(pts) - 1)]) - pts[max(i - 1, 0)])
        s = unit(s - t * np.dot(s, t))
        m = np.cross(t, s)
        rings.append([p + (s * np.cos(a) + m * np.sin(a)) * radius(i, a) for a in np.arange(n) / n * TAU])
    b.rings(rings, colour, weight, cap=cap, **kw)


# ---- Face -------------------------------------------------------------------

class Face:
    def surface(self, d, off=0.0):
        d = unit(np.asarray(d, float))
        q = d / (np.sum(np.abs(d) ** 2.18) ** (1 / 2.18))
        p = v(q[0] * .0985, q[1] * .117, q[2] * .143)
        low, front = max(0, -q[2]), max(0, -q[1])
        p[0] *= 1 - .43 * low ** 1.8                               # jaw
        p[1] -= .023 * low ** 2 * front
        p[1] *= 1 - .20 * low ** 2 * (q[1] > 0)
        rise = float(np.clip((q[1] + .72) / .80, 0, 1))
        p[2] *= 1 - .30 * low ** 1.5 * rise * rise * (3 - 2 * rise)   # the jawline climbs to the ear
        p[0] *= 1 - .05 * G(q[2] - .12, .22) * front               # temples
        x, z, f = abs(p[0]), p[2] + FACE[2], front ** 1.5
        nose_w = np.interp(z, [1.585, 1.60, 1.625, 1.65], [.0125, .0115, .0072, .009])
        nose_h = np.interp(z, [1.575, 1.583, 1.590, 1.5985, 1.612, 1.632, 1.652], [0, .003, .0125, .0205, .0135, .0065, 0])
        out = (nose_h * G(x, nose_w)
               + .0075 * G(x - .0125, .0062) * G(z - 1.5905, .0068)  # nostril wings
               - .0075 * G(x - .0425, .026) * G(z - 1.630, .018)     # eye sockets
               + .0045 * G(x - .040, .030) * G(z - 1.659, .010)      # brow
               + .0060 * G(x - .060, .024) * G(z - 1.596, .024)      # cheekbones
               - .0045 * G(x - .056, .016) * G(z - 1.560, .020)      # below them
               + .0065 * G(x, .026) * G(z - 1.560, .016)             # around the mouth
               - .0035 * G(x, .017) * G(z - 1.541, .006)
               + .0085 * G(x - .0425, .021) * G(z - 1.6065, .0095)    # the lid runs into the cheek
               + .0180 * G(x, .026) * G(z - 1.516, .019)
               + .0060 * G(x - .040, .026) * G(z - 1.522, .018))            # chin
        return FACE + p + v(0, -out * f, 0) + d * off

    def at(self, x, z, off=0.0):
        """The point of the face straight in front of (x, z)."""
        d = v(x, -.10, z - FACE[2])
        for _ in range(12):
            p = self.surface(d) - FACE
            d = d + v(x - p[0], 0, z - FACE[2] - p[2]) * (np.linalg.norm(d) / np.linalg.norm(p))
        return self.surface(d) + v(0, -off, 0)

    def polar(self, a, e, off=0.0):
        a, e = np.radians(a), np.radians(e)
        return self.surface(v(np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)), off)

    def mesh(self, b, skin, blush):
        turns = [np.pi * np.sign(t) * abs(t) ** 1.42 for t in np.linspace(-1, 1, 45)[:-1]]
        lifts = np.radians(np.concatenate([np.linspace(-84, -50, 6), np.linspace(-46, 16, 30), np.linspace(22, 80, 6)]))
        rings = [[self.surface(v(np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e))) for a in turns] for e in lifts]
        warm = lambda p: .95 * G(abs(p[0]) - .056, .021) * G(p[2] - 1.594, .017) + .75 * G(p[0], .012) * G(p[2] - 1.596, .011) + .3 * G(p[2] - 1.51, .014)
        A, B = np.array([int(skin[i:i + 2], 16) for i in (1, 3, 5)]), np.array([int(blush[i:i + 2], 16) for i in (1, 3, 5)])
        def tone(i, p):
            k = min(1, warm(p)) if p[1] < -.03 else 0
            return '#%02x%02x%02x' % tuple(int(q) for q in np.round(A + (B - A) * k))
        b.rings(rings, tone, 'head', outline=lambda p: .85, air=.45)

    def lips(self, b, upper, lower, line):
        half, m = .0245, 15
        ts = np.linspace(-1, 1, m)
        mid = lambda t: 1.5605 + .0040 * abs(t) ** 2.2
        top = lambda t: mid(t) + .0068 * (1 - abs(t) ** 2.1) + .0014 * (G(abs(t) - .26, .15) - 1.25 * G(t, .11)) + .0002
        low = lambda t: mid(t) - .0098 * (1 - abs(t) ** 2.6) - .0002
        for a, z, colour, puff in ((mid, top, upper, .0026), (low, mid, lower, .0042)):
            grid = [[self.at(t * half, a(t) + (z(t) - a(t)) * k, .0006 + puff * np.sin(np.pi * np.clip(k, .04, .96)) * (1 - abs(t) ** 3)) for t in ts] for k in np.linspace(0, 1, 6)]
            back = [[p + v(0, .004, 0) for p in r] for r in (grid[-1], grid[0])]
            b.rings(grid + back + [grid[0]], colour, 'head', closed=False, outline=0)
        b.tube([self.at(t * half * 1.04, mid(t), .0010) for t in ts], [.0004 + .0010 * (1 - t * t) for t in ts], line, 'head', n=6, side=(0, 0, 1), outline=0)

    def eyes(self, b, skin, lid, iris, ring, lash):
        for s in (1, -1):
            c, r, name, n = mirror(EYE, s) + v(0, .0068, 0), .0275, side_name(s), 24
            gaze = lambda q, a, k=1.0: c + v(np.sin(q) * np.cos(a) * r * 1.10 * k, -np.cos(q) * r * k, np.sin(q) * np.sin(a) * r * k)
            turn = np.arange(n) / n * TAU
            steps = [.205, .30, .44, .51, .54, .80, 1.1, 1.45, 1.8]
            hues = [iris[0], iris[1], ring, ring, '#F6F1E8', '#F2ECE2', '#E6DED4', '#D9CFC6']
            b.rings([[gaze(q, a) for a in turn] for q in steps], lambda i, p: hues[i // n], 'head', cap=(False, False), outline=0,
                    shade=lambda p: 1 - .30 * np.clip((p[2] - c[2] - .008) / .010, 0, 1))
            b.add([gaze(.205, a) for a in turn] + [gaze(0, 0)], [[n, (j + 1) % n, j] for j in range(n)], '#0B0D12', 'head', outline=0)
            for x, z, k in ((.0070, .0078, .0036), (-.0062, -.0068, .0018)):   # Light in the eyes, on the same side in both.
                g = c + v(x, -np.sqrt(r * r - x * x - z * z) - .0009, z)
                b.add([g + v(np.cos(a) * k, .0008, np.sin(a) * k) for a in np.arange(10) / 10 * TAU] + [g], [[10, (j + 1) % 10, j] for j in range(10)], '#FFFFFF', 'head', outline=0)
            self._lid(b, c, r * 1.075, 21, 148, skin, 'lid' + name, s, lash)
            self._lid(b, c, r * 1.030, -25, -100, skin, 'head', s, None)
            crease = [c + v(x * .0325, -.0215 + .012 * x * x, .0215 - .0068 * x * x + .0024 * x * s) for x in np.linspace(-1, 1, 9)]
            b.tube(crease, [.0006, .0012, .0017, .0019, .0019, .0019, .0017, .0012, .0006], lid, 'head', n=6, side=(0, 0, 1), outline=0)

    def _lid(self, b, c, r, start, end, skin, bone, s, lash):
        m, start, end = 15, np.radians(start), np.radians(end)
        def row(e, rad, push=0.0):
            out = []
            for t in np.linspace(-1, 1, m):
                x = t * .985
                k = np.sqrt(max(1 - x * x, .02))
                e2 = e * (1 - .62 * abs(t) ** 2.6) + .10 * t * s * (abs(e) < 1) if abs(e) < 1 else e   # Outer corners sit a little higher.
                out.append(c + v(x * rad * 1.12, -np.cos(e2) * rad * k - push, np.sin(e2) * rad * k))
            return out
        grid = [row(e, r) for e in np.linspace(start, end, 6)] + [row(end, r * .92), row(start, r * .92)]
        b.rings(grid + [grid[0]], skin, bone, closed=False, outline=0, air=.25)
        if lash:
            pts = row(start - .015, r * 1.018)
            pts = pts if s > 0 else pts[::-1]
            tip = pts[-1]
            pts = pts + [tip + v(.0040 * s, .001, .0024), tip + v(.0088 * s, .004, .0062)]
            b.tube(pts, [.0006, .0013] + [.0021] * (m - 4) + [.0025, .0027, .0021, .0005], lash, bone, n=6, side=(0, 0, 1), outline=0)

    def brows(self, b, colour):
        for s in (1, -1):
            line = curve([self.at(x * s, z, .0022) for x, z in ((.0150, 1.6585), (.0290, 1.6655), (.0470, 1.6705), (.0610, 1.6665), (.0710, 1.6560))], 13)
            b.tube(line, [(r, .0026) for r in np.interp(np.linspace(0, 1, 13), [0, .12, .5, 1], [.0026, .0046, .0040, .0007])], colour, 'brow' + side_name(s), n=8, side=(0, 0, 1), outline=0)

    def ears(self, b, skin, inner):
        for s in (1, -1):
            c = v(.0965 * s, .016, 1.618)
            b.ball(c, (.0085, .018, .031), skin, 'head', n=14, rows=10, axis=(.10 * s, .22, 1), outline=.6)
            b.ball(c + v(.0050 * s, -.002, .001), (.0055, .0105, .020), inner, 'head', n=10, rows=8, axis=(.10 * s, .22, 1), outline=0)
            rim = curve([c + v(.007 * s, -.014, -.004), c + v(.009 * s, -.013, .018), c + v(.010 * s, .004, .030), c + v(.010 * s, .019, .016), c + v(.007 * s, .012, -.012), c + v(.004 * s, .000, -.029)], 12)
            b.tube(rim, [.0030] * 11 + [.0042], skin, 'head', n=7, side=(1, 0, 0), outline=0)


def lock(b, pts, width, thick, colours, m=13, n=10, weight='head', twist=None):
    """One combed strand: wide in the middle, pointed at the end, with a colour for the root, the length and the tip."""
    line = curve(pts, m)
    ks = np.linspace(0, 1, m)
    w = np.interp(ks, [0, .18, .55, .85, 1], [.62, .95, 1, .62, .05])
    mid = line[m // 2]
    out = unit(mid - (FACE + v(0, .01, 0))) if twist is None else np.asarray(twist, float)
    along = unit(line[-1] - line[0])
    count = max(5, round(n * 1.05))
    rgb = [np.array([int(c[q:q + 2], 16) for q in (1, 3, 5)]) for c in colours[:3]]
    def tone(i, p):
        k = (i // count) / (m + 1)
        a, c = np.clip((k - colours[3] + .14) / .28, 0, 1), np.clip((k - colours[4] + .14) / .28, 0, 1)
        return '#%02x%02x%02x' % tuple(int(q) for q in (rgb[0] * (1 - a) + rgb[1] * a) * (1 - c) + rgb[2] * c)
    b.tube(line, [(width * k, thick * (k * .8 + .2 * (k > .1))) for k in w], tone, weight, n=n, side=np.cross(out, along), bevel=.1, e=2.3, outline=.7)


# ---- Wren Calloway ----------------------------------------------------------

def wren(b):
    skin, blush, inner = '#B9744F', '#BC5F4A', '#8C4E38'
    night, night2 = '#22304F', '#17213A'                             # undersuit
    ivory, cream = '#EDE4D3', '#CFC3AC'                              # flight coat
    coral, brick = '#E8573C', '#B23A2C'
    teal, deep = '#1E8C92', '#12565E'
    gold, bronze = '#D9A441', '#96682A'
    steel, leather, sole = '#5D6A7C', '#4A2F2A', '#2A2731'
    amber = '#FFB53A'

    # A slim, athletic build. Rows: height, half width, half depth, how far back.
    t = Torso('slim')
    t.rows = np.array([(.82, .108, .088, .016), (.86, .134, .106, .018), (.90, .148, .113, .016), (.95, .143, .106, .011), (1.00, .122, .092, .005),
                       (1.05, .108, .083, .001), (1.10, .109, .085, -.003), (1.16, .121, .096, -.008), (1.22, .134, .105, -.012), (1.28, .142, .104, -.009),
                       (1.34, .146, .094, -.001), (1.385, .137, .081, .007), (1.42, .100, .066, .012), (1.45, .058, .054, .014)])
    t.shell(b, .87, 1.12, .000, night, n=30)
    t.shell(b, 1.36, 1.45, .002, night, n=30)

    # Neck, with a high collar of the undersuit.
    b.tube([v(0, .016, 1.40), v(0, .013, 1.45), v(0, .010, 1.50), v(0, .010, 1.545)], [.050, .0445, .0435, .047], skin, spine_w, n=20, side=(1, 0, 0), outline=.6)
    b.lathe(v(0, .014, 1.435), [(.062, -.03), (.0535, 0), (.0505, .022), (.0515, .026), (.0475, .027)], night, 'neck', n=26, outline=.6)
    b.lathe(v(0, .014, 1.435), [(.0500, .0225), (.0530, .0245), (.0530, .0285), (.0480, .030)], teal, 'neck', n=26, outline=.3)

    # ---- Coat: closed on her left with a diagonal flap, folds at the waist, split tails behind.
    N = 48
    seam = lambda z: np.interp(z, [.95, 1.05, 1.20, 1.36, 1.42], [.34, .42, .62, .74, .60])   # where the flap ends, as an angle
    def coat_at(a, z, off=.017):
        fold = .0024 * np.sin(a * 2 + z * 120) * G(z - 1.03, .035)
        near = (a + np.pi) % TAU - np.pi
        over = .0045 * float(-1.9 < near < seam(z))                   # the flap lies on top
        return t.at(a, z, off + fold + over)
    zs = np.concatenate([np.linspace(.955, 1.10, 8), np.linspace(1.125, 1.43, 10)])
    grid = [[coat_at(a, z) for a in np.arange(N) / N * TAU] for z in zs]
    b.rings([[p * v(.965, .965, 1) for p in grid[0]]] + grid, ivory, spine_w)
    yoke = [[coat_at(a, z0 + (1.434 - z0) * k, .0205) for a in np.arange(N) / N * TAU for z0 in (1.300 + .030 * np.cos(a * 2),)] for k in np.linspace(0, 1, 9)]
    b.rings(yoke, coral, spine_w, cap=(False, False), outline=.8)
    pipe = lambda pts, r, c, w=spine_w, o=.3, side=(1, 0, 0): b.tube(pts, r if hasattr(r, '__len__') else [r] * len(pts), c, w, n=7, side=side, outline=o)
    pipe([coat_at(seam(z) + .012, z, .021) for z in np.linspace(.96, 1.40, 26)], .0042, brick)
    ring = [coat_at(a, 1.300 + .030 * np.cos(a * 2), .0215) for a in np.linspace(0, TAU, 61)]
    b.tube(ring, [.0032] * 61, brick, spine_w, n=6, side=(0, 0, 1), cap=(False, False), outline=0)
    for s in (1, -1):                                                 # tailoring down the sides
        pipe([coat_at(1.30 * s, z, .0185) for z in np.linspace(.97, 1.28, 18)], .0019, cream, o=0)
        pipe([coat_at(np.pi - .55 * s, z, .0185) for z in np.linspace(.97, 1.28, 18)], .0019, cream, o=0)
    for z in (1.262, 1.198, 1.134, 1.072):                            # brass toggles beside the flap
        c = coat_at(seam(z) - .13, z, .0215)
        d = unit(v(c[0], c[1] - .0, 0))
        b.ball(c + d * .002, (.0085, .0085, .0055), gold, spine_w, n=14, rows=8, axis=d, outline=.3)
        b.ball(c + d * .0055, (.0038, .0038, .0025), bronze, spine_w, n=9, rows=6, axis=d, outline=0)
        a = seam(z) + .10
        pipe([c + d * .003, coat_at(seam(z) - .02, z + .001, .0245), coat_at(a, z, .0215)], .0024, brick, o=0, side=(0, 0, 1))
    # Tall collar that stands open on one side.
    def collar(k, a):
        r = np.interp(k, [0, .45, 1], [.079, .073, .083]) * (1 + .05 * np.cos(a - .5))
        rise = .058 - .030 * G((a + np.pi) % TAU - np.pi - .45, .55) + .010 * (1 - np.cos(a)) / 2
        return v(np.sin(a) * r * 1.03, .013 - np.cos(a) * r * .93, 1.398 + (rise + .006) * k)
    A = np.arange(32) / 32 * TAU
    outer = [[collar(k, a) for a in A] for k in np.linspace(0, 1, 6)]
    inside = [[v(0, .013, p[2]) + (p - v(0, .013, p[2])) * .925 for p in r] for r in outer[::-1]]
    b.rings(outer + [[(p + q) / 2 + v(0, 0, .003) for p, q in zip(outer[-1], inside[0])]] + inside, lambda i, p: ivory if i < 32 * 5 else coral if i < 32 * 7 else deep, 'upperChest', cap=(False, False))
    # Storm badge: a small bird of three brass strokes on her right chest.
    c = lambda x, z: t.at(-.52 + x * 8, 1.262 + z, .0262)
    for pts in ([(-.022, .010), (-.010, .003), (0, -.004)], [(.022, .013), (.010, .004), (0, -.004)], [(0, .002), (.001, -.008), (-.002, -.018)]):
        b.tube([c(*p) for p in pts], [(.0010, .001), (.0036, .0018), (.0024, .0018)], gold, spine_w, n=7, side=(0, 0, 1), outline=0)

    # Tails: two long panels behind, swinging on the coat bones.
    for s in (1, -1):
        n, rows, cols = side_name(s), 9, 9
        def tail(i, j, off):
            k, q = i / (rows - 1), j / (cols - 1)
            a = np.pi - s * (.07 + .10 * k + q * (1.42 - .30 * k))
            z = .985 - (.40 - .13 * q ** 2) * k
            base = t.at(a, max(z, .90), .022 + .052 * k ** .9 + off + .006 * np.sin(q * 11 + s) * k)
            return v(base[0], base[1], z)
        def tw(p):
            k, side = float(np.clip((.96 - p[2]) / .10, 0, 1)), float(np.clip((.02 - p[1]) / .12, 0, 1))
            return dict([(m, q) for m, q in (('hips', 1 - k), ('coatBack' + n, k * (1 - side)), ('coatFront' + n, k * side)) if q > .01])
        front = [[tail(i, j, 0) for j in range(cols)] for i in range(rows)]
        back = [[tail(i, j, -.009) for j in range(cols)] for i in range(rows)]
        b.rings([f + g[::-1] for f, g in zip(front, back)], lambda i, p: (coral if (i // (2 * cols)) >= rows - 3 else ivory) if i % (2 * cols) < cols - 1 else deep, tw)
        b.tube([tail(i, 0, .003) for i in range(rows)], [.0032] * rows, brick, tw, n=6, side=(1, 0, 0), outline=0)
        b.tube([tail(rows - 3, j, .002) for j in range(cols)], [.0028] * cols, brick, tw, n=6, side=(0, 0, 1), outline=0)

    for s in (1, -1):                                                 # short front flaps, cut away toward the middle
        n, rows, cols = side_name(s), 7, 9
        def flap(i, j, off):
            k, q = i / (rows - 1), j / (cols - 1)
            z = .985 - (.125 + .070 * q ** 1.4 - .030 * (1 - q) ** 3) * k
            base = t.at(s * (.03 + .13 * k * (1 - q) + 1.62 * q), max(z, .90), .0195 + .016 * k + off)
            return v(base[0], base[1], z)
        fw = lambda p: (lambda k: {'hips': 1 - k, 'coatFront' + n: k} if k > .01 else {'hips': 1.0})(float(np.clip((.94 - p[2]) / .10, 0, 1)) * min(1, abs(p[0]) / .05))
        front = [[flap(i, j, 0) for j in range(cols)] for i in range(rows)]
        back = [[flap(i, j, -.008) for j in range(cols)] for i in range(rows)]
        b.rings([f + g[::-1] for f, g in zip(front, back)], lambda i, p: (coral if (i // (2 * cols)) >= rows - 2 else ivory) if i % (2 * cols) < cols - 1 else deep, fw)
        b.tube([flap(i, 0, .002) for i in range(rows)] + [flap(rows - 1, j, .002) for j in range(1, cols)], [.0030] * (rows + cols - 1), brick, fw, n=6, side=(0, 1, 0), outline=0)

    # Harness: one broad strap from her right shoulder to the left hip, with a brass ring.
    strap_z = lambda a: 1.185 + .165 * np.cos(a + 1.05)
    t.band(b, strap_z, .030, .0245, leather, thick=.0065, n=52, outline=.5)
    for dz in (-.0105, .0105):
        t.band(b, lambda a, dz=dz: strap_z(a) + dz, .0024, .0305, '#7A4C3C', thick=.0010, n=52, outline=0)
    c = t.at(-.12, strap_z(-.12), .036)
    b.tube([c + v(np.cos(a) * .019, 0, np.sin(a) * .019) for a in np.linspace(0, TAU, 19)], [.0042] * 19, gold, spine_w, n=8, side=(0, 1, 0), cap=(False, False), outline=.4)
    b.ball(c + v(0, .002, 0), (.0125, .0125, .0055), teal, spine_w, n=14, rows=7, axis=(0, -1, 0), outline=0)

    # ---- Belt, buckle with a compass, pouches.
    t.band(b, lambda a: .972 + .010 * np.cos(a), .044, .0205, leather, thick=.010, n=44)
    for dz in (-.017, .017):
        t.band(b, lambda a, dz=dz: .972 + .010 * np.cos(a) + dz, .0030, .0300, '#7A4C3C', thick=.0014, n=44, outline=0)
    c = t.at(0, .982, .034)
    b.ball(c, (.031, .031, .009), gold, 'hips', n=20, rows=8, axis=(0, -1, 0), outline=.5)
    b.ball(c + v(0, -.0055, 0), (.0235, .0235, .0065), night2, 'hips', n=20, rows=8, axis=(0, -1, 0), outline=0)
    b.add([c + v(x, -.0128, z) for x, z in ((0, .017), (.0045, 0), (0, -.017), (-.0045, 0))], [[0, 1, 3]], coral, 'hips', outline=0)
    b.add([c + v(x, -.0128, z) for x, z in ((0, .017), (.0045, 0), (0, -.017), (-.0045, 0))], [[1, 2, 3]], '#F4F1E6', 'hips', outline=0)
    for a, size in ((1.02, (.062, .034, .066)), (-.92, (.052, .032, .058)), (-1.42, (.046, .030, .050))):
        p, d = t.at(a, .945, .040), unit(v(np.sin(a), -np.cos(a), 0))
        side = v(-d[1], d[0], 0)
        def pouch(w, dep, h, dz, out, colour, o):
            rows = []
            for z, k in ((-h / 2, .86), (-h * .36, 1), (h * .30, 1), (h / 2, .90)):
                rows.append([p + d * out + v(0, 0, z + dz) + side * spow(np.cos(q), .5) * w / 2 * k + d * spow(np.sin(q), .5) * dep / 2 * k for q in np.arange(16) / 16 * TAU])
            b.rings(rows, colour, 'hips', outline=o)
        pouch(size[0], size[1], size[2], 0, 0, leather, .7)
        pouch(size[0] * 1.07, size[1] * 1.10, size[2] * .46, size[2] * .30, .001, '#6A4236', .4)
        b.ball(p + d * (size[1] * .62) + v(0, 0, size[2] * .12), .0052, gold, 'hips', n=9, rows=6, outline=0)

    # ---- Legs: fitted, creased at the hip and knee, with a coral line down the outside.
    LZ = [.93, .89, .85, .80, .74, .68, .62, .57, .53, .50, .47, .43, .39, .34, .28, .22]
    LR = [.084, .0875, .0865, .0835, .0785, .0725, .0655, .0590, .0555, .0545, .0530, .0545, .0560, .0545, .0470, .0400]
    LY = [.012, .011, .008, .003, -.001, -.004, -.007, -.010, -.012, -.012, -.007, .001, .008, .013, .015, .014]
    LX = lambda z: float(np.interp(z, [.1, .5, .75, .93], [.104, .100, .096, .079]))
    leg_c = lambda s, z: v(s * LX(z), float(np.interp(z, LZ[::-1], LY[::-1])), z)
    leg_r = lambda z: float(np.interp(z, LZ[::-1], LR[::-1]))
    fine = np.linspace(.93, .30, 25)
    for s in (1, -1):
        w = leg_w(s)
        def r_leg(i, a):
            z, q = fine[i], np.sin(a)                                 # sin: 1 at the back or front, by winding
            crease = .0024 * np.sin(z * 210 + a * 2) * (G(z - .50, .035) + .8 * G(z - .85, .035))
            return leg_r(z) + crease
        sweep(b, [leg_c(s, z) for z in fine], r_leg, night, w, n=18)
        out = lambda z, o: leg_c(s, z) + unit(v(s, -.10, 0)) * (leg_r(z) + o)
        b.tube([out(z, .0015) for z in np.linspace(.88, .40, 14)], [(.0125, .0034)] * 14, coral, w, n=8, side=(0, 1, 0), e=3, outline=0)
        for o in (-.016, .016):
            b.tube([out(z, .0006) + v(0, o, 0) for z in np.linspace(.88, .40, 14)], [.0018] * 14, night2, w, n=5, side=(0, 1, 0), outline=0)

    def strap(s, z, width, colour, off=.004, tilt=0.0, w=None, r=leg_r, c=leg_c, thick=.006):
        rows = [(-width / 2, 0), (-width / 2, thick), (width / 2, thick), (width / 2, 0)]
        b.rings([[c(s, z + dz + tilt * np.cos(a)) + v(np.cos(a), np.sin(a), 0) * (r(z + dz + tilt * np.cos(a)) + off + o) + v(0, 0, 0) for a in np.arange(20) / 20 * TAU] for dz, o in rows],
                colour, w or leg_w(s), cap=(False, False), outline=.5)
    # Flare holster on her right thigh.
    strap(-1, .765, .022, leather, tilt=.006); strap(-1, .690, .022, leather, tilt=.006)
    c = leg_c(-1, .728) + v(-.100, -.012, 0)
    b.box(c, (.036, .078, .125), leather, 'thighR', n=18, e=4)
    b.box(c + v(-.004, 0, .040), (.038, .084, .050), '#6A4236', 'thighR', n=18, e=4, outline=.5)
    for k, y in enumerate((-.026, 0, .026)):
        b.tube([c + v(-.004, y, .050), c + v(-.004, y, .088)], [.0095, .0095], coral if k != 1 else amber, 'thighR', n=14, bevel=.25, outline=.5)
        b.tube([c + v(-.004, y, .064), c + v(-.004, y, .070)], [.0104] * 2, ivory, 'thighR', n=14, bevel=0, outline=0)
    b.ball(c + v(-.024, -.0, .028), .0055, gold, 'thighR', n=9, rows=6, outline=0)

    # Knee guards: a curved plate with a raised rim.
    for s in (1, -1):
        n = side_name(s)
        kw = blend([(.44, 'shin' + n), (.52, 'thigh' + n)])
        def plate(q, k, off):
            z = .505 + (k - .5) * .125
            wide = 1.02 * (1 - .42 * abs(2 * k - 1) ** 2.4)
            a = q * wide
            return leg_c(s, z) + v(np.sin(a), -np.cos(a), 0) * (leg_r(z) + off + .010 * (1 - (2 * k - 1) ** 2) * (1 - .4 * q * q))
        cols, rows = np.linspace(-1, 1, 9), np.linspace(0, 1, 8)
        f = [[plate(q, k, .010) for q in cols] for k in rows]; g = [[plate(q, k, .001) for q in cols] for k in rows]
        b.rings([x + y[::-1] for x, y in zip(f, g)], teal, lambda p: kw(p[2]), outline=.8)
        edge = [plate(-1, k, .0105) for k in rows] + [plate(q, 1, .0105) for q in cols[1:]] + [plate(1, k, .0105) for k in rows[::-1][1:]] + [plate(q, 0, .0105) for q in cols[::-1][1:]]
        b.tube(edge, [.0036] * len(edge), gold, lambda p: kw(p[2]), n=7, side=(0, 1, 0), cap=(False, False), outline=.3)
        b.tube([plate(q, .5, .0115) for q in np.linspace(-.62, .62, 9)], [.0028] * 9, deep, lambda p: kw(p[2]), n=6, side=(0, 0, 1), outline=0)
        strap(s, .462, .014, leather); strap(s, .553, .014, leather)

    # ---- Boots: tall, padded at the top, plated at the shin, with a thick tread.
    BZ = [.400, .385, .34, .29, .24, .19, .15, .115, .09, .06]
    BR = [.0665, .0665, .0650, .0600, .0530, .0480, .0475, .0500, .0520, .0525]
    boot_r = lambda z: float(np.interp(z, BZ[::-1], BR[::-1]))
    boot_c = lambda s, z: v(s * LX(z), float(np.interp(z, [.05, .12, .2, .4], [.014, .013, .015, .006])), z)
    for s in (1, -1):
        n, w = side_name(s), leg_w(s)
        fz = np.linspace(.40, .06, 15)
        sweep(b, [boot_c(s, z) for z in fz], lambda i, a: boot_r(fz[i]) + .0018 * np.sin(fz[i] * 190 + a) * G(fz[i] - .135, .045), ivory, w, n=18)
        b.tube([boot_c(s, .418), boot_c(s, .388)], [.0725, .0720], coral, w, n=24, side=(1, 0, 0), bevel=.16, outline=.7)
        b.tube([boot_c(s, .424), boot_c(s, .418)], [.0600, .0600], night2, w, n=24, side=(1, 0, 0), bevel=0, outline=0)
        for z in (.150, .205):
            strap(s, z, .018, leather, w=w, r=boot_r, c=boot_c, off=.0015)
            p = boot_c(s, z) + unit(v(s, -.35, 0)) * (boot_r(z) + .0085)
            b.box(p, (.012, .020, .021), gold, w, n=12, e=4, outline=.3)
        def shin(q, k, off):
            z = .235 + k * .150
            a = q * (.62 + .26 * k)
            return boot_c(s, z) + v(np.sin(a), -np.cos(a), 0) * (boot_r(z) + off + .006 * (1 - q * q))
        cols, rows = np.linspace(-1, 1, 9), np.linspace(0, 1, 7)
        f = [[shin(q, k - .10 * (1 - k) * q * q * 2, .008) for q in cols] for k in rows]; g = [[shin(q, k, .000) for q in cols] for k in rows]
        b.rings([x + y[::-1] for x, y in zip(f, g)], teal, w, outline=.7)
        b.tube([shin(0, k, .0095) for k in rows], [(.0050, .003)] * 7, gold, w, n=8, side=(1, 0, 0), outline=0)
        # The foot, heel to toe, turned out a little.
        fw = blend([(-.15, 'toe' + n), (-.08, 'foot' + n)]); fwt = lambda p: fw(p[1])
        Y = [.076, .062, .040, .010, -.020, -.055, -.090, -.125, -.155, -.180, -.198]
        W = [.030, .043, .0480, .0475, .0470, .0490, .0530, .0555, .0530, .0440, .0260]
        H = [.060, .082, .098, .108, .104, .090, .076, .066, .059, .051, .042]
        cx = lambda y: s * (LX(.05) - y * .06 + .001)
        def ring(y, hw, h, lo, sq=.78):
            return [v(cx(y) + hw * spow(np.cos(a), sq), y, lo + (h - lo) * (.5 + .5 * spow(np.sin(a), sq))) for a in np.arange(16) / 16 * TAU]
        b.rings([ring(y, a, h, .022) for y, a, h in zip(Y, W, H)][::-1], lambda i, p: coral if p[1] < -.135 and p[2] > .02 else ivory, fwt, shade=lambda p: .80 + .20 * np.clip((p[2] - .02) / .05, 0, 1))
        b.rings([ring(y * 1.035, a + .0065, .030, .008, .6) for y, a in zip(Y, W)][::-1], sole, fwt, outline=.8)
        b.rings([ring(y * 1.03, a + .0085, .0335, .0285, .6) for y, a in zip(Y, W)][::-1], cream, fwt, outline=0)
        for y in np.linspace(.060, -.180, 7):                         # tread blocks
            hw = float(np.interp(-y, [-q for q in Y], W)) + .0085
            b.box(v(cx(y), y, .0085), (hw * 2, .016, .017), sole, fwt, n=8, e=6, outline=.5)
        lace = [(-.058, .090), (-.040, .098), (-.022, .106), (-.006, .112)]
        for i, (y, z) in enumerate(lace):
            b.tube([v(cx(y) + x, y + .006 * abs(x) / .024, z + .0035 - abs(x) * .42) for x in np.linspace(-.026, .026, 7)], [.0036] * 7, night2, fwt, n=7, side=(0, 1, 0), outline=0)

    # ---- Arms: ivory sleeves with coral cuffs, gloves, a barometer on the left wrist.
    D = [-.045, -.02, .0, .03, .07, .12, .17, .22, .265, .31, .36, .40]
    R = [.046, .054, .0580, .0580, .0545, .0500, .0470, .0445, .0445, .0450, .0435, .0420]
    arm = lambda s, d: mirror(SHOULDER + ARM * d, s)
    arm_r = lambda d: float(np.interp(d, D + [.44, .48, .51], R + [.0350, .0305, .0290]))
    fd = np.linspace(-.045, .40, 21)
    for s in (1, -1):
        n, w = side_name(s), arm_w(s)
        fold = lambda d, a: .0022 * np.sin(d * 150 + a * 2 * s) * (G(d - .27, .06) + .45 * G(d - .10, .05) + .5 * G(d - .37, .03))
        tuck = [mirror(v(*q), s) for q in ((.088, .008, 1.372), (.112, .007, 1.380), (.138, .006, 1.386))]
        long = [d for d in fd if d > .012]
        path, wide = tuck + [arm(s, d) for d in long], [.044, .052, .0575] + [arm_r(d) for d in long]
        sweep(b, path, lambda i, a: wide[i] + .004 + (fold(long[i - 3], a) if i > 2 else 0), lambda i, p: coral if np.dot(mirror(p, s) - SHOULDER, ARM) < .078 else ivory, w, n=18, side=(0, 1, 0))
        def cuff(d, r, h, colour, o=.6):
            b.tube([arm(s, d), arm(s, d + h)], [r, r], colour, w, n=24, side=(0, 1, 0), bevel=.10, outline=o)
        cuff(.075, .0605, .010, brick, .2)
        cuff(.385, .0510, .030, coral); cuff(.383, .0525, .006, brick, .2); cuff(.412, .0525, .006, brick, .2)
        # Glove
        sweep(b, [arm(s, d) for d in np.linspace(.40, .515, 6)], lambda i, a: np.interp(i, [0, 3, 5], [.0365, .0320, .0300]) + .001 * np.sin(i * 2.4), night2, w, n=14, side=(0, 1, 0))
        cuff(.462, .0355, .014, teal, .4)
        hand(b, s, night2)
        back = unit(v(.643 * s, 0, .766))                             # away from the palm
        for y in (-.029, -.0095, .0105, .029):
            b.ball(arm(s, .265 + .235 + .083) + v(0, y, 0) + back * .0125, (.0088, .0070, .0050), coral, 'hand' + n, n=10, rows=6, axis=back, outline=.2)
        b.ball(arm(s, .265 + .235 + .045) + back * .0170, (.026, .024, .0060), teal, 'hand' + n, n=14, rows=7, axis=back, outline=.3)
    # Barometer, glowing a little.
    up = unit(v(.643, -.25, .766)); c = arm(1, .345) + up * .050
    strapc = lambda s, d: arm(s, d)
    b.tube([arm(1, .330), arm(1, .360)], [.0535, .0530], leather, arm_w(1), n=24, side=(0, 1, 0), bevel=.08, outline=.5)
    b.ball(c, (.024, .024, .012), gold, 'foreArmL', n=18, rows=8, axis=up, outline=.5)
    b.ball(c + up * .0055, (.0185, .0185, .0095), amber, 'foreArmL', n=18, rows=8, axis=up, outline=0, glow=1.0)
    b.tube([c + up * .0150, c + up * .0150 + unit(np.cross(up, v(0, 1, 0))) * .012], [.0016, .0008], night2, 'foreArmL', n=6, outline=0)

    # Shoulder guard on the left: three overlapping plates with brass rims.
    for k, (d0, d1, size, bone) in enumerate(((.060, .125, .070, 'upperArmL'), (.015, .085, .078, 'upperArmL'), (-.030, .055, .084, 'clavicleL'))):
        outw = unit(v(.45, 0, .90)); fwd = v(0, -1, 0)
        def shell(q, u, off, d0=d0, d1=d1, size=size):
            a = q * 1.75
            r = size * (1 - .16 * u ** 2) * (np.sqrt(1 - .62 * (1 - u) ** 2) if k == 2 else 1) + off
            return SHOULDER + ARM * (d0 + (d1 - d0) * u) + unit(np.cross(fwd, ARM)) * np.cos(a) * r * -1 * np.sign(np.dot(np.cross(fwd, ARM), v(-1, 0, -1))) + fwd * np.sin(a) * r * .96
        cols, rows = np.linspace(-1, 1, 15), np.linspace(0, 1, 5)
        f = [[shell(q, u, .006) for q in cols] for u in rows]; g = [[shell(q, u, -.001) for q in cols] for u in rows]
        ws = blend([(-.05, 'clavicleL'), (.10, 'upperArmL')]) if k == 2 else blend([(-.12, 'clavicleL'), (.06, 'upperArmL')])
        wf = lambda p, ws=ws: ws(float(np.dot(p - SHOULDER, ARM)))
        b.rings([x + y[::-1] for x, y in zip(f, g)], teal if k != 1 else deep, wf, outline=.8)
        b.tube([shell(q, 1, .0055) for q in cols], [.0036] * 15, gold, wf, n=7, side=(0, 0, 1), outline=.3)
        if k == 2:
            b.tube([shell(q, 0, .0055) for q in cols], [.0032] * 15, gold, wf, n=7, side=(0, 0, 1), outline=.2)
            for q in (-.72, 0, .72):
                b.ball(shell(q, .5, .0075), .0058, gold, wf, n=9, rows=6, outline=0)

    # ---- Head
    f = Face()
    f.mesh(b, skin, blush); f.ears(b, skin, inner)
    f.lips(b, '#97443C', '#B4584B', '#4B1F20')
    f.eyes(b, skin, '#8C4E38', ('#3FA08C', '#7FD0A8'), '#17413F', '#1A1218')
    f.brows(b, '#2B1A20')
    for x, z in ((.030, 1.600), (.038, 1.606), (.046, 1.597), (.053, 1.604), (.024, 1.606), (.041, 1.590), (.034, 1.594)):   # freckles
        for s in (1, -1):
            b.ball(f.at(x * s + .001 * s, z + .0015 * s, .0002), (.0011, .0011, .0006), '#8F4F36', 'head', n=5, rows=4, axis=(0, -1, 0), outline=0)
    b.ball(v(.0985, .010, 1.586), .0050, gold, 'head', n=10, rows=7, outline=.2)          # one earring
    b.ball(v(.0985, .010, 1.575), (.0034, .0034, .0065), coral, 'head', n=9, rows=6, outline=.2)
    hair(b, f, ('#2A1A24', '#4A2130', coral))


def hair(b, f, tones):
    """Parted high on her left and swept across to jaw length on her right; short and tucked behind the left ear."""
    root, mid, tip = tones
    P = f.polar
    # The close cap everything grows from.
    line = lambda a: np.interp(a, [-180, -120, -88, -60, -20, 12, 40, 70, 95, 130, 180], [-40, -30, 2, 26, 42, 44, 38, 20, 6, -24, -40])
    rings, n = [], 40
    for k in np.linspace(0, 1, 8):
        rings.append([P(a, 86 + (line(a) - 86) * k, .016 * (1 - .75 * k ** 5) - .0022 * (.5 + .5 * np.cos(np.radians(a) * 22)) * k) for a in np.linspace(-180, 180, n + 1)[:-1]])
    rings.append([P(a, line(a), -.004) for a in np.linspace(-180, 180, n + 1)[:-1]])
    b.rings(rings, root, 'head', cap=(True, False))
    dark, dip, strong = (root, mid, tip, .30, .62), (root, mid, tip, .34, .80), (mid, tip, tip, .22, .40)
    L = [
        # Sweep over the brow to her right.
        ([(30, 58, .010), (6, 60, .034), (-24, 50, .042), (-50, 31, .036), (-70, 7, .028), (-76, -22, .024), (-66, -44, .020)], .026, .0095, dip),
        ([(28, 52, .010), (4, 53, .030), (-20, 44, .036), (-42, 28, .030), (-58, 9, .022), (-63, -10, .015)], .021, .0085, strong),
        ([(26, 47, .008), (6, 46.5, .022), (-14, 40, .026), (-32, 30, .021), (-46, 18, .013)], .014, .0070, dark),
        ([(32, 66, .012), (2, 70, .040), (-40, 58, .050), (-68, 34, .044), (-84, 6, .036), (-88, -24, .032), (-78, -50, .024)], .030, .0110, dark),
        ([(40, 74, .014), (-20, 78, .046), (-76, 62, .054), (-96, 34, .048), (-104, 4, .040), (-104, -26, .034), (-94, -52, .024)], .032, .0115, dip),
        ([(60, 80, .014), (-60, 84, .046), (-112, 60, .052), (-122, 30, .046), (-126, 0, .040), (-124, -30, .032), (-114, -54, .020)], .032, .0115, dark),
        ([(-60, 36, .016), (-78, 16, .036), (-88, -10, .036), (-90, -34, .028), (-80, -56, .014)], .020, .0085, strong),
        ([(-90, 30, .018), (-102, 6, .042), (-108, -22, .040), (-104, -46, .026), (-98, -60, .010)], .020, .0085, dip),
        # Back, falling to the nape.
        ([(120, 84, .012), (-150, 78, .040), (-146, 46, .050), (-146, 14, .046), (-146, -18, .038), (-140, -46, .022)], .032, .0115, dip),
        ([(140, 82, .012), (-178, 72, .042), (-172, 42, .050), (-170, 10, .046), (-170, -20, .038), (-166, -48, .020)], .032, .0115, dark),
        ([(120, 78, .012), (158, 66, .040), (162, 38, .046), (164, 8, .042), (166, -20, .034), (168, -48, .018)], .032, .0115, dip),
        ([(-130, 20, .024), (-134, -10, .044), (-134, -36, .034), (-126, -58, .012)], .020, .0085, strong),
        ([(-158, 14, .026), (-158, -16, .044), (-156, -42, .030), (-152, -62, .008)], .021, .0085, strong),
        ([(178, 12, .026), (178, -18, .042), (178, -44, .028), (-178, -64, .008)], .021, .0085, dip),
        # Left side: combed back behind the ear.
        ([(34, 62, .010), (62, 58, .026), (92, 44, .032), (118, 26, .032), (138, 4, .028), (150, -24, .018)], .026, .0095, dark),
        ([(36, 54, .009), (62, 46, .020), (88, 32, .024), (112, 18, .024), (132, -4, .020), (144, -32, .010)], .021, .0085, dip),
        ([(40, 46, .007), (62, 36, .015), (84, 24, .018), (104, 13, .017), (122, -6, .014), (134, -32, .008)], .016, .0070, dark),
        ([(42, 72, .012), (84, 68, .034), (118, 50, .040), (140, 26, .038), (152, -2, .032), (158, -34, .016)], .028, .0105, dip),
        ([(140, 10, .022), (146, -16, .032), (150, -42, .018), (154, -60, .006)], .018, .0080, strong),
        # Lift along the parting, and a few loose ends.
        ([(36, 60, .006), (20, 67, .024), (-10, 70, .042), (-46, 62, .052), (-78, 42, .048)], .015, .0075, strong),
        ([(24, 55, .012), (0, 60, .042), (-30, 52, .052), (-56, 34, .046), (-72, 14, .034)], .010, .0060, strong),
        ([(-52, 26, .020), (-66, 6, .034), (-70, -18, .030), (-60, -38, .026)], .008, .0050, dark),
        ([(100, 76, .016), (140, 70, .040), (165, 56, .052), (172, 36, .058)], .012, .0065, dip),
        ([(56, 34, .006), (72, 20, .012), (80, 4, .013), (80, -14, .008)], .007, .0045, strong),
    ]
    for pts, width, thick, colours in L:
        lock(b, [P(*p) for p in pts], width, thick, colours, m=11)


HEROES = {'wren': wren}
