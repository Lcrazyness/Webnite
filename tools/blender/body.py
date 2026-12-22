"""The shared salvager body: joints, skin weights, torso, limbs, head and hands."""
import numpy as np
from geo import v, unit, blend, TAU, spow

INK, BONE, RUST, TEAL, KELP, FOG = '#14181C', '#EDE3CC', '#A4492A', '#12454F', '#3F6B4A', '#9DB3B8'
AMBER, BRASS, LEATHER, DARK_LEATHER = '#F2A93B', '#B98A3E', '#7A4A2C', '#4B2F20'

ARM = unit(v(np.cos(np.radians(50)), 0, -np.sin(np.radians(50))))
SHOULDER = v(.172, .005, 1.395)
ELBOW = SHOULDER + ARM * .265
WRIST = ELBOW + ARM * .235
HIP, KNEE, ANKLE = v(.095, .0, .91), v(.1, -.012, .50), v(.104, .012, .105)
EYE = v(.0425, -.0905, 1.628)
EYE_R = .0310


def mirror(p, s):
    return v(p[0] * s, p[1], p[2])


def side_name(s):
    return 'L' if s > 0 else 'R'


def skeleton():
    """name -> (head, tail, parent)"""
    b = {
        'root': (v(0, 0, 0), v(0, 0, .2), None),
        'hips': (v(0, 0, .93), v(0, 0, 1.03), 'root'),
        'spine': (v(0, 0, 1.03), v(0, 0, 1.16), 'hips'),
        'chest': (v(0, 0, 1.16), v(0, 0, 1.30), 'spine'),
        'upperChest': (v(0, 0, 1.30), v(0, 0, 1.45), 'chest'),
        'neck': (v(0, .008, 1.45), v(0, 0, 1.51), 'upperChest'),
        'head': (v(0, 0, 1.51), v(0, 0, 1.77), 'neck'),
        'hat': (v(0, .01, 1.70), v(0, .01, 1.85), 'head'),
        'lantern': (v(-.185, .02, .955), v(-.185, .02, .80), 'hips'),
        'pack': (v(0, .13, 1.25), v(0, .13, 1.0), 'upperChest'),
        'braid1': (v(0, .13, 1.56), v(0, .15, 1.42), 'head'),
        'braid2': (v(0, .15, 1.42), v(0, .16, 1.26), 'braid1'),
        'braid3': (v(0, .16, 1.26), v(0, .16, 1.06), 'braid2'),
    }
    for s in (1, -1):
        n = side_name(s)
        m = lambda p: mirror(p, s)
        hand_end, tip = WRIST + ARM * .085, WRIST + ARM * .165
        b |= {
            'lid' + n: (m(EYE), m(EYE + v(0, -.03, 0)), 'head'),
            'brow' + n: (m(EYE + v(0, -.02, .035)), m(EYE + v(.02, -.02, .035)), 'head'),
            'clavicle' + n: (m(v(.03, 0, 1.40)), m(SHOULDER), 'upperChest'),
            'upperArm' + n: (m(SHOULDER), m(ELBOW), 'clavicle' + n),
            'foreArm' + n: (m(ELBOW), m(WRIST), 'upperArm' + n),
            'hand' + n: (m(WRIST), m(hand_end), 'foreArm' + n),
            'index1' + n: (m(hand_end + v(0, -.027, 0)), m(hand_end + v(0, -.027, 0) + ARM * .04), 'hand' + n),
            'index2' + n: (m(hand_end + v(0, -.027, 0) + ARM * .04), m(tip + v(0, -.027, 0)), 'index1' + n),
            'fingers1' + n: (m(hand_end + v(0, .012, 0)), m(hand_end + v(0, .012, 0) + ARM * .04), 'hand' + n),
            'fingers2' + n: (m(hand_end + v(0, .012, 0) + ARM * .04), m(tip + v(0, .012, 0)), 'fingers1' + n),
            'thumb1' + n: (m(WRIST + ARM * .025 + v(0, -.03, 0)), m(WRIST + ARM * .06 + v(-.008, -.058, 0)), 'hand' + n),
            'thumb2' + n: (m(WRIST + ARM * .06 + v(-.008, -.058, 0)), m(WRIST + ARM * .095 + v(-.012, -.066, 0)), 'thumb1' + n),
            'thigh' + n: (m(HIP), m(KNEE), 'hips'),
            'shin' + n: (m(KNEE), m(ANKLE), 'thigh' + n),
            'foot' + n: (m(ANKLE), m(v(.108, -.11, .03)), 'shin' + n),
            'toe' + n: (m(v(.108, -.11, .03)), m(v(.108, -.19, .03)), 'foot' + n),
            'coatFront' + n: (m(v(.10, -.10, .93)), m(v(.13, -.15, .5)), 'hips'),
            'coatBack' + n: (m(v(.09, .10, .93)), m(v(.11, .16, .5)), 'hips'),
        }
    return b


SPINE_W = blend([(.96, 'hips'), (1.09, 'spine'), (1.23, 'chest'), (1.36, 'upperChest'), (1.44, 'upperChest'), (1.50, 'neck'), (1.54, 'head')])


