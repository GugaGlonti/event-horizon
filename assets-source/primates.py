"""Original Event Horizon primate crew. MIT. Metres, facing Blender +Y.

The forearm and shin chains have separate proportions and contact solutions.
The facial volume is fused before cutting the lip seam. Hair, ears and gear
use the same local head frame as the corresponding portrait landmarks.
"""

import argparse
import json
import sys
from math import acos, atan2, cos, pi, sin
from pathlib import Path
from typing import NamedTuple

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from crew import Skin, articulate_muzzle, empty, export, preview, reset


class Cast(NamedTuple):
    size: float
    build: float
    head: float
    tail: float
    fur: str
    mantle: str
    cheek: str
    face: str
    muzzle: str
    iris: str
    uniform: str
    edge: str
    snout: float
    eyes: float
    ear: float
    slant: float


profiles = {
    #                             coat     hair     cheek     skin     chin     iris     gear     trim
    'bramble': Cast(
        1.40,
        1.24,
        1,
        0,
        '30262b',
        '49383d',
        '3b2b30',
        '94746b',
        '98786d',
        'be7234',
        'dc7227',
        'ffe2b4',
        0.249,
        0.91,
        0.062,
        7,
    ),
    'plumb': Cast(
        1.23,
        1.05,
        1.04,
        0,
        '974122',
        'c56024',
        '713b25',
        '613b2b',
        'd67835',
        'eba445',
        '242237',
        'eeb361',
        0.252,
        0.87,
        0.055,
        -19,
    ),
    'rattle': Cast(
        0.82,
        0.96,
        1,
        0.14,
        '736052',
        '94755e',
        'c5a17e',
        'ea7961',
        'da6452',
        'a95020',
        'c95526',
        'f8c573',
        0.217,
        1,
        0.068,
        1,
    ),
    'gaunt': Cast(
        1.01,
        1.08,
        0.95,
        0.15,
        '28212e',
        '403647',
        '4d4049',
        '342936',
        'eab57d',
        'e99e3d',
        '12312e',
        'dfbb94',
        0.297,
        0.83,
        0.052,
        -28,
    ),
    'thimble': Cast(
        0.46,
        0.78,
        1.10,
        0.77,
        'a03d19',
        'e77c28',
        'db601e',
        '443338',
        '443137',
        'bd6a20',
        '486684',
        'efd396',
        0.185,
        1.24,
        0.038,
        6,
    ),
    'larkspur': Cast(
        0.64,
        0.81,
        0.94,
        1.08,
        '625149',
        '6b5950',
        'fce5c5',
        'f8d8ae',
        'ffe4c2',
        'f7aa39',
        '1c6662',
        'db9561',
        0.251,
        1.16,
        0.089,
        7,
    ),
    'blende': Cast(
        0.44,
        0.91,
        1.11,
        0,
        '96523a',
        'dc8a4c',
        'd69056',
        'ffe1ae',
        'ffe4af',
        'b96b35',
        '941f2b',
        'ffc261',
        0.198,
        1.43,
        0.057,
        9,
    ),
    'sextant': Cast(
        0.89,
        0.93,
        0.97,
        0.94,
        '211d2b',
        '353041',
        'fff0d6',
        '463437',
        '68504c',
        'e79031',
        '252747',
        'f3cf86',
        0.229,
        0.86,
        0.062,
        -20,
    ),
    'chisel': Cast(
        1.04,
        1.01,
        0.98,
        0,
        '302329',
        '573930',
        '492e28',
        'bf693c',
        'df8d56',
        'a95e30',
        'b56123',
        'f7b85b',
        0.245,
        0.92,
        0.081,
        7,
    ),
    'tocsin': Cast(
        0.83,
        0.87,
        0.94,
        0,
        '201b27',
        '383242',
        '282331',
        '595166',
        '696275',
        'd29354',
        '396164',
        'f7c665',
        0.206,
        1.05,
        0.044,
        10,
    ),
    'shank': Cast(
        0.63,
        0.84,
        1,
        0.91,
        '2e1f21',
        '382932',
        'ffdaa4',
        'ed9b73',
        'e58360',
        'ad5d29',
        '543128',
        'ffcd82',
        0.210,
        0.9,
        0.063,
        -20,
    ),
    'tumble': Cast(
        0.53,
        0.78,
        1.01,
        0.94,
        'a77328',
        '5b5149',
        'e9aa2c',
        'ffebb7',
        '523736',
        '99572a',
        '314733',
        'f1ba52',
        0.205,
        1.19,
        0.056,
        -5,
    ),
    'wick': Cast(
        0.57,
        0.81,
        1.03,
        0.79,
        '40302b',
        '827261',
        'b49872',
        'ead4ab',
        'f1d8ae',
        'c0bd32',
        '486328',
        'adbb56',
        0.224,
        1.43,
        0.146,
        9,
    ),
    'prefect': Cast(
        0.92,
        0.95,
        0.98,
        0.83,
        '974028',
        'db5f30',
        'ffdc9b',
        'e1916a',
        'e8996a',
        'b36227',
        '73232a',
        'ffc255',
        0.230,
        0.83,
        0.054,
        -22,
    ),
    'auger': Cast(
        1.03,
        1.11,
        1,
        0.59,
        '705043',
        'df9e59',
        'ad8364',
        '522c2d',
        '805d52',
        'ec8331',
        '291d32',
        'a6579e',
        0.259,
        0.8,
        0.048,
        -25,
    ),
    'masque': Cast(
        0.79,
        0.93,
        0.96,
        0.70,
        '333033',
        '2b252a',
        'bca68d',
        '393034',
        'f5ddbb',
        'd88736',
        '28463b',
        'ded7bd',
        0.234,
        0.92,
        0.068,
        -14,
    ),
}
sides = [('L', -1), ('R', 1)]
ink = '20161f'
gold = 'ffc774'
tau = pi * 2


def saturate(t):
    return min(1.0, max(t, 0.0))


def smooth(t):
    t = saturate(t)
    return t * t * (3 - 2 * t)


def dye(a, b, t):
    t = saturate(t)
    return ''.join(
        f'{round(x * (1 - t) + y * t):02x}' for x, y in zip(bytes.fromhex(a), bytes.fromhex(b))
    )


def tube(body, bone, color, points, radius, sides=8, axis=(1, 0, 0)):
    body.sweep([(p, radius, radius, color, bone) for p in points], sides, axis)


def lock(body, bone, color, start, bend, end, width, thick, axis=(1, 0, 0)):
    a, b, c = map(Vector, (start, bend, end))
    path = []
    for i, size in enumerate((0.68, 1, 0.92, 0.72, 0.4, 0.037)):
        t = i / 5
        p = a.lerp(b, t).lerp(b.lerp(c, t), t)
        path.append((p, size * width, size * thick, color, bone))
    body.sweep(path, 8, axis)


class Anatomy:
    def __init__(self, name):
        self.name = name
        self.d = profiles[name]
        self.ape = name in ('bramble', 'plumb', 'chisel', 'tocsin')
        self.pelvis = Vector((0, -0.195, 0.41 if self.ape else 0.447))
        self.shoulder = Vector((0, 0.146, 0.60 if self.ape else 0.54))
        if name == 'tocsin':
            self.shoulder.z = 0.686
        if name in ('blende', 'wick', 'larkspur'):
            self.shoulder.z = 0.513
        self.spine = self.shoulder - self.pelvis
        self.up = self.spine.normalized()
        self.out = Vector((0, self.up.z, -self.up.y))
        self.skull = self.shoulder + Vector((0, 0.16, 0.163))
        self.fore = [
            self.shoulder.yz,
            Vector((0.035 if self.ape else 0.061, 0.336 if self.ape else 0.295)),
            Vector((0.244, 0.067 if self.ape else 0.046)),
        ]
        self.hind = [self.pelvis.yz, Vector((-0.059, 0.242)), Vector((-0.246, 0.045))]


