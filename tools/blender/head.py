"""Heads: a sculpted cube-sphere, eyes with moving lids, brows, noses, hair and beards."""
import numpy as np
from geo import v, unit, TAU, spow
from body import EYE, EYE_R, INK, BONE, mirror, side_name

CENTRE = v(0, 0, 1.615)


class Head:
    def __init__(self, wide=1.0, jaw=.27, chin=.0, cheek=.007):
        self.wide, self.jaw, self.chin, self.cheek = wide, jaw, chin, cheek

    def at(self, d, off=0.0):
        """Surface point in direction d."""
        d = unit(np.asarray(d, float))
        q = d / (np.sum(np.abs(d) ** 2.35) ** (1 / 2.35))
        p = v(q[0] * .110 * self.wide, q[1] * .124, q[2] * .152)
        low = max(0, -q[2])
        front = max(0, -q[1])
        p[0] *= 1 - self.jaw * low ** 1.7
        p[1] *= 1 - .10 * low ** 2 * (q[1] > 0)
        p[1] -= (.012 + self.chin) * low ** 2 * front
        p[1] += .012 * low * max(0, q[1])
        g = lambda c, w: np.exp(-np.sum((d - unit(np.asarray(c, float))) ** 2) / w ** 2)
        bump = 0.0
        for s in (1, -1):
            bump += self.cheek * g((.62 * s, -.8, -.28), .32)
            bump -= .013 * g((.40 * s, -.9, .07), .22)
            bump += .005 * g((.35 * s, -.9, .33), .20)
        bump += .004 * g((0, -.9, -.55), .22)
        return CENTRE + p + d * (bump + off)

    def mesh(self, b, skin, n=8):
        verts, faces, seen = [], [], {}
        def vid(d):
            k = tuple(np.round(d, 5))
            if k not in seen:
                seen[k] = len(verts)
                verts.append(self.at(d))
            return seen[k]
        for ax in range(3):
            for sg in (1, -1):
                def pt(i, j):
                    a, c = np.tan((i / n - .5) * np.pi / 2), np.tan((j / n - .5) * np.pi / 2)
                    d = [0, 0, 0]
                    d[ax], d[(ax + 1) % 3], d[(ax + 2) % 3] = sg, a * sg, c
                    return unit(np.array(d, float))
                for i in range(n):
                    for j in range(n):
                        faces.append([vid(pt(i, j)), vid(pt(i + 1, j)), vid(pt(i + 1, j + 1)), vid(pt(i, j + 1))])
        b.add(verts, faces, skin, 'head')

    def ears(self, b, skin, inner):
        for s in (1, -1):
            c = self.at((s, .12, .0)) + v(.004 * s, 0, 0)
            b.ball(c, (.014, .024, .036), skin, 'head', n=8, rows=6, axis=(.12 * s, .15, 1), outline=.8)
            b.ball(c + v(.009 * s, -.004, .002), (.006, .013, .022), inner, 'head', n=7, rows=5, axis=(.12 * s, .15, 1), outline=0)

    def nose(self, b, skin, tip, size=1.0, bridge=1.0):
        rows = [(.036, .006, .006, -.004), (.022, .009 * bridge, .012, .003), (.004, .012, .016, .015), (-.020, .017, .019, .025), (-.036, .015, .012, .016)]
        pts, rad = [], []
        for z, hw, dep, out in rows:
            base = self.at((0, -1, (z + .010) / .125))
            pts.append(base + v(0, -out * size + .006, 0))
            rad.append((hw * size, dep * size))
        b.tube(pts, rad, lambda i, c: tip if c[2] < 1.612 else skin, 'head', n=8, side=(1, 0, 0), bevel=.5, outline=lambda p: .4 if p[2] < 1.604 else 0)

    def mouth(self, b, lip, smile=.006, width=.030, open_=.0045):
        n = 9
        up, lo = [], []
        for i in range(n):
            t = i / (n - 1) * 2 - 1
            z = -.080 + smile * t * t
            h = open_ * (1 - t * t) + .0012
            f = lambda zz, o: self.at((t * width / .110, -1, zz / .118), o)
            up.append(f(z + h, .0022)); lo.append(f(z - h, .0022))
        verts = up + lo + [p + v(0, .006, 0) for p in up] + [p + v(0, .006, 0) for p in lo]
        faces = []
        for i in range(n - 1):
            faces += [[i, i + 1, n + i + 1, n + i], [2 * n + i, i, i + 1, 2 * n + i + 1][::-1], [n + i, n + i + 1, 3 * n + i + 1, 3 * n + i][::-1]]
        b.add(verts, faces, lip[0], 'head', outline=0)
        pts = [self.at((t * width * .55 / .110, -1, -.0915 / .118), -.002) for t in (-1, -.4, .4, 1)]
        b.tube(pts, [.0035, .0055, .0055, .0035], lip[1], 'head', n=6, side=(0, 0, 1), outline=0)

    def eyes(self, b, skin, iris, lash=INK, droop=.0):
        """Eyeballs face -Y. Lids are part-shells which a bone rotates about X."""
        for s in (1, -1):
            c, r = mirror(EYE, s), EYE_R
            n, name = 12, side_name(s)
            def cone(angle, rad, pull=0.0):
                return [c + v(np.sin(angle) * np.cos(a) * rad * 1.12, -np.cos(angle) * rad - pull, np.sin(angle) * np.sin(a) * rad) for a in np.arange(n) / n * TAU]
            angles = [.32, .66, 1.0, 1.35, 1.75]
            rings = [cone(a, r) for a in angles]
            b.rings(rings, lambda i, p: iris if i < n else '#F7F1E2', 'head', cap=(False, False), outline=0)
            b.add(rings[0] + [c + v(0, -r, 0)], [[n, (j + 1) % n, j] for j in range(n)], INK, 'head', outline=0)
            # A lamp glint, always on the same side as light sources in print shading.
            g = c + v(.0075, -r * 1.0 - .0006, .0085)
            b.add([g + v(np.cos(a) * .0042, .0012, np.sin(a) * .0042) for a in np.arange(6) / 6 * TAU] + [g + v(0, -.001, 0)],
                  [[6, (j + 1) % 6, j] for j in range(6)], '#FFFFFF', 'head', outline=0)
            self._lid(b, c, r * 1.10, np.radians(27 - droop), np.radians(150), skin, lash, 'lid' + name, s)
            self._lid(b, c, r * 1.07, np.radians(-31), np.radians(-120), skin, None, 'head', s)

    def _lid(self, b, c, r, start, end, skin, lash, bone, s):
        m, rows = 9, 4
        def row(e, rad):
            out = []
            for i in range(m):
                t = i / (m - 1) * 2 - 1
                x = t * .985
                k = np.sqrt(max(1 - x * x, .02))
                e2 = e * (1 - .55 * abs(t) ** 3) if abs(e) < 1 else e
                out.append(c + v(x * rad * 1.15, -np.cos(e2) * rad * k, np.sin(e2) * rad * k))
            return out
        es = np.linspace(start, end, rows)
        grid = [row(e, r) for e in es] + [row(e, r * .93) for e in (es[-1], start)]
        b.rings(grid + [grid[0]], skin, bone, closed=False, outline=0)
        if lash:
            pts = row(start - .02, r * 1.03)
            tip = pts[-1] if s > 0 else pts[0]
            flick = tip + v(.006 * s, .002, .004)
            pts = pts + [flick] if s > 0 else [flick] + pts
            rad = [.0014] + [.0030] * (len(pts) - 2) + [.0014]
            b.tube(pts, rad, lash, bone, n=5, side=(0, 0, 1), outline=0)

    def brows(self, b, colour, thick=.0062, lift=0.0, angle=.0):
        for s in (1, -1):
            pts = [self.at((s * x, -1, (z + lift + angle * k)), .003) for k, (x, z) in enumerate([(.17, .385), (.32, .43), (.50, .44), (.68, .36)])]
            b.tube(pts, [(thick * .9, .005), (thick * 1.1, .006), (thick, .005), (thick * .45, .004)], colour, 'brow' + side_name(s), n=6, side=(0, 0, 1), outline=.35)

    def hair_cap(self, b, colour, hairline, thick=.018, grooves=9, depth=.2, n=26, rows=6, weight='head'):
        """hairline(a): lowest elevation (radians) hair reaches at azimuth a; 0 is the front."""
        outer, inner = [], []
        for i in range(rows + 1):
            k = i / rows
            o, q = [], []
            for a in np.arange(n) / n * TAU - np.pi:
                top, low = np.radians(84), hairline(a)
                e = top + (low - top) * k
                d = v(np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e))
                t = thick * (1 - .55 * k ** 4) * (1 - depth * (.5 + .5 * np.cos(a * grooves)) * k)
                o.append(self.at(d, t)); q.append(self.at(d, -.004))
            outer.append(o); inner.append(q)
        b.rings(outer + [inner[-1]], colour, weight, cap=(True, False))

    def locks(self, b, colour, specs, weight='head', n=7):
        """specs: list of (points as (azimuth deg, elevation deg, offset), radius, flatness)."""
        for pts, r, flat in specs:
            ps = []
            for a, e, off in pts:
                a, e = np.radians(a), np.radians(e)
                ps.append(self.at(v(np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)), off))
            m = len(ps)
            rad = [(r * k, r * k * flat) for k in np.interp(np.linspace(0, 1, m), [0, .35, .75, 1], [.55, 1, .8, .16])]
            nrm = unit(ps[m // 2] - CENTRE)
            t = unit(ps[-1] - ps[0])
            b.tube(ps, rad, colour, weight, n=n, side=np.cross(nrm, t), bevel=.2, outline=.8)


def hairline(front, side, back):
    """Elevation (degrees) at the front, temples and nape, blended smoothly."""
    xs = np.radians([0, 40, 75, 105, 180])
    ys = np.radians([front, front - 4, side, side - 14, back])
    return lambda a: float(np.interp(abs(a), xs, ys))
