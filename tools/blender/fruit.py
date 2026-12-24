"""Pip Pitaya: a dragon fruit who took up salvage. Original to Webnite, on the shared skeleton."""
import numpy as np
from geo import v, unit, TAU, spow, blend
from body import ARM, HIP, SHOULDER, arm_w, boots, hand, leg_w, mirror, side_name, skeleton
from hero import Face, curve, sweep

RIND, DEEP, LEAF, TIP = '#E92C7E', '#B5165E', '#7CC23A', '#D6F06A'
FLESH, SEED, CREAM, GOLD, LEATHER, INKY = '#FFF6F0', '#33202F', '#FFF1D8', '#F2B33A', '#6B3B2A', '#2A1626'
EYE = v(.064, -.140, 1.640)
BALL = .047

Z = [.790, .800, .825, .87, .93, 1.02, 1.14, 1.28, 1.42, 1.55, 1.66, 1.75, 1.82, 1.865, 1.885, 1.890]
R = [.004, .050, .096, .136, .165, .194, .218, .230, .226, .214, .195, .167, .128, .080, .036, .004]
SPINE = blend([(.90, 'hips'), (1.04, 'spine'), (1.17, 'chest'), (1.33, 'upperChest'), (1.58, 'head')])
weigh = lambda p: SPINE(p[2])


def bones():
    """Eyes sit further forward and wider than a person's, so the lids and brows turn about them there."""
    b = skeleton()
    for s in (1, -1):
        n, e = side_name(s), mirror(EYE, s)
        b['lid' + n] = (e, e + v(0, -.03, 0), 'head')
        b['brow' + n] = (e + v(0, -.02, .06), e + v(.02 * s, -.02, .06), 'head')
    return b


def skin(a, z, off=0.0):
    """The rind, a quarter turn round from the front at angle a."""
    r = float(np.interp(z, Z, R)) + off
    return v(np.sin(a) * r, .008 - np.cos(a) * r * .86, z)


def front(x, z, off=0.0):
    r = float(np.interp(z, Z, R))
    return skin(np.arcsin(np.clip(x / r, -.99, .99)), z, off)


def scale(b, a, z, long, wide, lift, colours=(RIND, LEAF, TIP), lean=0.0, weight=None, droop=0.0):
    """One curling scale of the rind: pink where it grows, green toward the point."""
    base, out = skin(a, z, -.006), unit(v(np.sin(a), -np.cos(a), 0))
    side = unit(v(np.cos(a), np.sin(a), 0))
    pts = curve([base, base + out * lift * .55 + v(0, 0, long * .34), base + out * lift * 1.0 + v(0, 0, long * .70) + side * lean * .4,
                 base + out * lift * (1.55 + droop) + v(0, 0, long * (1 - droop * .4)) + side * lean], 9)
    ks = np.linspace(0, 1, 9)
    radii = [(wide * float(np.interp(k, [0, .12, .32, .55, .8, 1], [.42, .80, 1, .80, .38, .04])), .0085 * (1 - .75 * k)) for k in ks]
    def tone(i, c):
        k = np.linalg.norm(c - base) / long
        return colours[0] if k < .42 else colours[1] if k < .80 else colours[2]
    b.tube(pts, radii, tone, weight or weigh, n=14, side=side, bevel=0, outline=.75)