def head(body, model):
    d, name, center = model.d, model.name, model.skull

    def at(x, y, z):
        return center + Vector((x, y, z)) * d.head

    def part(bone, color, point, size, angles=(0, 0, 0), shape=1, sides=14):
        body.form(bone, color, at(*point), Vector(size) * d.head, angles, shape, sides=sides)

    def tuft(color, a, b, c, w, h, axis=(1, 0, 0)):
        lock(body, 'Head', color, at(*a), at(*b), at(*c), w * d.head, h * d.head, axis)

    head = 'Head'
    nose = d.snout
    tiny = name in ('blende', 'wick', 'thimble', 'larkspur', 'tumble')
    wide = name in ('bramble', 'chisel', 'plumb')
    long = name in ('gaunt', 'larkspur')
    nose_w = 0.111 if wide else 0.077 if long or tiny else 0.089
    muzzle_z = -0.069 if long else -0.065
    body.bone(head, at(0, -0.076, -0.104), 'Chest')
    body.bone('Gaze', at(0, 0.154, 0.034), head)
    body.bone('Jaw', at(0, 0.102, -0.087), head)
    clay = Skin()

    def mass(xyz, radius, shape=1, angle=(0, 0, 0)):
        clay.form(head, d.fur, at(*xyz), Vector(radius) * d.head, angle, shape, sides=26)

    mass((0, -0.014, 0.007), (0.174, 0.169, 0.178), 0.922)
    mass((0, -0.006, -0.049), (0.172, 0.159, 0.124), 0.92)
    for _, s in sides:
        mass((s * 0.092, 0.081, -0.046), (0.080, 0.083, 0.087))
        mass((s * 0.067, 0.124, 0.072), (0.086, 0.042, 0.053), 1, (0, -s * d.slant * 0.58, 0))
    # Smooth the nasal bridge into the maxilla and cheek.
    mass((0, 0.121, -0.013), (0.058, 0.061, 0.092), 1, (22, 0, 0))
    clay.sweep(
        [
            (at(0, y, z), w * nose_w * d.head, h * d.head, d.fur, head)
            for y, z, w, h in [
                (0.048, -0.062, 1.30, 0.106),
                (0.119, -0.067, 1.25, 0.100),
                (nose - 0.036, muzzle_z, 1.10, 0.087),
                (nose - 0.010, muzzle_z, 0.91, 0.073),
                (nose + 0.006, muzzle_z, 0.63, 0.055),
                (nose + 0.011, muzzle_z, 0.21, 0.023),
            ]
        ],
        28,
    )
    mass((0, nose - 0.068, -0.112), (0.94 * nose_w, 0.067, 0.046), 0.93)
    if name == 'plumb':
        for _, s in sides:
            mass((s * 0.149, 0.073, -0.044), (0.082, 0.069, 0.118), 0.88, (0, -s * 19, 0))

    def pigment(p):
        x, y, z = (p - center) / d.head
        x = abs(x)
        tint = dye(d.fur, d.mantle, 0.31 + z * 2 + 0.092 * sin(92 * x + 43 * z))
        if name == 'plumb' and x > 0.123 and y > 0.07:
            return dye(d.face, d.cheek, 0.42)
        if name == 'tumble' and z < 0.012:
            tint = d.cheek
        if y < 0.05:
            return tint
        mark = ((x - 0.066) / 0.085) ** 2 + ((z - 0.031) / 0.098) ** 2
        if name == 'blende':
            tint = dye(tint, d.face, 1 - smooth((x - 0.023 + z * 0.105) * 140))
        mask = max(1 - smooth((mark - 0.76) * 2.1), 1 - smooth((x - 0.102 + z * 0.09) * 32))
        if z > 0.087:
            mask *= 1 - smooth((z - 0.093) * 20)
        if name == 'larkspur':
            tint = dye(tint, d.cheek, smooth((y - 0.04) * 33))
        else:
            tint = dye(tint, d.face, mask * smooth((y - 0.066) * 28))
        if name in ('larkspur', 'wick', 'blende'):
            tint = dye(
                tint, '372430' if name != 'blende' else '76352a', 1 - smooth((mark - 0.59) * 6)
            )
        if name == 'auger':
            tint = dye(tint, 'bb322e', 1 - smooth((mark - 0.34) * 6))
        if z < 0.008 and y > 0.11:
            amount = smooth((0.008 - z) * 36) * smooth((y - 0.109) * 28)
            if name == 'tumble':
                amount *= smooth((0.093 - x) * 62)
            tint = dye(tint, d.muzzle if name != 'gaunt' else 'dca076', amount)
        return tint

    start, face_start = len(body.vertices), len(body.faces)
    body.sculpt(clay, 0.0051 * d.head, 6600, pigment)
    # Flatten the orbital bed under the eye, keeping the bridge and brow ridge.
    for p in body.vertices[start:]:
        x, y, z = (p - center) / d.head
        tz = 0.051 if long else 0.037
        radius = (((abs(x) - 0.068) / 0.039) ** 2 + ((z - tz) / 0.040) ** 2) ** 0.5 / d.eyes
        blend = smooth((1.33 - radius) * 2.9) * smooth((y - 0.062) * 18)
        p.y += (0.159 - (abs(x) - 0.068) * 0.24 - y) * blend * d.head
    smile = (
        0.033 if name in ('bramble', 'thimble', 'larkspur') else -0.02 if d.slant < 0 else -0.006
    )

    def lip(x, y):
        return -0.084 + smile * min(1.0, (x / (nose_w * 1.14)) ** 2 + (nose + 0.012 - y) * 3.2)

    articulate_muzzle(body, start, face_start, center, d.head, lip, nose - 0.103, 0.066)
    bvh = BVHTree.FromPolygons(body.vertices, body.faces[face_start:])

    def skin(x, z, pad=0):
        v = bvh.ray_cast(at(x, 0.5, z), Vector((0, -1, 0)))[0]
        if v is None:
            raise ValueError(f'No face at {x},{z}')
        return v + Vector((0, pad * d.head, 0))

    for side, s in sides:
        # The eye patches follow the curvature of the sculpt. Each eye scales
        # around its own pivot for the blink, independently from the brow.
        eye = 'Eye' + side
        brow = 'Brow' + side
        x, z = 0.068 * s, 0.037 if not long else 0.051
        w, h = 0.039 * d.eyes, 0.040 * d.eyes

        def lens(dx, dz, pad, x=x, z=z, w=w, h=h, s=s):
            return at(x + w * dx, 0.166 - s * 0.24 * w * dx + pad, z + h * dz)

        body.bone(eye, lens(0, 0, 0.006), head)
        body.bone(brow, lens(0, 1, 0.004), head)
        rows = []
        # Concentric curved painted surfaces avoid detached pupils as the lids close.
        for r, pad, color in [
            (1.13, -0.018, ink),
            (1.095, 0.003, ink),
            (0.986, 0.006, ink),
            (0.95, 0.007, 'ffdf97' if tiny else 'ffe2bd'),
            (0.78, 0.013, 'ffdfa0'),
            (0.76, 0.0134, '592522'),
            (0.692, 0.015, d.iris),
            (0.49, 0.019, d.iris),
            (0.47, 0.0195, ink),
            (0.27, 0.022, ink),
            (0.01, 0.023, ink),
        ]:
            row = []
            for i in range(32):
                a = i * tau / 32
                u, v = cos(a) * r, -sin(a) * r
                if v > 0 and d.slant < 0:
                    v *= 0.59 + 0.22 * u * s
                row.append((lens(u - 0.21 * s * (1 - r), v, pad), color))
            rows.append(row)
        body.surface(eye, rows)
        for u, v, r in [(-0.30, 0.26, 0.159), (0.21, -0.32, 0.081)]:
            body.form(
                eye,
                'fffcf0',
                lens(u - 0.16 * s, v, 0.021),
                Vector((w * r, 0.0026, w * r)) * d.head,
                (0, 0, -s * 14),
                sides=10,
            )
        arch = (
            'db8c38'
            if name == 'masque'
            else 'fff0d5'
            if name == 'sextant'
            else 'e6ad73'
            if name == 'tocsin'
            else ink
        )
        points = []
        for i, k in enumerate((0.15, 0.88, 1, 0.97, 0.72, 0.32, 0.021)):
            t = i / 6
            u = s * (0.014 + 0.119 * t)
            v = z + h * 0.84 + 0.014 * sin(pi * t) - d.slant * 0.0012 * (t - 0.5)
            if name in ('blende', 'wick'):
                v += 0.008
            points.append((skin(u, v, 0.015), d.head * 0.017 * k, d.head * 0.012 * k, arch, brow))
        body.sweep(points, 10, (0, 0, 1))
        ear = 'Ear' + side
        base = at(s * 0.156, -0.003, 0.039)
        body.bone(ear, base, head)
        radius = d.ear
        pinna = base + Vector((s * radius * 0.55, 0, 0.03 if name == 'wick' else 0)) * d.head
        # Dished pinnae, with a folded rim and a recessed warm inner ear.
        rows = []
        for k, r, color in [
            (-0.45, 0.16, d.fur),
            (-0.32, 0.68, d.fur),
            (-0.05, 0.99, d.mantle),
            (0.24, 1, d.mantle),
            (0.46, 0.79, d.cheek),
            (0.36, 0.72, '4a2828'),
            (0.15, 0.58, '763e32' if name != 'wick' else '352527'),
            (0.08, 0.2, '472726'),
        ]:
            row = []
            for i in range(22):
                a = tau * i / 22
                x = r * cos(a)
                z = -r * sin(a)
                v = (
                    x + 0.24 * k * s + 0.32 * z * s if name == 'wick' else x + 0.24 * k * s,
                    k - s * 0.30 * x,
                    z * 1.083,
                )
                row.append((pinna + Vector(v) * radius * d.head, color))
            rows.append(row)
        body.surface(ear, rows)
        # Cheek ruffs are individually swept over the cheekbone into a taper.
        if name not in ('plumb', 'wick'):
            fullness = {
                'thimble': 0.096,
                'sextant': 0.082,
                'tocsin': 0.066,
                'auger': 0.108,
                'shank': 0.062,
                'prefect': 0.08,
                'larkspur': 0.04,
            }.get(name, 0.026)
            drop = 0.14 if name in ('auger', 'sextant', 'thimble', 'prefect') else 0.051
            for i in range(6):
                t = i / 5
                q = 0.042 - 0.113 * t
                x = 0.131 - 0.046 * t * t
                shade = dye(d.cheek, d.mantle, 0.08 + 0.26 * (i % 2))
                tuft(
                    shade,
                    (s * x, 0.073, q),
                    (s * (x + 0.058 + fullness * 0.59), 0.111 - 0.031 * t, q - 0.019),
                    (
                        s * (x + 0.058 + fullness * (1 - 0.65 * t)),
                        0.045 - 0.054 * t,
                        q - drop * (1.15 + 0.56 * t),
                    ),
                    0.045 - 0.009 * t,
                    0.035,
                    (0, 1, 0),
                )
        else:
            for j in range(5):
                x = 0.138 - 0.009 * j
                tuft(
                    d.mantle,
                    (s * x, 0.025, -0.054 - j * 0.017),
                    (s * 0.232, -0.018, -0.054 - j * 0.021),
                    (s * (0.25 - 0.011 * j), -0.11, -0.06 - 0.039 * j),
                    0.032,
                    0.024,
                    (0, 0, 1),
                )
    # Directional crest, swept away from the face. Longer locks reach the
    # shoulder mantle on the tamarin, gelada and orangutan.
    long_hair = name in ('plumb', 'auger', 'thimble', 'tocsin', 'sextant')
    for i in range(-4, 5):
        t = i / 4
        x = t * 0.134
        z = 0.152 - 0.063 * t * t
        tip = 0.218 - 0.067 * t * t
        shade = dye(d.mantle, d.fur, (i % 3) * 0.125)
        if name == 'wick':
            tip += 0.048
        if name in ('larkspur', 'tumble', 'rattle', 'shank'):
            tip -= 0.049
        tuft(
            shade,
            (x, 0.051, z - 0.033),
            (x - 0.027, 0.039, z + 0.054),
            (x - 0.043, -0.114 + (i % 3) * 0.026, tip - 0.008 * (i % 3)),
            0.038,
            0.036,
        )
        if long_hair:
            tuft(
                shade,
                (x, 0.003, z - 0.044),
                (1.6 * x, -0.228, z + 0.034),
                (x * 1.80, -0.224, -0.15 - (i % 3) * 0.036),
                0.052,
                0.049,
            )

    if name in ('plumb', 'masque', 'gaunt', 'thimble'):
        for i in range(-3, 4):
            t = i / 3
            length = 0.144 if name == 'masque' else 0.129
            lock(
                body,
                'Jaw',
                d.cheek if name == 'thimble' else d.muzzle,
                at(t * 0.067, nose - 0.070, -0.105),
                at(t * 0.095, nose - 0.010, -0.157),
                at(t * 0.067, nose - 0.057, -0.138 - length * (1 - 0.73 * t * t)),
                0.034 * d.head,
                0.038 * d.head,
            )
    if name == 'prefect':
        body.sweep(
            [
                (at(0, y, z), w * d.head, h * d.head, d.face, head)
                for y, z, w, h in [
                    (0.132, 0.041, 0.023, 0.025),
                    (0.203, 0.018, 0.031, 0.039),
                    (0.254, -0.021, 0.049, 0.043),
                    (0.295, -0.086, 0.053, 0.049),
                    (0.302, -0.115, 0.046, 0.039),
                    (0.298, -0.143, 0.031, 0.023),
                    (0.291, -0.155, 0.009, 0.007),
                ]
            ],
            20,
        )
    elif name == 'gaunt':
        body.sweep(
            [
                (at(0, y, z), w * d.head, h * d.head, 'ce3433', head)
                for y, z, w, h in [
                    (0.146, 0.083, 0.023, 0.026),
                    (0.212, 0.04, 0.019, 0.027),
                    (0.273, -0.004, 0.024, 0.021),
                    (0.303, -0.029, 0.041, 0.027),
                    (0.313, -0.05, 0.015, 0.013),
                ]
            ],
            16,
        )
        for _, s in sides:
            for i in range(4):
                a = 0.017 - 0.019 * i
                lock(
                    body,
                    head,
                    dye('688198', 'a6bcc8', 0.22 * i),
                    at(s * 0.123, 0.124, a - 0.014),
                    at(s * 0.099, 0.205, a + 0.014),
                    at(s * 0.045, 0.292, a - 0.060),
                    0.045 * d.head,
                    0.016 * d.head,
                )
    elif name in ('larkspur', 'blende', 'wick'):
        part(head, '502729', (0, nose + 0.008, -0.022), (0.031, 0.018, 0.019), shape=0.72)
    else:
        part(head, d.face, (0, nose - 0.014, -0.009), (0.049, 0.031, 0.023))
    for _, s in sides:
        z = -0.128 if name == 'prefect' else -0.034 if name == 'gaunt' else -0.015
        y = 0.324 if name == 'prefect' else nose + 0.007 if name == 'gaunt' else nose + 0.014
        if name in ('larkspur', 'blende', 'wick'):
            y = nose + 0.024
            z = -0.023
        part(
            head,
            ink,
            (s * 0.016, y, z),
            (0.014 if wide else 0.01, 0.005, 0.007),
            (0, -s * 21, 0),
            sides=10,
        )
    headgear(body, model, at, part)