def spine_w(p):
    return SPINE_W(p[2])


def leg_w(s):
    n = side_name(s)
    f = blend([(.05, 'foot' + n), (.15, 'shin' + n), (.42, 'shin' + n), (.57, 'thigh' + n), (.86, 'thigh' + n), (.98, 'hips')])
    return lambda p: f(p[2])


def arm_w(s):
    n = side_name(s)
    f = blend([(-.06, 'clavicle' + n), (.05, 'upperArm' + n), (.20, 'upperArm' + n), (.33, 'foreArm' + n), (.47, 'foreArm' + n), (.53, 'hand' + n)])
    return lambda p: f(float(np.dot(mirror(p, s) - SHOULDER, ARM)))


class Torso:
    """Torso as rows of (z, half width, half depth, y offset). Clothing samples the same surface."""
    ROWS = {
        'slim': [(.85, .118, .092, .012), (.90, .150, .110, .012), (.96, .152, .110, .008), (1.04, .125, .092, 0),
                 (1.12, .126, .094, -.004), (1.22, .146, .108, -.008), (1.30, .158, .110, -.004), (1.37, .160, .098, .004),
                 (1.415, .125, .080, .010), (1.45, .068, .062, .012)],
        'broad': [(.85, .122, .098, .010), (.90, .152, .116, .010), (.96, .156, .118, .004), (1.04, .150, .114, -.004),
                  (1.12, .154, .116, -.006), (1.22, .168, .120, -.006), (1.30, .180, .120, -.002), (1.37, .182, .106, .004),
                  (1.415, .146, .086, .010), (1.45, .074, .066, .012)],
    }

    def __init__(self, kind):
        self.rows = np.array(self.ROWS[kind])

    def at(self, a, z, off=0.0, e=2.35):
        r = [np.interp(z, self.rows[:, 0], self.rows[:, i]) for i in (1, 2, 3)]
        return v((r[0] + off) * spow(np.sin(a), 2 / e), r[2] - (r[1] + off) * spow(np.cos(a), 2 / e), z)

    def shell(self, b, z0, z1, off, colour, n=18, weight=spine_w, flare=0.0, cap=(True, True), rows=None):
        zs = sorted({z0, z1} | {z for z in self.rows[:, 0] if z0 + .01 < z < z1 - .01} | set(rows or []))
        out = [[self.at(a, z, off + flare * max(0, (z1 - z) / (z1 - z0)) ** 2) for a in np.arange(n) / n * TAU] for z in zs]
        b.rings(out, colour, weight, cap=cap)

    def patch(self, b, outline, off, colour, rows=5, cols=5, weight=spine_w):
        """A panel that follows the torso. outline: rows of (z, left angle, right angle)."""
        zs, lo, hi = (np.array(c, float) for c in zip(*outline))
        grid = []
        for z in np.linspace(zs[0], zs[-1], rows):
            a = np.linspace(np.interp(z, zs, lo), np.interp(z, zs, hi), cols)
            front = [self.at(q, z, off) for q in a]
            grid.append(front + [p + v(0, .012, 0) for p in front[::-1]])
        b.rings(grid, colour, weight, outline=0)

    def band(self, b, z_at, width, off, colour, n=20, weight=spine_w, thick=.007, **kw):
        """A strap or belt that hugs the torso. z_at(angle) gives its centre height."""
        lo, hi = -width / 2, width / 2
        rows = [(lo, 0), (lo, thick), (hi, thick), (hi, 0)]
        b.rings([[self.at(a, z_at(a) + dz, off + o) for a in np.arange(n) / n * TAU] for dz, o in rows],
                colour, weight, cap=(False, False), **kw)


def arms(b, sleeve, skin, sleeve_end, r=1.0, cuff=None, glove=None, wrap=None):
    """sleeve_end: distance down the arm where cloth stops (elbow .265, wrist .50)."""
    prof = [(-.05, .050), (0, .066), (.05, .068), (.13, .058), (.22, .049), (.265, .047), (.32, .049), (.40, .042), (.48, .034), (.515, .031)]
    at = lambda s, d: mirror(SHOULDER + ARM * d, s)
    rad = lambda d: float(np.interp(d, *zip(*prof)))
    for s in (1, -1):
        w = arm_w(s)
        ds = [d for d, _ in prof if d < sleeve_end - .02] + [sleeve_end]
        b.tube([at(s, d) for d in ds], [rad(d) * r + .008 for d in ds], sleeve, w, n=12)
        ds = [sleeve_end - .03] + [d for d, _ in prof if d > sleeve_end - .02]
        if len(ds) > 1:
            b.tube([at(s, d) for d in ds], [rad(d) for d in ds], skin, w, n=12)
        if cuff:
            b.tube([at(s, sleeve_end + d) for d in (-.028, .004)], [rad(sleeve_end) * r + .015] * 2, cuff, w, n=12, bevel=.25)
        if wrap:
            for k in range(4):
                d = .37 + k * .034
                b.tube([at(s, d), at(s, d + .024) + v(0, .003, 0)], [rad(d) + .007, rad(d + .02) + .007], wrap, w, n=15, bevel=.2)
        hand(b, s, glove or skin)
        if glove:
            b.tube([at(s, .455), at(s, .50)], [.045, .038], glove, w, n=12, bevel=.2)