def pip(b):
    # ---- Rind
    fine = np.concatenate([Z[:4], np.linspace(.90, 1.78, 24), Z[-4:]])
    turn = np.arange(44) / 44 * TAU
    b.rings([[skin(a, z, .0035 * np.sin(a * 6 + z * 9) * np.sin(np.pi * np.clip((z - .79) / 1.1, 0, 1))) for a in turn] for z in fine], lambda i, p: RIND if p[2] > .92 else DEEP, weigh)

    # ---- The cut face: pale flesh with a rim of rind round it, speckled with seeds
    mz, hx, hz = 1.578, .150, .190
    edge = lambda q, k: (spow(np.cos(q), .86) * hx * k, mz + spow(np.sin(q), .86) * hz * k)
    round_ = np.arange(44) / 44 * TAU
    ring = lambda k, off: [front(*edge(q, k), off) for q in round_]
    b.rings([ring(1.0, -.003), ring(.985, .007), ring(.80, .0085), ring(.6, .0085), ring(.4, .0085), ring(.2, .0085), ring(.02, .0085)], FLESH, weigh, outline=0, air=.4)
    rim = ring(1.02, .005) + [ring(1.02, .005)[0]]
    b.tube(rim, [(.0105, .0085)] * 45, '#FF6BA8', weigh, n=9, side=(0, 1, 0), cap=(False, False), bevel=0, outline=.5)
    rng, seeds = np.random.default_rng(11), []
    while len(seeds) < 64:
        q, k = rng.random() * TAU, .92 * np.sqrt(rng.random())
        x, z = edge(q, k)
        if any(np.hypot(x - s * EYE[0], (z - EYE[2]) * .9) < .066 for s in (1, -1)) or (abs(x) < .096 and 1.452 < z < 1.556) or any(np.hypot(x - i, z - j) < .0165 for i, j in seeds):
            continue
        seeds.append((x, z))
        b.ball(front(x, z, .0088), (.0030, .0046, .0018), SEED, weigh, n=8, rows=5, axis=unit(front(x, z, 1) - front(x, z)), outline=0)

    # ---- Eyes, lids and brows
    face = Face()
    for s in (1, -1):
        c, r, n = mirror(EYE, s), BALL, 26
        gaze = lambda q, a, k=1.0: c + v(np.sin(q) * np.cos(a) * r * 1.02 * k, -np.cos(q) * r * k, np.sin(q) * np.sin(a) * r * 1.10 * k)
        spin, steps = np.arange(n) / n * TAU, [.26, .38, .52, .60, .64, .9, 1.2, 1.55, 1.9]
        hues = ['#5DB52E', '#A6E04A', '#2C6B22', '#2C6B22', '#FFFFFF', '#FBF7F2', '#EFE7E2', '#DDD0CC']
        b.rings([[gaze(q, a) for a in spin] for q in steps], lambda i, p: hues[i // n], 'head', cap=(False, False), outline=0)
        b.add([gaze(.26, a) for a in spin] + [gaze(0, 0)], [[n, (j + 1) % n, j] for j in range(n)], '#120A12', 'head', outline=0)
        for x, z, k in ((.013, .016, .0074), (-.012, -.013, .0036)):
            g = c + v(x, -np.sqrt(r * r - x * x - z * z) - .0014, z)
            b.add([g + v(np.cos(a) * k, .001, np.sin(a) * k) for a in np.arange(12) / 12 * TAU] + [g], [[12, (j + 1) % 12, j] for j in range(12)], '#FFFFFF', 'head', outline=0)
        face._lid(b, c, r * 1.085, 42, 150, '#FFC4DA', 'lid' + side_name(s), s, INKY)
        face._lid(b, c, r * 1.05, -46, -110, '#FFE3EC', 'head', s, None)
        brow = curve([front(x * s, z, .016) for x, z in ((.026, 1.722), (.050, 1.738), (.082, 1.734), (.106, 1.712))], 11)
        b.tube(brow, [(k, .0065) for k in np.interp(np.linspace(0, 1, 11), [0, .2, .6, 1], [.0085, .0125, .0100, .0020])], '#4E8F2A', 'brow' + side_name(s), n=9, side=(0, 0, 1), outline=.4)
        b.ball(front(.106 * s, 1.560, .0080), (.0200, .0130, .0025), '#FF9CC2', weigh, n=16, rows=6, axis=unit(front(.106 * s, 1.56, 1) - front(.106 * s, 1.56)), outline=0)

    # ---- A crooked grin with two big teeth and a tongue
    ts = np.linspace(-1, 1, 17)
    top = lambda t: 1.532 + .012 * t * t + .005 * t
    low = lambda t: top(t) - .056 * (1 - abs(t) ** 2.4) - .0004
    at = lambda t, k, off: front(t * .070, low(t) + (top(t) - low(t)) * k, off)
    b.rings([[at(t, k, .0105) for t in ts] for k in np.linspace(0, 1, 5)], '#5A1230', 'head', closed=False, outline=0, air=.2)
    b.rings([[at(t, k, .0118) for t in ts[3:14]] for k in np.linspace(.03, .40, 4)], '#FF5E8E', 'head', closed=False, outline=0, air=.2)
    for x0, x1 in ((-.40, -.03), (.03, .40)):
        b.rings([[at(t, k, .0135) for t in np.linspace(x0, x1, 6)] for k in (.60, .66, .98)], '#FFFFFF', 'head', closed=False, outline=0, air=.2)
    lips = [at(t, 1, .011) for t in ts] + [at(t, 0, .011) for t in ts[::-1][1:]]
    b.tube(lips, [.0036] * len(lips), INKY, 'head', n=7, side=(0, 1, 0), cap=(False, False), outline=0)

    # ---- Scales, smaller toward the bottom, turned out like flames
    for row, (z, count, long, wide, lift) in enumerate(((.885, 9, .085, .034, .026), (1.075, 10, .115, .040, .034), (1.215, 10, .125, .042, .038), (1.35, 9, .130, .044, .042), (1.50, 9, .130, .042, .044), (1.65, 8, .125, .038, .046))):
        for i in range(count):
            a = (i + (row % 2) * .5) / count * TAU
            t = (a + np.pi) % TAU - np.pi
            if (z > 1.3 and abs(t) < 1.10) or (abs(z - 1.30) < .13 and abs(abs(t) - np.pi / 2) < .42) or (abs(t) > 2.6 and 1.0 < z < 1.4):
                continue                                              # room for the face, the arms and whatever is worn on the back
            scale(b, a, z + .012 * np.sin(i * 2.7), long, wide, lift, lean=.012 * np.sin(i * 1.9 + row))
    # The crown: long leaves that arch over.
    for i, (a, long, lift, droop) in enumerate(((.35, .17, .050, .5), (1.35, .20, .062, .7), (2.3, .22, .055, .5), (3.3, .19, .064, .8), (4.35, .23, .060, .6), (5.35, .18, .062, .7))):
        scale(b, a, 1.845, long, .036, lift, (LEAF, '#97D645', TIP), lean=.02 * np.sin(i * 2), weight='head', droop=droop)
    for a, long in ((.9, .21), (3.0, .24), (5.0, .22)):
        scale(b, a, 1.872, long, .026, .020, ('#5FA42E', LEAF, TIP), weight='head')

    # ---- Belt and a strap, with a seed for a buckle
    def band(z_at, width, colour, off, thick=.008, **kw):
        rows = [(-width / 2, 0), (-width / 2, thick), (width / 2, thick), (width / 2, 0)]
        b.rings([[skin(a, z_at(a) + dz, off + o) for a in np.arange(48) / 48 * TAU] for dz, o in rows], colour, weigh, cap=(False, False), **kw)
    band(lambda a: 1.030, .050, LEATHER, .006, .011)
    for dz in (-.019, .019):
        band(lambda a, dz=dz: 1.030 + dz, .0035, '#B9774B', .0165, .0016, outline=0)
    c = skin(0, 1.030, .020)
    b.ball(c, (.040, .034, .010), GOLD, weigh, n=22, rows=8, axis=(0, -1, 0), outline=.6)
    b.ball(c + v(0, -.006, 0), (.030, .025, .007), FLESH, weigh, n=20, rows=8, axis=(0, -1, 0), outline=0)
    for x, z in ((0, .012), (.013, .002), (-.012, .003), (.006, -.012), (-.007, -.011)):
        b.ball(c + v(x, -.0125, z), (.0026, .0038, .0016), SEED, weigh, n=7, rows=5, axis=(0, -1, 0), outline=0)
    for a, colour in ((.95, LEAF), (-.95, GOLD)):
        p, d = skin(a, 1.005, .034), unit(v(np.sin(a), -np.cos(a), 0)); side = v(-d[1], d[0], 0)
        def pouch(w, dep, h, dz, tone, o):
            b.rings([[p + v(0, 0, z + dz) + side * spow(np.cos(q), .5) * w / 2 * k + d * spow(np.sin(q), .5) * dep / 2 * k for q in np.arange(16) / 16 * TAU] for z, k in ((-h / 2, .84), (-h * .34, 1), (h * .3, 1), (h / 2, .88))], tone, weigh, outline=o)
        pouch(.066, .040, .074, 0, LEATHER, .7); pouch(.071, .045, .034, .024, colour, .4)
        b.ball(p + d * .025 + v(0, 0, .012), .0065, CREAM, weigh, n=10, rows=6, outline=0)

    # ---- Arms: rind sleeves, striped cuffs and big cream gloves
    arm = lambda s, d: mirror(SHOULDER + ARM * d, s)
    for s in (1, -1):
        w, n = arm_w(s), side_name(s)
        ds = np.linspace(.0, .43, 16)
        sweep(b, [arm(s, d) for d in ds], lambda i, a: float(np.interp(ds[i], [0, .06, .14, .24, .33, .43], [.050, .056, .050, .043, .042, .036])) + .0012 * np.sin(ds[i] * 95), '#F04C92', w, n=18, side=(0, 1, 0))
        for d in (.375, .400, .425):
            b.tube([arm(s, d - .011), arm(s, d + .011)], [.0455, .0455], LEAF if d != .400 else CREAM, w, n=20, side=(0, 1, 0), bevel=.2, outline=.5)
        b.tube([arm(s, d) for d in (.440, .458, .480, .505)], [.047, .044, .034, .029], CREAM, w, n=18, side=(0, 1, 0), bevel=.2)
        hand(b, s, CREAM)
        back = unit(v(.643 * s, 0, .766))
        b.ball(arm(s, .545) + back * .0175, (.022, .020, .0045), RIND, 'hand' + n, n=14, rows=6, axis=back, outline=0)
        b.ball(arm(s, .545) + back * .0205, (.015, .0135, .0040), FLESH, 'hand' + n, n=14, rows=6, axis=back, outline=0)

    # ---- Legs, striped socks and yellow boots
    x_at = lambda z: float(np.interp(z, [.1, .5, .93], [.104, .100, .088]))
    for s in (1, -1):
        w, zs = leg_w(s), np.linspace(.93, .41, 20)
        sweep(b, [v(s * x_at(z), float(np.interp(z, [.1, .3, .5, .9], [.013, .012, -.010, .008])), z) for z in zs], lambda i, a: float(np.interp(zs[i], [.40, .46, .5, .7, .93], [.050, .054, .055, .070, .082])), '#5E2A66', w, n=18)
        for k, z in enumerate((.405, .375, .345)):
            c = v(s * x_at(z), .008, z)
            b.tube([c + v(0, 0, -.0145), c + v(0, 0, .0145)], [.0625, .0625], (CREAM, RIND)[k % 2], w, n=20, side=(1, 0, 0), bevel=.15, outline=.5)
        b.ball(v(s * .1, -.058, .515), (.036, .040, .014), LEAF, w, n=16, rows=7, axis=(0, -1, 0), outline=.5)
    boots(b, '#FFC02E', sole='#5B2C3A', top=.31, trim=LEAF, r=1.02)


pip.bones = bones
FRUIT = {'pip': pip}