def headgear(body, model, at, part):
    d, name = model.d, model.name

    def tube_on_head(path, r, color, axis=(0, 0, 1)):
        tube(body, 'Head', color, [at(*p) for p in path], d.head * r, 8, axis)

    if name in ('plumb', 'chisel'):
        for _, s in sides:
            tube_on_head(
                [
                    (
                        s * (0.071 + 0.05 * cos(i * pi / 12)),
                        0.199 - 0.004 * cos(i * pi / 12),
                        0.021 + 0.038 * sin(i * pi / 12),
                    )
                    for i in range(25)
                ],
                0.004 if name == 'chisel' else 0.006,
                'd7a665' if name == 'chisel' else '643a28',
                (0, 1, 0),
            )
            tube_on_head(
                [(s * 0.12, 0.196, 0.025), (s * 0.157, 0.144, 0.048), (s * 0.182, 0.016, 0.046)],
                0.004,
                gold,
            )
            part('Head', gold, (s * 0.123, 0.196, 0.025), (0.009, 0.007, 0.008), sides=10)
        tube_on_head(
            [(-0.021, 0.199, 0.025), (0, 0.207, 0.034), (0.021, 0.199, 0.025)], 0.005, gold
        )
    if name in ('rattle', 'shank', 'tumble'):
        for _, s in sides:
            tube_on_head(
                [
                    (s * 0.174, 0.014, 0.032),
                    (s * 0.161, 0.036, 0.122),
                    (s * 0.112, 0.063, 0.17),
                    (0, 0.056, 0.205),
                ],
                0.021,
                '342321',
            )
            part(
                'Head',
                gold,
                (s * 0.154, 0.071, 0.112),
                (0.026, 0.015, 0.029),
                (0, s * 34, -s * 36),
                0.38,
            )
            part(
                'Head',
                ink,
                (s * 0.159, 0.082, 0.112),
                (0.019, 0.011, 0.021),
                (0, s * 34, -s * 36),
                0.38,
            )
            for y, scale, c in [
                (0.104, 1, ink),
                (0.117, 0.86, 'f4c27b'),
                (0.127, 0.72, '822037' if name == 'shank' else '445e64'),
            ]:
                part(
                    'Head',
                    c,
                    (s * 0.077, y, 0.16),
                    (0.079 * scale, 0.038 * scale, 0.052 * scale),
                    (28, s * 13, -s * 24),
                    0.64,
                    sides=16,
                )
            part(
                'Head',
                'ffe8bf',
                (s * 0.065, 0.151, 0.184),
                (0.007, 0.005, 0.021),
                (30, s * 14, -s * 24),
                0.57,
                sides=8,
            )
            if name == 'tumble':
                for x, r, c in [
                    (0.175, 0.09, ink),
                    (0.19, 0.084, 'b67835'),
                    (0.215, 0.062, '965427'),
                    (0.23, 0.026, gold),
                ]:
                    part('Head', c, (s * x, 0, 0.026), (0.029, r, r), shape=0.72)
    if name == 'larkspur':
        for height, r, width, color in [
            (0.128, 0.152, 0.014, '603c2b'),
            (0.141, 0.149, 0.019, 'c59d74'),
            (0.157, 0.145, 0.007, 'ffdfaf'),
        ]:
            tube_on_head(
                [(r * cos(i * pi / 16), r * sin(i * pi / 16) - 0.01, height) for i in range(33)],
                width,
                color,
            )
        for i in range(7):
            a = i * tau / 7
            x, y = sin(a) * 0.147, cos(a) * 0.147
            lock(
                body,
                'Head',
                'ebc697',
                at(x, y - 0.01, 0.134),
                at(1.05 * x, y * 1.05 - 0.01, 0.173),
                at(1.15 * x, y * 1.15 - 0.01, 0.217),
                0.031 * d.head,
                0.009 * d.head,
                (cos(a), -sin(a), 0),
            )
            part(
                'Head',
                '90472a',
                (x * 1.099, y * 1.099 - 0.01, 0.143),
                (0.012, 0.012, 0.014),
                sides=10,
            )
        part('Head', gold, (0, 0.148, 0.166), (0.028, 0.021, 0.036))
        part('Head', 'b73d24', (0, 0.158, 0.166), (0.019, 0.021, 0.026))


