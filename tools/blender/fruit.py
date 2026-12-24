"""Skip Plantain: a half-peeled banana who runs a ferry. Original to Webnite, on the shared skeleton."""
import numpy as np
from geo import v, unit, TAU, spow, blend
from body import ARM, SHOULDER, arm_w, boots, hand, leg_w, mirror, side_name, skeleton
from hero import Face, curve, sweep

PEEL, SHADE, INSIDE, FLESH, BROWN = '#FFD21F', '#E9A911', '#FFF0B0', '#FFF6D8', '#6A3F1E'
NAVY, WHITE, TEAL, GOLD, INKY = '#1F3566', '#F7F5EC', '#1C9C98', '#F2B33A', '#2A1A12'
EYE, BALL, LIP = v(.053, -.108, 1.655), .040, 1.345       # LIP: where the peel folds back

Z = [.755, .765, .79, .83, .89, .97, 1.07, 1.18, 1.30, 1.42, 1.54, 1.66, 1.76, 1.84, 1.90, 1.935, 1.945]
R = [.004, .030, .052, .088, .135, .172, .194, .200, .193, .183, .175, .162, .139, .108, .068, .028, .004]
SPINE = blend([(.90, 'hips'), (1.04, 'spine'), (1.17, 'chest'), (1.33, 'upperChest'), (1.56, 'head')])
weigh = lambda p: SPINE(p[2])
bow = lambda z: ((z - 1.22) / .70) ** 2                    # a banana's curve: middle forward, ends back and to one side


def skin(a, z, off=0.0):
    """The surface, a quarter turn round from the front at angle a. Five soft edges run down it."""
    r = float(np.interp(z, Z, R)) * (1 + .028 * np.cos(5 * a)) + off
    return v(np.sin(a) * r + .075 * bow(z) * (1 if z > 1.22 else .5), .000 + .055 * bow(z) - np.cos(a) * r * .90, z)


def front(x, z, off=0.0):
    r = float(np.interp(z, Z, R))
    return skin(np.arcsin(np.clip(x / r, -.99, .99)), z, off)


def eye(s):
    return mirror(EYE, s) + v(.075 * bow(EYE[2]), 0, 0)


def bones():
    """Eyes sit where the curved head puts them, so the lids and brows turn about them there."""
    b = skeleton()
    for s in (1, -1):
        n, e = side_name(s), eye(s)
        b['lid' + n] = (e, e + v(0, -.03, 0), 'head')
        b['brow' + n] = (e + v(0, -.02, .05), e + v(.02 * s, -.02, .05), 'head')
    return b


