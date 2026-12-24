"""Pure-geometry helpers for building stylised models from lofted rings.

Axes follow Blender: +Z up, -Y is the way the character faces, +X is the
character's left. Every part carries face colours, skin weights, an outline
width factor and a glow factor.
"""
import numpy as np

TAU = np.pi * 2
DETAIL = .60    # scales segment counts of round shapes, to hold the triangle budget


def v(*a):
    return np.array(a, dtype=float)


def unit(a):
    return a / (np.linalg.norm(a) or 1.0)


def srgb(hex_colour):
    h = hex_colour.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def spow(x, p):
    return np.sign(x) * np.abs(x) ** p


class Builder:
    """Collects parts into one mesh."""

    def __init__(self):
        self.verts, self.weights, self.outline = [], [], []
        self.faces, self.colours, self.glow = [], [], []
        self.shades = []        # one brightness per corner, or None
        self.airs = []          # how much of the baked shade a face takes

    def add(self, verts, faces, colour, weight, outline=1.0, glow=0.0, shade=None, air=1.0):
        """colour: hex or fn(face_index, centre)->hex. weight: bone name or fn(pos)->dict. shade: fn(pos)->brightness."""
        base = len(self.verts)
        for p in verts:
            self.verts.append(p)
            self.weights.append({weight: 1.0} if isinstance(weight, str) else weight(p))
            self.outline.append(outline(p) if callable(outline) else outline)
        for i, f in enumerate(faces):
            self.faces.append([base + k for k in f])
            c = colour(i, np.mean([verts[k] for k in f], axis=0)) if callable(colour) else colour
            self.colours.append(srgb(c))
            self.glow.append(glow)
            self.airs.append(air)
            self.shades.append([shade(verts[k]) for k in f] if shade else None)

    def triangles(self):
        return sum(len(f) - 2 for f in self.faces)

    # --- shapes -----------------------------------------------------------
    def rings(self, rings, colour, weight, closed=True, cap=(True, True), **kw):
        """Skin a list of equal-length rings. Rings wind anticlockwise seen from the end."""
        n = len(rings[0])
        verts = [p for r in rings for p in r]
        faces = []
        for i in range(len(rings) - 1):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                faces.append([i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j])
        for end, on in enumerate(cap):
            if not on or not closed:
                continue
            row = 0 if end == 0 else (len(rings) - 1) * n
            verts.append(np.mean(rings[0 if end == 0 else -1], axis=0))
            c = len(verts) - 1
            for j in range(n):
                k = (j + 1) % n
                faces.append([c, row + k, row + j] if end == 0 else [c, row + j, row + k])
        self.add(verts, faces, colour, weight, **kw)

    def tube(self, points, radii, colour, weight, n=10, side=(0, 1, 0), e=2.0, bevel=0.35, cap=(True, True), **kw):
        """Tube along points. radii: scalar or (side radius, normal radius) per point."""
        n = max(5, round(n * DETAIL))
        pts = [np.asarray(p, float) for p in points]
        rad = [(r, r) if np.isscalar(r) else r for r in radii]
        if bevel:
            t0, t1 = unit(pts[1] - pts[0]), unit(pts[-1] - pts[-2])
            if cap[0]:
                r = min(rad[0])
                pts.insert(0, pts[0] - t0 * r * bevel)
                rad.insert(0, (rad[0][0] * .62, rad[0][1] * .62))
            if cap[1]:
                r = min(rad[-1])
                pts.append(pts[-1] + t1 * r * bevel)
                rad.append((rad[-1][0] * .62, rad[-1][1] * .62))
        out, s = [], np.asarray(side, float)
        for i, p in enumerate(pts):
            t = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
            s = unit(s - t * np.dot(s, t))
            m = np.cross(t, s)
            a = np.arange(n) / n * TAU
            out.append([p + s * rad[i][0] * spow(np.cos(q), 2 / e) + m * rad[i][1] * spow(np.sin(q), 2 / e) for q in a])
        self.rings(out, colour, weight, cap=cap, **kw)

    def ball(self, centre, r, colour, weight, n=10, rows=6, axis=(0, 0, 1), **kw):
        """Ellipsoid. r: scalar or (x, y, z) in a frame whose z runs along axis."""
        n, rows = max(5, round(n * DETAIL)), max(4, round(rows * DETAIL))
        r = np.array([r] * 3 if np.isscalar(r) else r, float)
        z = unit(np.asarray(axis, float))
        x = unit(np.cross([0, 1, 0], z)) if abs(z[1]) < .95 else v(1, 0, 0)
        y = np.cross(z, x)
        out = []
        for i in range(1, rows):
            q = -np.pi / 2 + np.pi * i / rows
            out.append([np.asarray(centre) + x * r[0] * np.cos(q) * np.cos(a) + y * r[1] * np.cos(q) * np.sin(a)
                        + z * r[2] * np.sin(q) for a in np.arange(n) / n * TAU])
        first, last = out[0], out[-1]
        self.rings(out, colour, weight, cap=(False, False), **kw)
        # Poles sit on the ellipsoid, not on the ring plane.
        for ring, s in ((first, -1), (last, 1)):
            tip = np.asarray(centre) + z * r[2] * s
            f = [[n, (j + 1) % n, j] if s < 0 else [n, j, (j + 1) % n] for j in range(n)]
            self.add(list(ring) + [tip], f, colour, weight, **kw)

    def lathe(self, centre, profile, colour, weight, n=16, sx=1.0, sy=1.0, warp=None, **kw):
        """Surface of revolution around Z. profile: (radius, z) from bottom/outside to top."""
        n, out = max(6, round(n * DETAIL)), []
        for r, z in profile:
            ring = []
            for a in np.arange(n) / n * TAU:
                p = v(np.cos(a) * r * sx, np.sin(a) * r * sy, z)
                ring.append(np.asarray(centre) + (warp(p, a) if warp else p))
            out.append(ring)
        self.rings(out, colour, weight, **kw)

    def box(self, centre, size, colour, weight, n=8, e=5.0, lean=0.0, **kw):
        """Rounded box, tall axis Z."""
        c, (x, y, z) = np.asarray(centre, float), np.asarray(size, float) / 2
        b = min(x, y, z) * .35
        rows = [(-z, 1 - b / max(x, y)), (-z + b, 1), (z - b, 1), (z, 1 - b / max(x, y))]
        out = [[c + v(spow(np.cos(a), 2 / e) * x * k, spow(np.sin(a), 2 / e) * y * k + lean * h, h)
                for a in np.arange(n) / n * TAU + TAU / n / 2] for h, k in rows]
        self.rings(out, colour, weight, **kw)


def blend(table):
    """Make a weight function from [(coordinate, bone), ...] rows along one number."""
    xs = [t[0] for t in table]

    def at(x):
        if x <= xs[0]:
            return {table[0][1]: 1.0}
        if x >= xs[-1]:
            return {table[-1][1]: 1.0}
        i = int(np.searchsorted(xs, x)) - 1
        k = (x - xs[i]) / (xs[i + 1] - xs[i])
        k = k * k * (3 - 2 * k)
        a, b = table[i][1], table[i + 1][1]
        return {a: 1.0} if a == b else {a: 1 - k, b: k}
    return at