def jacket(body, model):
    d, name = model.d, model.name
    hip, spine = model.pelvis, model.spine
    body.bone('Seat', hip)
    body.bone('Chest', hip, 'Seat')

    # Elliptical sections along the spine. The dorsal and ventral sections
    # follow the same perimeter so the trim stays flush with the jacket.
    def at(x, t, r=0):
        return hip + spine * t + Vector((x * d.build, 0, 0)) + model.out * r * d.build

    rows = [
        (-0.32, 0.031, 0.042, d.fur),
        (-0.28, 0.081, 0.09, d.fur),
        (-0.12, 0.126, 0.134, d.fur),
        (0.065, 0.13, 0.155, d.fur),
        (0.09, 0.138, 0.158, '392332'),
        (0.101, 0.139, 0.161, d.edge),
        (0.12, 0.139, 0.161, d.edge),
        (0.137, 0.133, 0.16, d.uniform),
        (0.32, 0.122, 0.151, d.uniform),
        (0.55, 0.128, 0.156, d.uniform),
        (0.83, 0.156, 0.168, d.uniform),
        (0.93, 0.159, 0.165, d.uniform),
        (1.018, 0.155, 0.152, d.uniform),
        (1.05, 0.14, 0.132, d.uniform),
        (1.068, 0.14, 0.135, d.edge),
        (1.089, 0.144, 0.134, d.edge),
        (1.10, 0.144, 0.134, d.uniform),
        (1.198, 0.154, 0.137, d.uniform),
        (1.208, 0.156, 0.139, d.edge),
        (1.226, 0.157, 0.139, d.edge),
        (1.229, 0.136, 0.12, '432935'),
    ]
    body.sweep([(at(0, t), w * d.build, h * d.build, c, 'Chest') for t, w, h, c in rows], 32)
    body.sweep(
        [
            (at(0, 1.01), 0.122, 0.121, d.fur, 'Chest'),
            (at(0, 1.23), 0.128, 0.134, d.cheek, 'Chest'),
            (model.skull, 0.096, 0.105, d.fur, 'Head'),
        ],
        20,
    )
    # Raised standing collar, inset lining and contrast binding.
    base = model.shoulder
    neck_w = 0.159 * d.build**0.36
    neck_r = 0.153 * d.build**0.36
    body.sweep(
        [
            (base + Vector((0, t, z)), neck_w * f, neck_r * f, c, 'Chest')
            for t, z, f, c in [
                (0.039, -0.055, 0.94, d.uniform),
                (0.09, -0.002, 1, d.uniform),
                (0.102, 0.02, 1.05, d.edge),
                (0.111, 0.032, 1.08, d.edge),
                (0.12, 0.037, 1.01, ink),
            ]
        ],
        28,
    )
    # Front buckle on the upper collar and paired shoulder lanyards.
    if name not in ('shank', 'bramble'):
        for c, x, y, z in [
            ('482f24', 0.044, 0.013, 0.028),
            (d.edge, 0.04, 0.019, 0.025),
            (d.uniform, 0.026, 0.021, 0.013),
        ]:
            body.form(
                'Chest',
                c,
                base + Vector((0, 0.097 + neck_r * 0.92, -0.047)),
                (x, y, z),
                (21, 0, 0),
                shape=0.34,
                sides=12,
            )
    for _, s in sides:
        r = 0.154 * d.build
        path = [
            base + Vector((s * r * x, y, z))
            for x, y, z in [
                (0.53, -0.154, 0.093),
                (0.82, -0.095, 0.103),
                (0.99, -0.036, 0.092),
                (1.05, 0.031, 0.067),
                (1.09, 0.071, 0.016),
                (0.98, 0.089, -0.026),
            ]
        ]
        for offset, tint, radius in [(0, '4b302f', 0.024), (0.011, d.edge, 0.016)]:
            tube(body, 'Chest', tint, [p + Vector((s * offset, 0, offset)) for p in path], radius)
    if name == 'tocsin':
        body.form('Chest', '302831', at(0, 1.26, 0.105), (0.109, 0.094, 0.097))
    if name in ('shank', 'bramble'):
        for i in range(22):
            a = tau * i / 22
            body.form(
                'Chest',
                d.cheek if name == 'shank' else d.uniform,
                at(0.148 * cos(a), 1.122, 0.134 * sin(a)),
                (0.036, 0.044, 0.036),
                sides=10,
            )
    for _, s in sides:
        for fraction, radius, tint in [(0.43, 0.016, '482c2a'), (0.43, 0.01, d.edge)]:
            points = []
            for t, w, h, _ in rows[7:14]:
                points.append(at(s * fraction * w, t, (h + (radius < 0.015) * 0.01) * 0.917))
            tube(body, 'Chest', tint, points, radius)
        if name in ('sextant', 'prefect', 'plumb', 'masque', 'tumble'):
            pos = at(0.138 * s, 0.847, -0.10)
            body.form('Chest', d.edge, pos, (0.079, 0.063, 0.032), shape=0.50)
            for j in range(3):
                body.form(
                    'Chest',
                    '925224',
                    pos + Vector((s * (j - 1) * 0.025, 0, 0.03)),
                    (0.004, 0.045, 0.005),
                    shape=0.59,
                    sides=8,
                )
    # Closures and rank markings sit on the brisket, visible in the portrait view.
    pitch = -atan2(model.up.y, model.up.z) * 180 / pi

    def plaque(color, x, t, r, w, depth, h, bias=0):
        body.form(
            'Chest',
            color,
            at(x, t, r),
            (w * d.build, depth, h),
            (pitch, bias, 0),
            shape=0.34,
            sides=10,
        )

    plaque('402433', 0, 1.118, 0.142, 0.06, 0.02, 0.039)
    plaque(d.edge, 0, 1.118, 0.155, 0.052, 0.016, 0.032)
    plaque(d.uniform, 0, 1.118, 0.167, 0.037, 0.012, 0.019)
    if name == 'thimble':
        plaque('342334', 0.065, 0.81, 0.157, 0.056, 0.023, 0.058)
        for i in range(4):
            plaque('ccaa84', 0.065, 0.735 + i * 0.048, 0.181, 0.036, 0.004, 0.004)
        tube(body, 'Chest', '231b21', [at(0.10, 0.9, 0.16), at(0.133, 1.24, 0.15)], 0.005)
    if name in ('auger', 'masque'):
        # Embroidered sprigs at the collar's side catch the profile light.
        for _, s in sides:
            for i in range(3):
                pos = base + Vector((s * (neck_w + 0.004 - 0.004 * i), 0.08 + 0.025 * i, 0.003))
                body.form('Chest', d.edge, pos, (0.008, 0.01, 0.021), (34 - 20 * i, 0, 0), sides=10)

        for _, s in sides:
            for i in range(3):
                plaque(
                    d.edge,
                    s * (0.064 + 0.025 * i),
                    1.13,
                    0.124 - 0.016 * i,
                    0.007,
                    0.009,
                    0.025,
                    s * (36 - i * 11),
                )