def flap(b, a, long, wide):
    """A strip of peel folded over and hanging down: pale inside out, yellow underneath, brown at the point."""
    out, side = unit(v(np.sin(a), -np.cos(a), 0)), unit(v(np.cos(a), np.sin(a), 0))
    base = skin(a, LIP - .03, .002)
    pts = curve([base, base + out * .022 + v(0, 0, .045), base + out * .060 + v(0, 0, .050), base + out * .088 + v(0, 0, .005),
                 base + out * .092 + v(0, 0, -long * .45), base + out * .082 + v(0, 0, -long * .8), base + out * .100 + v(0, 0, -long)], 17)
    ks = np.linspace(0, 1, 17)
    radii = [(wide * float(np.interp(k, [0, .25, .5, .75, .93, 1], [1, 1, .92, .62, .24, .10])), .0075) for k in ks]
    b.tube(pts, radii, lambda i, c: BROWN if i // 13 >= 15 else INSIDE if i % 13 < 6 else PEEL, weigh, n=18, side=side, bevel=0, e=2.4, outline=.8)


def skipper(b):
    # ---- Fruit above, peel below
    turn = np.arange(50) / 50 * TAU
    low, top = [z for z in Z if z < LIP - .02], [z for z in Z if z > LIP]
    b.rings([[skin(a, z) for a in turn] for z in np.linspace(LIP - .06, 1.80, 18)] + [[skin(a, z) for a in turn] for z in np.linspace(1.82, 1.944, 9)], lambda i, p: '#D9B36A' if p[2] > 1.928 else FLESH, weigh, air=.5)
    zs = sorted(set(low) | set(np.linspace(.90, LIP, 14)))
    b.rings([[skin(a, z, .010) for a in turn] for z in zs] + [[skin(a, LIP - .004, .001) for a in turn]], lambda i, p: BROWN if p[2] < .785 else '#B9C437' if p[2] < .83 else SHADE if (i % 50) % 10 in (4, 5) else PEEL, weigh)
    rng = np.random.default_rng(4)
    for _ in range(26):                                       # ripe freckles
        a, z, k = rng.random() * TAU, rng.uniform(1.06, 1.31), rng.uniform(.6, 1.3)
        b.ball(skin(a, z, .0102), (.0042 * k, .0095 * k, .0014), '#A8691F', weigh, n=8, rows=5, axis=unit(v(np.sin(a), -np.cos(a), 0)), outline=0)
    for a, long, wide in ((.66, .25, .066), (-.66, .29, .066), (2.36, .30, .064), (-2.36, .26, .064)):
        flap(b, a, long, wide)

    # ---- Face
    face = Face()
    for s in (1, -1):
        c, r, n = eye(s), BALL, 26
        gaze = lambda q, a: c + v(np.sin(q) * np.cos(a) * r, -np.cos(q) * r, np.sin(q) * np.sin(a) * r * 1.03)
        spin, steps = np.arange(n) / n * TAU, [.24, .36, .50, .57, .61, .9, 1.2, 1.55, 1.9]
        hues = ['#2F7FC4', '#6CC4F2', '#173E73', '#173E73', '#FFFFFF', '#FBF7F2', '#F3EAD8', '#E2D3B4']
        b.rings([[gaze(q, a) for a in spin] for q in steps], lambda i, p: hues[i // n], 'head', cap=(False, False), outline=0)
        b.add([gaze(.24, a) for a in spin] + [gaze(0, 0)], [[n, (j + 1) % n, j] for j in range(n)], '#0E0B10', 'head', outline=0)
        for x, z, k in ((.011, .014, .0062), (-.010, -.011, .0030)):
            g = c + v(x, -np.sqrt(r * r - x * x - z * z) - .0016, z)
            b.add([g + v(np.cos(a) * k, .001, np.sin(a) * k) for a in np.arange(12) / 12 * TAU] + [g], [[12, (j + 1) % 12, j] for j in range(12)], '#FFFFFF', 'head', outline=0)
        face._lid(b, c, r * 1.10, 34, 150, '#F3D487', 'lid' + side_name(s), s, None)      # sleepy, easy-going lids
        face._lid(b, c, r * 1.06, -44, -110, '#FBE7B4', 'head', s, None)
        brow = curve([front(x * s, z + (.010 if s > 0 else 0), .012) for x, z in ((.020, 1.728), (.046, 1.748), (.078, 1.744), (.100, 1.722))], 11)
        b.tube(brow, [(k, .0065) for k in np.interp(np.linspace(0, 1, 11), [0, .25, .6, 1], [.0075, .0120, .0095, .0020])], BROWN, 'brow' + side_name(s), n=9, side=(0, 0, 1), outline=.4)
        # Half of a curled moustache.
        tash = curve([front(s * x, z, off) for x, z, off in ((.002, 1.568, .014), (.026, 1.572, .020), (.056, 1.556, .020), (.088, 1.549, .018), (.112, 1.566, .018), (.114, 1.588, .017), (.100, 1.592, .015))], 17)
        b.tube(tash, [(k, k * .72) for k in np.interp(np.linspace(0, 1, 17), [0, .2, .45, .75, 1], [.0120, .0190, .0150, .0080, .0025])], BROWN, 'head', n=12, side=(0, 0, 1), bevel=0, outline=.5)
    ts = np.linspace(-1, 1, 15)
    top = lambda t: 1.540 + .008 * t * t + .006 * t
    low = lambda t: top(t) - .044 * (1 - abs(t) ** 2.2) - .0004
    at = lambda t, k, off: front(t * .056, low(t) + (top(t) - low(t)) * k, off)
    b.rings([[at(t, k, .0035) for t in ts] for k in np.linspace(0, 1, 5)], '#5B1F1C', 'head', closed=False, outline=0, air=.2)
    b.rings([[at(t, k, .0050) for t in ts[3:12]] for k in np.linspace(.03, .38, 4)], '#F0705F', 'head', closed=False, outline=0, air=.2)
    for x0, x1, tone in ((-.62, -.22, WHITE), (-.20, .20, WHITE), (.22, .60, GOLD)):         # one gold tooth
        b.rings([[at(t, k, .0065) for t in np.linspace(x0, x1, 5)] for k in (.62, .70, .99)], tone, 'head', closed=False, outline=0, air=.2)
    lips = [at(t, 1, .004) for t in ts] + [at(t, 0, .004) for t in ts[::-1][1:]]
    b.tube(lips, [.0032] * len(lips), INKY, 'head', n=7, side=(0, 1, 0), cap=(False, False), outline=0)

    # ---- Belt with a ship's wheel for a buckle
    def band(z_at, width, colour, off, thick=.009, **kw):
        rows = [(-width / 2, 0), (-width / 2, thick), (width / 2, thick), (width / 2, 0)]
        b.rings([[skin(a, z_at + dz, off + o) for a in turn] for dz, o in rows], colour, weigh, cap=(False, False), **kw)
    band(.985, .052, NAVY, .012, .011)
    for dz in (-.018, .018):
        band(.985 + dz, .0045, WHITE, .0225, .0016, outline=0)
    c = skin(0, .985, .030)
    around = [c + v(np.cos(a) * .029, 0, np.sin(a) * .029) for a in np.linspace(0, TAU, 21)]
    b.ball(c + v(0, .004, 0), (.027, .027, .005), TEAL, weigh, n=20, rows=6, axis=(0, -1, 0), outline=0)
    b.tube(around, [.0055] * 21, GOLD, weigh, n=8, side=(0, 1, 0), cap=(False, False), bevel=0, outline=.5)
    for k in range(4):
        d = v(np.cos(k * TAU / 8), 0, np.sin(k * TAU / 8))
        b.tube([c - d * .042 + v(0, -.003, 0), c + d * .042 + v(0, -.003, 0)], [.0032, .0032], GOLD, weigh, n=7, side=(0, 1, 0), outline=.3)
    b.ball(c + v(0, -.005, 0), (.009, .009, .005), GOLD, weigh, n=12, rows=6, axis=(0, -1, 0), outline=0)

    # ---- Arms: a striped sailor's sleeve, rolled up, a yellow forearm and white gloves
    arm = lambda s, d: mirror(SHOULDER + ARM * d, s)
    for s in (1, -1):
        w, n = arm_w(s), side_name(s)
        edges = np.linspace(-.01, .245, 10)
        rad = lambda d: float(np.interp(d, [-.01, .05, .14, .25, .33, .43], [.050, .060, .054, .049, .043, .035]))
        for k, (d0, d1) in enumerate(zip(edges[:-1], edges[1:])):
            b.rings([[arm(s, d) + (unit(np.cross(ARM * v(s, 1, 1), v(0, 1, 0))) * np.cos(q) + v(0, 1, 0) * np.sin(q)) * rad(d) for q in np.arange(18) / 18 * TAU][::s] for d in (d0, (d0 + d1) / 2, d1)], (NAVY, WHITE)[k % 2], w, cap=(k == 0, k == 8))
        b.tube([arm(s, .232), arm(s, .262)], [.058, .058], WHITE, w, n=20, side=(0, 1, 0), bevel=.25, outline=.6)
        ds = np.linspace(.24, .46, 9)
        sweep(b, [arm(s, d) for d in ds], lambda i, a: rad(ds[i]) - .002, PEEL, w, n=16, side=(0, 1, 0))
        b.tube([arm(s, d) for d in (.425, .448, .478, .505)], [.048, .045, .034, .029], WHITE, w, n=18, side=(0, 1, 0), bevel=.2)
        b.tube([arm(s, .436), arm(s, .446)], [.0485, .0480], TEAL, w, n=18, side=(0, 1, 0), bevel=0, outline=0)
        hand(b, s, WHITE)

    # ---- Rolled navy trousers, bare yellow shins and deck boots
    x_at = lambda z: float(np.interp(z, [.1, .5, .93], [.104, .100, .086]))
    y_at = lambda z: float(np.interp(z, [.1, .3, .5, .9], [.013, .012, -.010, .008]))
    leg = lambda s, z: v(s * x_at(z), y_at(z), z)
    for s in (1, -1):
        w, zs = leg_w(s), np.linspace(.95, .44, 18)
        sweep(b, [leg(s, z) for z in zs], lambda i, a: float(np.interp(zs[i], [.44, .5, .7, .95], [.062, .062, .073, .080])), NAVY, w, n=18)
        b.tube([leg(s, .465), leg(s, .425)], [.070, .070], WHITE, w, n=20, side=(1, 0, 0), bevel=.25, outline=.6)
        b.tube([leg(s, z) for z in (.45, .38, .28)], [.050, .052, .046], PEEL, w, n=16, side=(1, 0, 0), bevel=0)
    boots(b, TEAL, sole='#F1E3C2', top=.29, trim=WHITE, r=1.0)


skipper.bones = bones
FRUIT = {'skip': skipper}