def hand(b, s, colour):
    n = side_name(s)
    p = lambda d, y, inward=0.0: mirror(WRIST + ARM * d + v(-inward * .766, y, -inward * .643), s)
    b.tube([p(.0, 0), p(.03, 0), p(.065, .0), p(.09, .001)], [(.027, .021), (.039, .022), (.043, .021), (.040, .017)], colour, 'hand' + n, n=10, e=2.8)
    for y, long, bone in ((-.029, .072, 'index'), (-.0095, .080, 'fingers'), (.0105, .075, 'fingers'), (.029, .060, 'fingers')):
        w = blend([(.084, 'hand' + n), (.10, bone + '1' + n), (.112, bone + '1' + n), (.136, bone + '2' + n)])
        f = lambda q, w=w: w(float(np.dot(mirror(q, s) - WRIST, ARM)))
        b.tube([p(.075, y), p(.105, y), p(.125, y, .003), p(.085 + long, y, .010)], [.0125, .0125, .012, .0095], colour, f, n=7, outline=.7)
    w = blend([(.02, 'hand' + n), (.045, 'thumb1' + n), (.062, 'thumb1' + n), (.08, 'thumb2' + n)])
    f = lambda q: w(float(np.dot(mirror(q, s) - WRIST, ARM)))
    b.tube([p(.012, -.018), p(.04, -.044, .004), p(.066, -.058, .010), p(.098, -.066, .014)], [.016, .0155, .014, .010], colour, f, n=7, outline=.7)


def legs(b, cloth, r=1.0, end=.30, skin=None, patch=None, cuff=None):
    """Trousers down to height `end`, bare skin below if given."""
    prof = [(.95, .086, .0), (.89, .094, .0), (.78, .094, -.004), (.64, .076, -.008), (.54, .068, -.012), (.49, .066, -.014),
            (.42, .064, -.002), (.34, .064, .010), (.22, .050, .014), (.13, .042, .012)]
    zs, rs, ys = map(np.array, zip(*prof))
    at = lambda s, z: v(s * float(np.interp(z, [.1, .5, .91], [.104, .1, .092])), float(np.interp(z, zs[::-1], ys[::-1])), z)
    rad = lambda z: float(np.interp(z, zs[::-1], rs[::-1]))
    fit = lambda z: r + (min(r, .96) - r) * float(np.clip((z - .74) / .08, 0, 1))   # slim under tunics
    for s in (1, -1):
        w = leg_w(s)
        run = [z for z in zs if z > end + .02] + [end]
        b.tube([at(s, z) for z in run], [(rad(z) * fit(z) + .004, rad(z) * fit(z) + .006) for z in run], cloth, w, n=14, side=(1, 0, 0))
        if skin:
            run = [end + .03] + [z for z in zs if z < end + .02]
            b.tube([at(s, z) for z in run], [rad(z) * .92 for z in run], skin, w, n=12, side=(1, 0, 0))
        if cuff:
            b.tube([at(s, end + .03), at(s, end - .006)], [rad(end) * r + .016] * 2, cuff, w, n=14, side=(1, 0, 0), bevel=.2)
        if patch:
            c = at(s, .505) + v(0, -rad(.505) * r - .001, 0)
            b.box(c, (.085, .022, .105), patch, w, outline=.6)


def boots(b, colour, sole=INK, top=.30, trim=None, r=1.0):
    for s in (1, -1):
        n, w = side_name(s), leg_w(s)
        x = .104 * s
        zs = [top, top - .05, .17, .10, .06]
        rs = [.071, .068, .056, .054, .055]
        b.tube([v(x, .012 + .006 * (z < .2), z) for z in zs], [(k * r, k * r * 1.05) for k in rs], colour, w, n=14, side=(1, 0, 0))
        if trim:
            b.tube([v(x, .012, top + .014), v(x, .012, top - .022)], [.079 * r] * 2, trim, w, n=14, side=(1, 0, 0), bevel=.2)
        fw = blend([(-.15, 'toe' + n), (-.08, 'foot' + n)])
        fwt = lambda p: fw(p[1])
        # The foot runs heel to toe and swings out slightly.
        rows = [(.078, .038, .05), (.05, .051, .078), (0, .053, .092), (-.06, .055, .078), (-.12, .062, .060), (-.165, .058, .050), (-.197, .040, .038)]
        ring = lambda y, hw, h, lo: [v(x + s * (-y) * .05 + hw * spow(np.cos(a), .72), y, lo + (h - lo) * (.5 + .5 * spow(np.sin(a), .72))) for a in np.arange(10) / 10 * TAU]
        b.rings([ring(y, hw * r, h, .014) for y, hw, h in rows][::-1], colour, fwt)
        b.rings([ring(y * 1.03, hw * r + .007, .024, 0) for y, hw, h in rows][::-1], sole, fwt)