fingers = ('Index', 'Middle', 'Ring', 'Little')


def palm(clay, model, wrist, side, sign, width):
    """Sculpt the palm into the forearm, including the muscular thumb saddle."""
    hand = 'Hand' + side
    skin = model.d.face
    knuckle = 0.04185 if model.ape else 0.021
    path = []
    for y, h, w, depth in [
        (-25, wrist.z * 1000 + 10, 28, 27), (0, wrist.z * 1000 - 4, 33, 25),
        (18, 1000 * knuckle + 6, 40, 23), (38, 1000 * knuckle + 2, 45, 20),
        (54, 1000 * knuckle, 46, 17), (67, 1000 * knuckle, 42, 13),
        (73, 1000 * knuckle, 32, 7),
    ]:
        center = Vector((wrist.x, wrist.y + y * 0.001, h * 0.001))
        path.append((center, w * width * 0.001, depth * 0.001, skin, hand))
    clay.sweep(path, 20)
    clay.form(
        hand, skin, Vector((wrist.x - sign * width * 0.031, wrist.y + 0.028, knuckle + 0.002)),
        (0.023 * width, 0.032, 0.021), (0, 0, sign * 36), sides=16,
    )
    return knuckle


def hand_digits(body, clay, model, wrist, side, sign, width, knuckle):
    """Four articulated rays, and a thumb with its own opposition and flexion."""
    hand = 'Hand' + side
    skin = dye(model.d.face, model.d.fur, 0.23)
    nail = dye(skin, 'ffe1c1', 0.32)

    def at(x, y, z):
        return Vector((wrist.x + sign * x * width * 0.001, wrist.y + y * 0.001, z * 0.001))

    def digit(label, root, joint, last, tip, breadth, parent):
        base, middle, end = [label + part + side for part in ('', 'Bend', 'Tip')]
        body.bone(base, root, parent)
        body.bone(middle, joint, base)
        body.bone(end, last, middle)
        path = []
        # Broad volar pads, slightly raised knuckles and short rounded nails.
        for start, finish, bone, previous, profile in [
            (root, joint, base, parent, [(-0.31, 0.90), (0, 1.08), (0.3, 1), (0.76, 0.91)]),
            (joint, last, middle, base, [(0, 0.97), (0.15, 0.95), (0.45, 0.87), (0.78, 0.82)]),
            (last, tip, end, middle, [(0, 0.85), (0.23, 0.85), (0.55, 0.82),
                                      (0.79, 0.72), (0.95, 0.48), (1, 0.18)]),
        ]:
            for t, radius in profile:
                weight = smooth((t + 0.24) / 0.5)
                bind = [(previous, 1 - weight), (bone, weight)]
                path.append((start.lerp(finish, t), width * breadth * radius,
                             0.0114 * radius, skin, bind))
        clay.sweep(path, 12)
        center = last.lerp(tip, 0.52)
        center.z += 0.0055
        direction = tip - last
        body.form(end, nail, center, (breadth * width * 0.60, direction.length * 0.325, 0.0027),
                  (0, 0, -atan2(direction.x, direction.y) * 180 / pi), shape=0.82, sides=12)

    body.bone('Fingers' + side, at(0, 58, knuckle * 1000), hand)
    for i, label in enumerate(fingers):
        x = (i - 1.5) * 22
        y = (61, 65, 63, 56)[i]
        length = (72, 81, 76, 61)[i]
        if model.name == 'wick' and i == 1:
            length *= 1.55
        proximal = 34 if model.ape else length * 0.44
        z = knuckle * 1000
        high = z if model.ape else 12
        digit(
            label, at(x, y, z), at(x * 1.2, y + proximal, high),
            at(x * 1.29, y + length * 0.75, z if model.ape else 9.5),
            at(x * 1.35, y + length, z if model.ape else 8.9),
            (0.0107, 0.011, 0.0105, 0.0093)[i], 'Fingers' + side,
        )

    z = knuckle * 1000
    digit('Thumb', at(-31, 22, z + 4), at(-55, 38, z - 1),
          at(-69, 60, z - 6), at(-70, 83, z - 9), 0.014, hand)


def fit_fingers(body, start, wrist, side, sign, width, ape):
    # The voxel pass softens the webbing. Restore the hinges along each
    # finger so a bent knuckle cannot pull its nail up through the skin.
    overrides = {}
    for i in range(start, len(body.vertices)):
        v = body.vertices[i]
        offset = (v.x - wrist.x) * sign / width
        y = v.y - wrist.y
        if y < 0.058 or offset < -0.053:
            continue
        label = fingers[max(0, min(3, int(offset / (0.021 + y * 0.055) + 2)))]
        names = [label + part + side for part in ('', 'Bend', 'Tip')]
        root, bend, tip = [body.joints[key][0].y for key in names]
        if v.y < root + (0.008 if ape else 0.012):
            continue
        # Blend across a wider span at the larger proximal joint.
        if v.y < (bend + tip) / 2:
            a, b = names[:2]
            t = smooth((v.y - bend + 0.009) / 0.018)
        else:
            a, b = names[1:]
            t = smooth((v.y - tip + 0.006) / 0.012)
        overrides[i] = (a, b, t)
        if not ape:
            v.z = max(0, v.z - 0.0007)
        if v.z < body.joints[a][0].z and min(abs(v.y - bend), abs(v.y - tip)) < 0.0014:
            red, green, blue, alpha = body.colors[i]
            body.colors[i] = (red * 0.82, green * 0.82, blue * 0.82, alpha)
    for indices in body.groups.values():
        if indices and indices[-1] >= start:
            indices[:] = [i for i in indices if i not in overrides]
    for i, (a, b, t) in overrides.items():
        body.groups.setdefault((a, 1 - t), []).append(i)
        body.groups.setdefault((b, t), []).append(i)


def hand_pose(pose, model, side, sign, curl, release):
    # The Fingers parent is also used by the live climb and grasp layers.
    pose['Fingers' + side] = (0, 0, 0)
    plant = 1 - release if model.ape else 0
    for i, digit in enumerate(fingers):
        bend = curl * (0.92 + 0.05 * i)
        pose[digit + side] = (-1.43 * plant - bend * 0.66, 0, sign * (i - 1.5) * 0.049 * bend)
        pose[digit + 'Bend' + side] = (-1.78 * plant - bend * 0.87, 0, 0)
        pose[digit + 'Tip' + side] = (-0.62 * plant - bend * 0.44, 0, 0)
    pose['Thumb' + side] = (-0.25 * curl - 0.17 * plant,
                            -sign * (0.63 * curl + 0.25 * plant),
                            -sign * (0.44 * curl + 0.17 * plant))
    pose['ThumbBend' + side] = (-0.36 * curl, 0, -sign * (0.32 * curl + 0.09 * plant))
    pose['ThumbTip' + side] = (-0.31 * curl, 0, -sign * 0.18 * curl)


def limbs(body, model):
    d, name = model.d, model.name
    for side, s in sides:
        for fore in (True, False):
            labels = ('Shoulder', 'Elbow', 'Hand') if fore else ('Hip', 'Knee', 'Foot')
            upper, lower, end = [n + side for n in labels]
            span = (0.162 if fore else 0.103) * d.build
            shoulder, elbow, wrist = [
                Vector((s * span, q.x, q.y)) for q in (model.fore if fore else model.hind)
            ]
            body.bone(upper, shoulder, 'Chest' if fore else 'Seat')
            body.bone(lower, elbow, upper)
            body.bone(end, wrist, lower)
            width = d.build**0.82
            clay = Skin()
            for a, b, j, rows in [
                (
                    shoulder,
                    elbow,
                    upper,
                    [
                        (-0.25, 0.017),
                        (-0.15, 0.064),
                        (0.025, 0.083),
                        (0.26, 0.08),
                        (0.59, 0.069),
                        (0.83, 0.06),
                        (1.02, 0.051),
                        (1.11, 0.023),
                    ],
                ),
                (
                    elbow,
                    wrist,
                    lower,
                    [
                        (-0.13, 0.018),
                        (-0.07, 0.049),
                        (0.067, 0.058),
                        (0.28, 0.067),
                        (0.46, 0.061),
                        (0.8, 0.041),
                        (0.96, 0.034),
                        (1.04, 0.027),
                    ],
                ),
            ]:
                path = []
                for t, r in rows:
                    if not fore and j == upper:
                        r *= 1.24
                    if fore and model.ape and j == lower:
                        r *= 1.16
                    p = a.lerp(b, t)
                    p.x += s * 0.014 * sin(pi * t)
                    path.append((p, width * r, width * r * 1.11, d.fur, j))
                clay.sweep(path, 16)
            if name in ('plumb', 'tocsin', 'auger', 'thimble', 'sextant'):
                for j in range(4):
                    p = shoulder.lerp(elbow, 0.15 + j * 0.15)
                    lock(
                        clay,
                        upper,
                        d.fur,
                        p,
                        p + Vector((s * 0.083, -0.058, -0.05)),
                        p + Vector((s * 0.10, -0.087, -0.137)),
                        0.056,
                        0.038,
                    )

            if fore:
                knuckle = palm(clay, model, wrist, side, s, width)

            def pigment(v, fore=fore, wrist=wrist, elbow=elbow, shoulder=shoulder):
                t = (v.z - elbow.z) / (shoulder.z - elbow.z)
                coat = dye(d.fur, d.mantle, 0.38 + 0.22 * sin(59 * v.z + v.y * 51))
                if fore and t > 0.70:
                    return d.uniform
                if fore:
                    fade = smooth((wrist.y - v.y + 0.006) / 0.064)
                    return dye(dye(d.face, d.fur, 0.23), coat, fade)
                if (v - wrist).length < 0.078:
                    return dye(d.face, coat, 0.3)
                return coat

            if fore:
                hand_digits(body, clay, model, wrist, side, s, width, knuckle)
                start = len(body.vertices)
                body.sculpt(clay, 0.0022, 6200, pigment)
                fit_fingers(body, start, wrist, side, s, width, model.ape)
            else:
                body.sculpt(clay, 0.007, 1550, pigment)
            if fore:
                band = shoulder.lerp(elbow, 0.34) + Vector((s * 0.013, 0, 0))
                body.sweep(
                    [
                        (band + (elbow - shoulder) * t, r * width, r * width * 1.1, tint, upper)
                        for t, r, tint in [
                            (-0.19, 0.084, d.uniform),
                            (-0.025, 0.087, d.uniform),
                            (0.014, 0.089, d.edge),
                            (0.066, 0.088, d.edge),
                            (0.078, 0.07, d.uniform),
                        ]
                    ],
                    20,
                )
            if fore and name == 'thimble':
                p = shoulder.lerp(elbow, 0.207) + Vector((s * 0.085, 0, 0.008))
                body.form(upper, 'f9d6a8', p, (0.013, 0.036, 0.035), sides=12)
                for w, h in [(0.028, 0.007), (0.007, 0.028)]:
                    body.form(
                        upper,
                        'a83327',
                        p + Vector((s * 0.012, 0, 0)),
                        (0.008, w, h),
                        shape=0.33,
                        sides=8,
                    )
            if fore:
                continue
            # Grasping hind foot and hallux.
            tint = dye(d.face, d.fur, 0.31)
            hand_width = 0.040 * width
            palm_center = wrist + Vector((0, 0.026, -0.013))
            body.form(end, tint, palm_center, (hand_width, 0.059, 0.030),
                      (-6, 0, 0), shape=0.74, sides=14)
            finger, thumb = 'Toes' + side, 'Hallux' + side
            body.bone(finger, wrist + Vector((0, 0.05, -0.018)), end)
            body.bone(thumb, wrist + Vector((-s * hand_width * 0.6, 0.019, -0.009)), end)
            for i in range(4):
                x = (i - 1.5) * hand_width * 0.47 * s
                length = 0.044 + 0.011 * sin(i * pi / 3)
                y = 0.054
                path = []
                for n, (f, h, r) in enumerate(
                    [
                        (0, 0.027, 0.011),
                        (0.48, 0.017, 0.012),
                        (0.85, 0.012, 0.010),
                        (1, 0.013, 0.004),
                    ]
                ):
                    v = Vector((wrist.x + x * (1 + 0.18 * f), wrist.y + y + length * f, h))
                    path.append((v, r * width, r, tint, end if n == 0 else finger))
                body.sweep(path, 8)
            tube(
                body,
                thumb,
                tint,
                [
                    wrist + Vector((-s * hand_width * t, y, z))
                    for t, y, z in [
                        (0.4, 0.014, -0.006),
                        (1.04, 0.032, -0.014),
                        (1.38, 0.068, -0.024),
                        (1.29, 0.081, -0.026),
                    ]
                ],
                0.012 * width,
            )
    if d.tail:
        points = []
        parent = 'Seat'
        chain = []
        for i in range(7):
            t = i / 6
            p = model.pelvis + Vector(
                (0, -0.071 - d.tail * (t - 0.35 * t * t), 0.036 + d.tail * (t * t - 0.55 * t))
            )
            chain.append(p)
            if i < 6:
                bone = 'Tail' + str(i)
                body.bone(bone, p, parent)
                parent = bone
        for i in range(25):
            k = min(5, i // 4)
            t = i / 24
            p = chain[k].lerp(chain[k + 1], i / 4 - k)
            w = 0.037 * (1 - 0.63 * t)
            if name in ('larkspur', 'wick', 'sextant'):
                w *= 1.28 + 1.93 * t
            tint = 'ffecd3' if name == 'larkspur' and (i // 2) % 2 == 1 else d.fur
            if name == 'sextant' and i > 13:
                tint = 'fff2d6'
            if name == 'tumble' and i > 18:
                tint = ink
            if i == 24:
                w *= 0.2
            blend = smooth((i / 4 - k - 0.63) * 2.7)
            points.append(
                (
                    p,
                    w,
                    w,
                    tint,
                    [('Tail' + str(k), 1 - blend), ('Tail' + str(min(k + 1, 5)), blend)]
                    if k < 5
                    else 'Tail5',
                )
            )
        body.sweep(points, 12)


def build(args):
    reset()
    model = Anatomy(args.id.removeprefix('crew-'))
    body = Skin()
    jacket(body, model)
    head(body, model)
    limbs(body, model)
    scale = model.d.size
    body.vertices = [v * scale for v in body.vertices]
    body.joints = {k: (p * scale, parent) for k, (p, parent) in body.joints.items()}
    rig = body.bind(empty('LOD0', parent=empty(args.id)))
    animate(rig, model)
    axes = list(zip(*body.vertices))
    center = [(min(a) + max(a)) / 2 for a in axes]
    half = [(max(a) - min(a)) / 2 for a in axes]
    bpy.data.texts.new('event-horizon.collision.json').write(
        json.dumps([{'shape': 'box', 'center': center, 'halfExtents': half}])
    )
    export(args.output)
    if args.source_copy:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.output / f'{args.id}.blend'), compress=True)
    if args.preview:
        preview(args.output / 'preview.png')


def rotate(v, angle):
    return Vector((cos(angle) * v.x - sin(angle) * v.y, sin(angle) * v.x + cos(angle) * v.y))


def solve(pose, model, fore, side, root, pitch, target, contact):
    """Match palm and sole stations over the stride, folding elbows back and knees forward."""
    a, b, c = model.fore if fore else model.hind
    u, v = (b - a).length, (c - b).length
    origin = root + rotate(a - model.pelvis.yz, pitch)
    delta = Vector(target) - origin
    angle = lambda p: atan2(p.x, -p.y)
    bend = acos(max(-1, min(1, (delta.length_squared - u * u - v * v) / (2 * u * v)))) * (
        1 if fore else -1
    )
    first = angle(delta) - atan2(v * sin(bend), u + v * cos(bend))
    upper = first - angle(b - a)
    lower = first + bend - angle(c - b)
    names = ('Shoulder', 'Elbow', 'Hand') if fore else ('Hip', 'Knee', 'Foot')
    for key, q in zip(names, (upper - pitch, lower - upper, contact - lower)):
        pose[key + side] = (q, 0, 0)


def pose_at(model, clip, t):
    pose = {}
    name = model.name
    f = t * tau
    phase = list(profiles).index(name) * 0.47
    breath = sin(f + phase)
    emphasis = sin(pi * t) ** 2
    run, walk = clip == 'Run', clip == 'Walk'
    climb, grasp = clip == 'Climb', clip == 'Grasp'
    turn, jump = clip == 'Turn', clip == 'Jump'
    sit = smooth(t) if clip == 'Sit' else smooth(1 - t) if clip == 'Stand' else 0
    strength = {
        'Talk': 0.77,
        'Laugh': 1,
        'Happy': 0.82,
        'Serious': 0.43,
        'Angry': 0.94,
        'Stressed': 0.84,
    }.get(clip, 0)
    mood = clip in ('Happy', 'Laugh')
    speaking = sin((4 if clip == 'Laugh' else 5) * f + 0.48 * sin(f * 2)) ** 2
    syllable = strength * speaking * (0.73 - 0.27 * cos(f))
    lift = 0.003 * breath
    shift = 0
    tilt = 0.009 * breath
    neck = 0.018 * breath
    glance = 0.037 * cos(f)
    lean = 0.028 * sin(f)
    jaw = 0.04 + 0.013 * breath
    brow = 0
    ears = 0.06 * sin(f)
    air = 0
    crouch = 0
    grip = 0
    root_turn = 0
    if walk or run:
        lift = (-0.032 if run else -0.019) + (0.020 if run else 0.011) * sin(2 * f)
        tilt = (0.038 if run else 0.017) * sin(2 * f + 0.6)
        lean = 0.063 * sin(f)
        neck = -0.046 + 0.041 * cos(2 * f)
    elif jump:
        crouch = (
            sin(pi * saturate(t / 0.33)) ** 2 + 0.73 * sin(pi * saturate((t - 0.72) / 0.28)) ** 2
        )
        a = saturate((t - 0.3) / 0.45)
        air = 4 * a * (1 - a)
        lift = 0.27 * air - 0.109 * crouch
        tilt = 0.18 * sin(tau * a) - 0.106 * crouch
        neck = 0.122 * air
        ears = -0.3 * air
    elif turn:
        root_turn = 1.37 * emphasis
        glance = 0.45 * sin(f)
        neck = 0.036 * sin(2 * f)
        lift = -0.018 * emphasis
    elif clip in ('Sit', 'Stand'):
        tilt += 0.48 * sit
        lift -= (model.pelvis.z - 0.151) * sit
        shift = -0.018 * sit
        neck += 0.093 * sit
    elif clip == 'Listen':
        glance = 0.66 * sin(f) * emphasis**0.33
        lean = 0.20 * sin(f + 0.6) * emphasis
        ears = 0.40 * sin(2 * f) * emphasis
        neck = 0.12 * emphasis
        brow = 0.21 * emphasis
    elif climb:
        # Shift the upper chest back as the hands reach above the muzzle.
        # This leaves room for the long snouts and the wide tamarin ruff.
        tilt = 1.09 + 0.021 * sin(2 * f)
        lift = 0.041 * cos(2 * f)
        neck = 0.30
    elif grasp:
        shift = -0.043 * emphasis
        lift = -0.032 * emphasis
        tilt = 0.086 * emphasis
        glance = -0.31 * emphasis
        neck = -0.1 * emphasis
        grip = smooth((t - 0.3) * 7) - smooth((t - 0.67) * 8)
    elif strength:
        brow = {
            'Angry': -0.33,
            'Stressed': 0.27,
            'Talk': 0.09,
            'Serious': -0.21,
            'Happy': 0.19,
            'Laugh': 0.23,
        }[clip]
        brow *= emphasis
        tilt += 0.024 * syllable
        jaw += 0.47 * syllable + (0.05 * emphasis if mood else 0)
        neck += 0.078 * syllable + (0.158 if mood else -0.097) * emphasis
        glance += 0.15 * sin(f) * emphasis
        lean += 0.08 * cos(2 * f) * emphasis
        ears += 0.17 * syllable
    elif clip == 'Idle':
        glance += 0.092 * cos(f + phase)
        ears += 0.16 * sin(f * 3) * emphasis
        if name == 'bramble':
            jaw += 0.28
    eye = (
        1 - 0.96 * sin(pi * saturate((t - 0.64) / 0.095)) ** 2 if not (run or walk or climb) else 1
    )
    if clip == 'Laugh' or (clip == 'Idle' and name == 'bramble'):
        eye *= 1 - (0.88 * emphasis if clip == 'Laugh' else 0.78)
    pose['root'] = (0, shift, lift)
    pose['Seat'] = (0, 0, root_turn)
    pose['Chest'] = (tilt, 0, 0)
    pose['Head'] = (neck - tilt, lean, glance)
    pose['Jaw'] = (-jaw, 0, 0)
    pose['open'] = eye
    pose['breath'] = 1 + 0.016 * breath
    root = model.pelvis.yz + Vector((shift, lift))
    for side, s in sides:
        pose['Ear' + side] = (ears, 0, s * 0.083 * breath)
        pose['Brow' + side] = (0, -s * brow, 0.063 * syllable)
        for fore in (True, False):
            y, z = (model.fore if fore else model.hind)[2]
            pitch = 0
            curl = 0
            if run or walk:
                # Diagonal pairs alternate. A short recovery arc keeps the
                # knuckles clear while the supporting limb moves aft.
                a = (t + (0.5 if (s > 0) == fore else 0)) % 1
                stance = 0.40 if run else 0.588
                stride = (0.243 if run else 0.201) if fore else (0.214 if run else 0.169)
                stride *= 1.08 if model.ape else 0.92
                if a < stance:
                    y += stride * (0.5 - a / stance)
                else:
                    b = (a - stance) / (1 - stance)
                    y += stride * (smooth(b) - 0.5)
                    z += (0.115 if run else 0.081) * sin(pi * b) ** 2
                    pitch = -0.39 * sin(tau * b) * sin(pi * b)
                    curl = 0.21 * sin(pi * b)
            elif jump:
                z += air * (0.40 if fore else 0.35)
                y += (0.104 if fore else -0.065) * sin(tau * a)
                pitch = -air * (0.43 if fore else 0.34)
            elif climb:
                a = (t + (0.5 if (s > 0) == fore else 0)) % 1
                b = saturate((a - 0.59) / 0.41)
                z = (
                    root.y
                    + (0.63 if fore else -0.077)
                    + 0.286 * (smooth(b) - min(1, a / 0.59) + 0.5)
                )
                y = root.x + (0.445 if fore else 0.31) - 0.053 * sin(pi * b) ** 2
                pitch = pi * 0.50
                curl = (0.84 if fore else 0.57) * (1 - sin(pi * b))
            elif turn:
                step = max(0, sin(2 * f + s * pi * 0.5 + (pi if fore else 0))) ** 2
                z += 0.053 * step
                y += s * 0.073 * sin(f) * emphasis
            elif grasp and fore and side == 'R':
                reach = smooth(t / 0.37) - smooth((t - 0.64) / 0.36)
                y += 0.279 * reach
                z += 0.453 * reach
                pitch = 0.97 * reach
                curl = grip * 1.43
            elif sit:
                y += sit * (0.017 if fore else 0.178)
            solve(pose, model, fore, side, root, tilt if fore else 0, (y, z), pitch)
            if fore:
                release = 1 if climb else air if jump else 0
                if grasp and side == 'R':
                    release = smooth(reach * 2)
                hand_pose(pose, model, side, s, curl, release)
            else:
                pose['Toes' + side] = (-curl, 0, 0)
                pose['Hallux' + side] = (curl * 0.49, 0, -s * curl * 0.59)
    if model.d.tail:
        for i in range(6):
            pose['Tail' + str(i)] = (
                0.041 * sin(f - i * 0.57 + phase) - (0.42 * sit if i == 0 else 0),
                0.026 * cos(f - i * 0.3),
                0.101 * sin(f - i * 0.48 + phase),
            )
    return pose


def animate(rig, model):
    data = rig.animation_data_create()
    bones = rig.pose.bones
    for b in bones:
        b.rotation_mode = 'XYZ'
    # A heavier ape's support phase lasts longer than a tamarin's.
    tempo = model.d.size**0.31
    for label, frames in [
        ('Idle', 100),
        ('Walk', round(32 * tempo)),
        ('Run', round(19 * tempo)),
        ('Jump', round(33 * model.d.size**0.5)),
        ('Turn', 46),
        ('Sit', 36),
        ('Stand', 36),
        ('Listen', 65),
        ('Talk', 63),
        ('Happy', 57),
        ('Angry', 47),
        ('Serious', 74),
        ('Stressed', 54),
        ('Laugh', 56),
        ('Climb', round(44 * tempo)),
        ('Grasp', 53),
    ]:
        action = bpy.data.actions.new(label)
        data.action = action
        for i in range(frames + 1):
            pose = pose_at(model, label, i / frames)
            for b in bones:
                b.rotation_euler = pose.get(b.name, (0, 0, 0))
                b.keyframe_insert('rotation_euler', frame=i + 1)
            bones['Seat'].location = Vector(pose['root']) * model.d.size
            bones['Seat'].keyframe_insert('location', frame=i + 1)
            bones['Chest'].scale.x = pose['breath']
            bones['Chest'].keyframe_insert('scale', frame=i + 1)
            for side, _ in sides:
                eye = bones['Eye' + side]
                eye.scale.z = pose['open']
                eye.keyframe_insert('scale', frame=i + 1)
        track = data.nla_tracks.new()
        track.name = label
        track.strips.new(label, 0, action)
        data.action = None
        track.mute = True


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--id', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--source-copy', action='store_true')
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--seed', type=int)
    build(parser.parse_args(sys.argv[sys.argv.index('--') + 1 :]))
