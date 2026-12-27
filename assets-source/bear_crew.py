"""Event Horizon • twelve bears of the passenger and freight crews. MIT.

The paws, coat construction, joint names and IK targets come from the original
bear studies. Shape and paint are in metres, Blender +Y forward and +Z up.
The portrait determines the resting face as well as the character's uniform.
"""

import argparse
import json
import sys
from math import cos, pi, sin, sqrt
from pathlib import Path
from typing import NamedTuple

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bears
from bears import dye, ease, ink, lock, mix, sides, tube
from crew import Skin, articulate_muzzle, empty, export, preview, reset


class Cast(NamedTuple):
    build: str
    scale: float
    # Skull width, nose projection, ear radius, ruff length, smile, jaw gap, eye opening.
    face: tuple
    # Base hair, highlights, snout, outer ear, paw, eyes.
    coat: tuple
    # Uniform shell, edging, underlayer, collar flare.
    jacket: tuple


cast = {
    'kettle': Cast(
        'hearth',
        0.79,
        (1.09, 0.265, 0.127, 0.99, 0.063, 0.49, 1),
        ('f7dfb4', 'fff2ce', 'ffe4b9', '3b2b2c', '302428', '431f13'),
        ('28514d', 'f4ce90', 'bc561e', 0.58),
    ),
    'fennel': Cast(
        'hearth',
        0.85,
        (0.98, 0.30, 0.099, 1.13, 0.051, 0.012, 0.94),
        ('3c2520', '704331', 'f8bf82', '503328', '24191e', '884a1c'),
        ('41522d', 'cd9147', '2b331d', 0.56),
    ),
    'trestle': Cast(
        'gravel',
        1.12,
        (1.08, 0.339, 0.089, 0.98, 0.052, 0.019, 1),
        ('923e22', 'cf6b35', 'f2b674', '9c4628', '643024', '5c391a'),
        ('505970', 'dfc99e', 'ffb52e', 0.03),
    ),
    'truffle': Cast(
        'hearth',
        0.805,
        (0.935, 0.352, 0.113, 1.27, 0.069, 0.39, 1),
        ('30232d', '68434d', 'cea794', '48343b', '25191f', '663726'),
        ('b73137', 'ffdea1', '75262c', 0.66),
    ),
    'ember': Cast(
        'hearth',
        0.89,
        (0.985, 0.302, 0.11, 0.96, 0.05, 0.01, 1),
        ('b65728', 'dc7738', 'efaf62', 'bc5a27', '663124', '604016'),
        ('615d2f', 'd4ab65', '222845', 0.58),
    ),
    'dory': Cast(
        'north',
        0.91,
        (1.01, 0.315, 0.094, 1.07, 0.065, 0.43, 1),
        ('ffebc1', 'fff4d5', 'fff0cc', 'ffefc1', 'c79976', '42201a'),
        ('682739', 'd9b7a3', '49202e', 0.41),
    ),
    'sorrel': Cast(
        'north',
        0.96,
        (0.97, 0.35, 0.088, 1.28, 0.003, 0.005, 0.87),
        ('e5a84c', 'ffcd6c', 'b06a36', 'eab552', '955324', '46753d'),
        ('f2d8af', 'ffebbf', '7b2c1f', 0.62),
    ),
    'button': Cast(
        'hearth',
        0.77,
        (0.94, 0.294, 0.14, 1.095, 0.056, 0.005, 1.1),
        ('241e2e', '4c4a71', 'e49151', '29273c', '1d1725', '7e4822'),
        ('304974', 'f1d8ae', '1c1c2a', 0.64),
    ),
    'marzipan': Cast(
        'hearth',
        0.74,
        (1.115, 0.267, 0.115, 0.94, 0.063, 0.5, 0.01),
        ('f5d2ab', 'ffefd3', 'ffdfbc', '784a36', '553325', '80452b'),
        ('b14a27', 'ffc460', '6f2d26', 0.5),
    ),
    'brine': Cast(
        'gravel',
        1.046,
        (1.04, 0.308, 0.109, 1.085, 0.06, 0.46, 0.95),
        ('5f3326', '905239', 'e59a56', '673a29', '351e24', '433220'),
        ('222941', 'dec7a0', 'efe3c9', 0.86),
    ),
    'pike': Cast(
        'north',
        0.935,
        (1, 0.332, 0.116, 0.91, -0.034, 0.004, 0.75),
        ('e9b879', 'ffd68c', 'ffd393', 'f4c57f', '89654d', '636658'),
        ('1b3435', '919789', '7a533a', 0.32),
    ),
    'pewter': Cast(
        'gravel',
        1.024,
        (1.047, 0.342, 0.085, 1.136, -0.042, 0.006, 0.70),
        ('394a68', '657fa1', '7b6864', '465571', '202839', 'ed9b31'),
        ('153126', 'd99641', 'd5cbbe', 0.89),
    ),
}
pandas = ('kettle', 'marzipan')


class CrewBear(bears.BearSkin):
    """Reuse the fused, articulated fore and hind limbs with a matching winter coat."""

    def __init__(self, name):
        super().__init__()
        self.name = name
        self.spec = cast[name]
        self.center = (
            Vector((0, 0.226, 1.837)) if self.spec.build == 'north' else Vector((0, 0.157, 1.768))
        )

    def sculpt(self, shell, voxel, triangles, pigment, *, face=False):
        if not face and ('Chest', 1) not in shell.groups:
            # Panda forelimbs are dark to the shoulder. The cream coat ends under the belt.
            coat, highlight, _, ear, paw, _ = self.spec.coat
            if self.name in pandas:
                coat, highlight = ear, dye(ear, 'c28970', 0.24)
            front = ('ShoulderL', 1) in shell.groups or ('ShoulderR', 1) in shell.groups

            def pigment(p):
                t = ease(((1.325 if front else 0.73) - p.z) / 0.62)
                u = 0.23 + 0.11 * sin(43 * p.x + 26 * p.y + 1.6 * sin(17 * p.z))
                return dye(dye(coat, highlight, u), paw, t * t)

            voxel, triangles = 0.013, 2500
        super().sculpt(shell, voxel, triangles, pigment, face=face)

    def form(self, joint, tint, *args, **kwargs):
        if joint.startswith(('HindPaw', 'ForePaw')) and tint == bears.profiles[self.spec.build][5]:
            tint = self.spec.coat[4]
        super().form(joint, tint, *args, **kwargs)


def trunk(body):
    name = body.name
    base = body.spec.build
    coat, highlight, _, ear, *_ = body.spec.coat
    body.bone('Seat', Vector((0, 0, 0.72)))
    body.bone('Chest', Vector((0, 0, 0.72)), 'Seat')
    body.bone('Tail', Vector((0, -0.275, 0.676)), 'Seat')
    body.form(
        'Tail',
        coat,
        (0, -0.352 if base == 'hearth' else -0.285, 0.65),
        (0.075, 0.085, 0.09),
        (-18, 0, 0),
    )
    clay = Skin()
    bears.barrel(clay, base, coat)
    # Adjust the waist without moving the limb anchors or the collar.
    waist = {
        'kettle': 1.03,
        'marzipan': 1.052,
        'button': 0.87,
        'fennel': 0.91,
        'brine': 1.08,
        'pewter': 0.96,
        'dory': 1.04,
        'truffle': 0.928,
    }.get(name, 1)
    for p in clay.vertices:
        fullness = (waist - 1) * ease((1.24 - p.z) * 4.5) * ease((p.z - 0.53) * 3)
        p.y *= 1 + fullness
        p.x *= 1 + fullness

    def colour(p):
        x, y, z = p
        hair = dye(coat, highlight, 0.31 + 0.12 * sin(x * 47 + y * 18 + sin(z * 20)))
        if name in pandas:
            return dye(hair, ear, ease((z - 1.06 + 0.15 * abs(x)) * 14))
        if name in ('button', 'truffle'):
            collar = ease((0.068 - abs(1.075 - z + 0.59 * abs(x))) * 65) * ease((y - 0.26) * 14)
            return dye(hair, 'fff0d6' if name == 'button' else 'cdab8d', collar)
        return hair

    body.sculpt(clay, 0.016, 4250, colour)


def neckline(body):
    name = body.name
    suit, edge, lining, peak = body.spec.jacket
    girth = bears.profiles[body.spec.build][1]
    piping = dye(suit, ink, 0.58)

    def nape(height, forward):
        # Leave room for the ears when the head tips back onto all fours.
        return height - ease((0.06 - forward) * 2.1) * max(0, height - 1.355) * 0.84

    # A V-neck open over the inner placket, flaring out around the ruff.
    rings = [
        (1.198, 0.373, 0.329, piping),
        (1.217, 0.408, 0.368, piping),
        (1.23, 0.411, 0.368, suit),
        (1.31, 0.398, 0.355, suit),
        (1.398, 0.359, 0.325, suit),
        (1.431, 0.345, 0.311, piping),
        (1.441, 0.346, 0.312, suit),
        (1.46, 0.35, 0.316, suit),
        (1.517, 0.346, 0.309, suit),
        (1.531, 0.345, 0.308, edge),
        (1.548, 0.344, 0.307, edge),
        (1.55, 0.307, 0.272, edge),
        (1.53, 0.29, 0.263, lining),
        (1.481, 0.24, 0.219, lining),
    ]
    rows = []
    for z, width, depth, colour in rings:
        row = []
        for j in range(64):
            a = 2 * pi * j / 64
            side, front = cos(a), sin(a)
            fall = max(0, front) ** 5
            back = max(0, -front) ** 2 if body.spec.build == 'gravel' else 0
            flare = ease((z - 1.425) * 9) * (1 - fall) * peak * (0.64 + 0.5 * abs(side) ** 6)
            tint = colour
            if name == 'trestle' and 1.44 < z < 1.53:
                tint = (
                    '22202d'
                    if 0.55 < abs(side) < 0.68 or 0.78 < abs(side) < 0.91
                    else lining
                    if abs(side) > 0.3
                    else suit
                )
            elif name == 'brine' and front > 0.89:
                tint = lining if 1.315 < z < 1.42 or 1.46 <= z < 1.52 else suit
            elif (
                name in ('sorrel', 'dory') and front > 0.62 and 0.41 < abs(side) < 0.76 and z < 1.44
            ):
                tint = (
                    ('ae3c29' if name == 'sorrel' else 'edb349')
                    if abs(abs(side) - 0.59) > 0.047
                    else suit
                )
            elif (
                name == 'kettle'
                and front > 0.79
                and z > 1.37
                or front > 0.985
                and name in ('ember', 'sorrel', 'button', 'pewter')
            ):
                tint = lining
            x = side * (width * girth + 0.098 * flare + 0.031 * ease((1.412 - z) * 5))
            y = 0.018 + front * (depth + 0.089 * flare) - 0.081 * back + 0.025 * fall
            h = z + 0.129 * flare - fall * (0.058 if name in ('trestle', 'dory') else 0.093)
            row.append((Vector((x, y, nape(h, front))), tint))
        rows.append(row)
    body.surface('Chest', rows)

    def panel(tint, x, y, z, width, depth, height, angle=0, shape=0.35):
        body.form('Chest', tint, (x, y, z), (width, depth, height), (12, 0, angle), shape)

    brass = 'dfa454'
    if name in ('button', 'marzipan', 'pike', 'truffle'):
        strap = {'button': '777997', 'marzipan': '805134', 'pike': '633d2c', 'truffle': '4c2423'}[
            name
        ]
        for _, s in sides:
            for tint, w, d, h, k in [
                (ink, 0.06, 0.024, 0.128, 0),
                (strap, 0.051, 0.023, 0.128, 0.008),
                (brass if name != 'button' else 'ccccd9', 0.063, 0.012, 0.043, 0.033),
                (ink, 0.044, 0.008, 0.024, 0.043),
                (strap, 0.036, 0.005, 0.014, 0.049),
            ]:
                panel(tint, s * (0.207 + k * 0.56), 0.317 + k * 0.86, 1.326, w, d, h, -s * 33)
    if name in ('fennel', 'sorrel', 'truffle', 'marzipan', 'button'):
        panel(ink, 0, 0.398, 1.265, 0.022, 0.018, 0.105)
        panel(edge, 0, 0.414, 1.267, 0.009, 0.008, 0.105)
        panel('d9af77', 0, 0.422, 1.341, 0.022, 0.012, 0.032)
        panel(ink, 0, 0.435, 1.348, 0.01, 0.004, 0.011)
    if name in ('trestle', 'pike'):
        panel(ink, 0, 0.371, 1.393, 0.102, 0.028, 0.06)
        panel(brass if name == 'pike' else edge, 0, 0.393, 1.398, 0.093, 0.015, 0.048)
        if name == 'pike':
            for _, s in sides:
                panel('825426', 0.062 * s, 0.411, 1.401, 0.017, 0.009, 0.02, shape=1)
        else:
            panel('694f39', 0, 0.406, 1.402, 0.062, 0.008, 0.03)
            panel(edge, 0, 0.412, 1.403, 0.053, 0.005, 0.023)
    if name == 'fennel':
        for s in (-1, 1):
            panel(edge, s * 0.319, 0.228, 1.36, 0.053, 0.016, 0.073, -s * 52)
        body.form(
            'Chest',
            'ddcf9f',
            (-0.16, 0.369, 1.305),
            (0.037, 0.017, 0.081),
            (9, -40, 29),
            taper=0.47,
        )
        tube(
            body,
            'Chest',
            '664928',
            [(-0.1, 0.403, 1.247), (-0.163, 0.388, 1.31), (-0.21, 0.36, 1.355)],
            [0.006, 0.004, 0.002],
        )
    if name == 'kettle':
        for _, s in sides:
            lock(
                body,
                'Chest',
                'e5722b',
                (s * 0.19, 0.316, 1.43),
                (s * 0.13, 0.402, 1.359),
                (0, 0.413, 1.334),
                0.061,
                0.036,
                (0, 0, 1),
            )
            lock(
                body,
                'Chest',
                'ee792e',
                (0, 0.41, 1.329),
                (s * 0.086, 0.465, 1.258),
                (s * 0.112, 0.483, 1.147),
                0.045,
                0.031,
            )
    if name in ('pewter', 'kettle', 'dory', 'brine'):
        z = 1.32 if name != 'dory' else 1.308
        panel('683b22', 0, 0.412, z, 0.054, 0.032, 0.054, shape=1)
        panel(brass, 0, 0.434, z, 0.049, 0.022, 0.049, shape=1)
        if name == 'pewter':
            panel('b82136', 0, 0.451, z, 0.033, 0.014, 0.033, shape=0.7)
            panel('ffbc88', -0.011, 0.467, z + 0.016, 0.009, 0.004, 0.006, shape=0.9)
    if name == 'ember':
        for z, r in [(1.433, 0.32), (1.485, 0.313)]:
            band = []
            for h, off in [
                (-0.054, -0.02),
                (-0.036, 0.022),
                (0.006, 0.034),
                (0.045, 0.018),
                (0.051, -0.023),
            ]:
                band.append(
                    [
                        (
                            Vector(
                                (
                                    cos(a) * (r + off),
                                    0.032 + sin(a) * (r + off),
                                    nape(z + h - 0.086 * max(0, sin(a)), sin(a)),
                                )
                            ),
                            '222540' if i % 4 == 0 else '30324d',
                        )
                        for i, a in enumerate(2 * pi * j / 80 for j in range(80))
                    ]
                )
            body.surface('Chest', band)
    if name in ('truffle', 'pewter'):
        tint = edge if name == 'truffle' else lining
        # Roll the lining over the outer jacket. Truffle's cream fleece has
        # shorter, denser ripples than Pewter's high fur mantle.
        roll = []
        for h, off in [
            (-0.06, -0.035),
            (-0.052, 0.011),
            (-0.025, 0.044),
            (0.023, 0.042),
            (0.069, 0.021),
            (0.074, -0.028),
            (0.054, -0.075),
            (-0.016, -0.095),
        ]:
            row = []
            for j in range(96):
                a = 2 * pi * j / 96
                f = max(0, sin(a))
                wool = (
                    (0.012 * cos(17 * a) + 0.006 * sin(23 * a))
                    if name == 'truffle'
                    else 0.008 * sin(12 * a)
                )
                x = (0.368 * girth + off + wool) * cos(a)
                y = 0.018 + (0.323 + off + wool) * sin(a)
                z = nape(1.582 - 0.192 * f**4 + h + wool, sin(a))
                row.append((Vector((x, y, z)), dye(tint, 'fff0d3', 0.13 + 0.14 * sin(23 * a))))
            roll.append(row)
        body.surface('Chest', roll)


def head(body):
    name = body.name
    size, length, radius, shag, smile, _, _opening = body.spec.face
    coat, highlight, honey, ear, _paw, iris = body.spec.coat
    center = body.center
    muzzle = 0.875 if name == 'truffle' else 1.06 if name in pandas else 1

    def at(x, y, z):
        return center + Vector((x * size, y, z))

    body.bone('Head', at(0, -0.09, -0.185), 'Chest')
    body.bone('Gaze', at(0, 0.205, 0.026), 'Head')
    body.bone('Jaw', at(0, 0.112, -0.103), 'Head')

    # Broad, low cranium tapering to the rounded bridge and mobile chin.
    clay = Skin()

    def mass(x, y, z, w, d, h, power=1):
        clay.form('Head', coat, at(x, y, z), (size * w, d, h), shape=power, sides=26)

    mass(0, -0.014, 0.009, 0.253, 0.227, 0.244 if name in pandas else 0.233, 0.94)
    mass(0, -0.064, -0.083, 0.26, 0.226, 0.166, 0.9)
    for _, s in sides:
        mass(0.147 * s, 0.045, -0.081, 0.128, 0.145, 0.143)
        mass(0.119 * s, 0.131, 0.094, 0.084, 0.063, 0.054)
        mass(0.05 * s, length - 0.029, -0.067, 0.084 * muzzle, 0.064, 0.073)
    low = -0.224 if name == 'trestle' else -0.197
    clay.sweep(
        [
            (
                at(0, y, (upper + lower) * 0.5),
                w * muzzle * size,
                (upper - lower) * 0.5,
                coat,
                'Head',
            )
            for y, w, upper, lower in [
                (0.027, 0.148, 0.085, -0.184),
                (0.144, 0.153, 0.108, -0.199),
                (length - 0.096, 0.151, 0.093, low),
                (length - 0.041, 0.136, 0.054, low),
                (length - 0.003, 0.113, 0.044, low + 0.014),
                (length + 0.011, 0.094, 0.030, low + 0.027),
                (length + 0.022, 0.057, 0.008, low + 0.062),
                (length + 0.026, 0.015, -0.038, -0.094),
            ]
        ],
        32,
    )
    bears.ruff(clay, body.spec.build, at)
    # Large swept locks on the sloth and Himalayan bears. Their cheeks must stay
    # clear of the lower mandible as the lips part.
    for _, s in sides:
        for i in range(5):
            j = i / 4
            x = 0.275 + 0.042 * sin(j * pi)
            z = 0.127 - j * 0.24
            lock(
                clay,
                'Head',
                coat,
                at(0.18 * s, 0.04, z),
                at(s * x * shag, -0.092, z - 0.043),
                at(s * x * shag, -0.218, z - 0.124 * shag),
                0.073,
                0.068,
            )

    def paint(p):
        x, y, z = p - center
        x = abs(x) / size
        ripple = 0.085 * sin(x * 44 - y * 24 + 1.3 * sin(57 * z))
        base = dye(coat, highlight, 0.33 + 0.38 * z / 0.24 + ripple)
        eye = ((x - 0.13 - 0.46 * (0.046 - z)) / 0.079) ** 2 + ((z - 0.043) / 0.101) ** 2
        if name in pandas:
            # The eye patches drop down the cheeks and lean towards the ears.
            return dye(base, ear, ease((1.32 - eye) * 3.9) * ease((y - 0.077) * 21))
        if name in ('fennel', 'truffle', 'ember'):
            h = {'truffle': 'c49077', 'fennel': 'ffce8a', 'ember': 'f2b34e'}[name]
            base = dye(base, h, ease((0.94 - eye) * 3) * ease((y - 0.106) * 22))
        if name == 'pike':
            streak = (
                ease((x - 0.194) * 50)
                * ease((0.077 - z - 0.27 * max(0, y)) * 40)
                * ease((y + 0.178) * 26)
            )
            base = dye(base, '736d67', streak)
        mask = (x / (0.19 * muzzle)) ** 2 + ((z + 0.089) / 0.148) ** 2
        fade = ease((y - 0.134) * 27) * ease((1.21 - mask) * 6)
        return dye(base, honey, fade)

    start, first = len(body.vertices), len(body.faces)
    body.sculpt(clay, 0.0063, 8000, paint, face=True)

    def lip(x, y):
        return -0.097 + min(1, (x / 0.168) ** 2 + (length + 0.024 - y) * 2.1) * smile

    articulate_muzzle(body, start, first, center, 1, lip, length - 0.115, 0.083)
    surface = BVHTree.FromPolygons(body.vertices, body.faces[first:])

    def skin(x, z, offset=0.003):
        hit = surface.ray_cast(at(x, 0.66, z), Vector((0, -1, 0)))[0]
        if hit is None:
            raise ValueError(f'No skin at {name}: {x}, {z}')
        return hit + Vector((0, offset, 0))

    for side, s in sides:
        joint = 'Ear' + side
        body.bone(joint, at(s * 0.169, -0.043, 0.132), 'Head')
        root = at(s * 0.206, -0.042, 0.202)
        body.surface(
            joint,
            [
                [
                    (
                        root
                        + Vector(
                            (
                                radius * r * cos(a) + s * y * 0.29,
                                y - s * 0.29 * radius * r * cos(a),
                                -radius * r * 1.08 * sin(a),
                            )
                        ),
                        tint,
                    )
                    for a in (2 * pi * i / 24 for i in range(24))
                ]
                for y, r, tint in [
                    (-0.053, 0.23, ear),
                    (-0.04, 0.78, ear),
                    (-0.013, 0.98, ear),
                    (0.011, 1, dye(ear, 'ffeeaa', 0.12)),
                    (0.032, 0.84, ear),
                    (0.033, 0.69, ear),
                    (0.021, 0.64, dye(ear, ink, 0.56)),
                    (0.008, 0.48, dye(ear, ink, 0.83)),
                    (0.006, 0.1, dye(ear, 'ca6e50', 0.21)),
                ]
            ],
        )
        # Keep each tapered lock against the remeshed ruff. The curve
        # emerges near the ear, then turns back towards the neckline.
        for j in range(3):
            fur = '847d75' if name == 'pike' and j > 0 else dye(coat, highlight, 0.4 - 0.07 * j)
            rows = []
            for k in range(10):
                t = k / 9
                a = 0.53 - j * 0.11 - (1.26 - 0.26 * j) * t
                radial = Vector((s * cos(a), sin(a), 0))
                z = 0.116 - 0.055 * j - (0.151 + 0.014 * j) * t
                origin = center + Vector((0, -0.041, z)) + radial * 0.56
                p = surface.ray_cast(origin, -radial)[0]
                depth = 0.025 * shag * (0.64 * t**2 - 1.42 * (1 - t) ** 2)
                r = 0.04 + sin(pi * t) ** 0.84 * (1 - 0.41 * t)
                rows.append((p + radial * depth, 0.029 * shag * r, 0.064 * r, fur, 'Head'))
            body.sweep(rows, 10)
        eye = 'Eye' + side
        x = s * 0.127
        z = 0.048
        pos = skin(x, z, 0.005)
        body.bone(eye, pos, 'Head')
        stern = smile < 0
        tilt = -19 if stern else -7 if name == 'sorrel' else 3
        normal = Vector((s * 0.44, 0.9, 0.025))
        rot = (1, s * tilt, -s * 26)
        # Stack the sclera, iris and pupil inside a fine limbal rim. All are
        # on the blink joint, with the pin highlight facing the portrait light.
        h = 0.043 if stern else 0.05
        white = 'ffcf80' if name == 'pewter' else 'fff0cc'
        for tint, w, d, high, k, dx, dz, segments in [
            ('291a21', 0.049, 0.016, h, 0, 0, 0, 20),
            (white, 0.044, 0.015, h * 0.91, 0.005, 0, 0, 18),
            (iris, 0.024, 0.011, h * 0.74, 0.014, -s * 0.008, 0.003, 16),
            ('180f17', 0.016, 0.008, h * 0.57, 0.019, -s * 0.009, 0.004, 14),
            ('fffcf0', 0.006, 0.003, 0.006, 0.027, -s * 0.01 - 0.004, 0.013, 10),
        ]:
            body.form(
                eye, tint, pos + normal * k + Vector((dx, 0, dz)), (w, d, high), rot, sides=segments
            )
        brow = 'Brow' + side
        body.bone(brow, skin(x, 0.106), 'Head')
        lines = [('brow', brow)]
        if name == 'sorrel':
            lines.append(('lash', eye))
        if name == 'marzipan':
            lines.append(('smile', 'Head'))
        for kind, bone in lines:
            rows = []
            for j in range(11):
                t = j / 10
                arc = sin(pi * t)
                u = 0.063 + 0.133 * t
                if kind == 'brow':
                    height = (
                        0.092 + 0.046 * (t - 0.5)
                        if stern
                        else 0.123 + 0.029 * arc - 0.014 * (t - 0.5)
                    )
                    width = 0.019 if stern else 0.011
                elif kind == 'lash':
                    height = 0.077 + 0.018 * arc + 0.012 * (t - 0.5)
                    width = 0.007
                else:
                    height = 0.051 + 0.023 * arc
                    width = 0.008
                r = 0.0015 + width * sqrt(arc)
                rows.append(
                    (
                        skin(s * u, height, 0.008 if kind == 'brow' else 0.018),
                        r,
                        0.81 * r,
                        ink,
                        bone,
                    )
                )
            body.sweep(rows, 9, (0, 0, 1))

    # Wide dark nose, light catching its upper plane, and philtrum.
    nose = at(0, length + 0.017, 0.004)
    body.form(
        'Head', '1f1418', nose, (0.072 * muzzle, 0.041, 0.046), shape=0.75, taper=-0.27, sides=22
    )
    for _, s in sides:
        body.form(
            'Head',
            '120e12',
            nose + Vector((0.041 * s * muzzle, 0.037, 0)),
            (0.014, 0.005, 0.009),
            (0, s * 18, -s * 20),
        )
    body.form('Head', '654b43', nose + Vector((0, 0.03, 0.035)), (0.043, 0.004, 0.004))
    tube(
        body,
        'Head',
        ink,
        [skin(0, z) for z in (-0.023, -0.05, -0.072, -0.095)],
        [0.002, 0.003, 0.003, 0.002],
    )
    if name == 'dory':
        for _, s in sides:
            for x, z in [(0.09, 0.001), (0.113, -0.013), (0.084, -0.023)]:
                body.form('Head', 'ab6a34', skin(x * s, z, 0.001), (0.007, 0.005, 0.007), sides=9)

    if name in ('button', 'fennel'):
        # Round brass frames rest across the muzzle. Keep the arms against
        # the temples and outside the animated eyelid.
        tint = 'dfa74d' if name == 'button' else '805532'
        r = 0.079 if name == 'button' else 0.083
        bridge = []
        for side, s in sides:
            p = body.joints['Eye' + side][0] + Vector(
                (s * 0.021, 0.053, -0.021 if name == 'button' else -0.006)
            )
            rows = []
            for j in range(40):
                a = j * 2 * pi / 40
                rows.append(
                    (
                        p + Vector((s * r * cos(a), -0.026 * cos(a), r * sin(a))),
                        0.0065,
                        0.007,
                        tint,
                        'Head',
                    )
                )
            bridge.append(rows[18][0])
            body.sweep([*rows, rows[0]], 7, (0, 1, 0))
            hinge = p + Vector((s * r, -0.026, 0))
            tube(
                body,
                'Head',
                tint,
                [hinge, at(0.273 * s, 0.112, 0.031), at(0.268 * s, -0.056, 0.054)],
                [0.006, 0.009, 0.006],
                8,
            )
            body.form('Head', 'efd18a', hinge, (0.012, 0.011, 0.014), sides=9)
        tube(
            body,
            'Head',
            tint,
            [
                bridge[0].lerp(bridge[1], t) + Vector((0, 0.026, 0.02)) * sin(pi * t)
                for t in (0, 0.25, 0.5, 0.75, 1)
            ],
            [0.007] * 5,
        )
    if name == 'brine':
        body.form(
            'Head', '862525', at(0, -0.013, 0.21), (0.204, 0.184, 0.122), (6, -12, 0), sides=22
        )
        body.form(
            'Head', 'c04328', at(0, -0.002, 0.216), (0.201, 0.188, 0.115), (6, -12, 0), sides=22
        )
        body.form(
            'Head',
            'b83728',
            at(0.01, 0.048, 0.221),
            (0.198, 0.148, 0.045),
            (5, -11, 0),
            shape=0.7,
            sides=20,
        )
        tube(
            body,
            'Head',
            'd7a17c',
            [skin(0.108, 0.10), skin(0.111, 0.129), skin(0.091, 0.165)],
            [0.001, 0.008, 0.001],
        )
    else:
        for j in range(3):
            x = -0.118 + 0.041 * j
            fringe = name in ('truffle', 'ember', 'sorrel')
            reach = 0.273 if name == 'truffle' else 0.21 if fringe else 0.143
            fur = 'ffdf9a' if name == 'ember' else dye(coat, highlight, 0.48 + 0.08 * j)
            lock(
                body,
                'Head',
                fur,
                at(x, 0.044, 0.149),
                at(x + 0.078, 0.174 if fringe else 0.015, 0.308 + 0.024 * cos(j * 4)),
                at(
                    x + reach,
                    0.164 if fringe else -0.125,
                    0.172 + 0.032 * j if fringe else 0.258 + 0.018 * sin(j * 4),
                ),
                0.045 if fringe else 0.049,
                0.041 if fringe else 0.029,
                (0, 1, 0) if fringe else (1, 0, 0),
            )


def animate(body, rig):
    # The study shares paw targets with the standalone clips. The resting face
    # fades into the full speech and gesture rig as the bear rises.
    base = body.spec.build
    gap, opening = body.spec.face[-2:]
    phase = (list(cast).index(body.name) + 1.55) * pi / 7
    data = rig.animation_data_create()
    bones = rig.pose.bones
    for bone in bones:
        bone.rotation_mode = 'XYZ'
    for label, frames in [
        ('Idle', 120),
        ('Study', 360),
        ('Stand', 32),
        ('Sit', 36),
        ('Walk', 32),
        ('Run', 72),
        ('Jump', 31),
        ('Turn', 36),
        ('Listen', 86),
        ('Talk', 72),
        ('Happy', 68),
        ('Serious', 84),
        ('Stressed', 61),
        ('Angry', 63),
        ('Laugh', 76),
    ]:
        action = bpy.data.actions.new(label)
        data.action = action
        for i in range(frames + 1):
            t = i / frames
            pose = bears.sample(base, label, i, frames)
            rest = (
                1
                if label == 'Idle'
                else ease(t)
                if label == 'Sit'
                else 1 - ease(t)
                if label == 'Stand'
                else 0
            )
            if label == 'Study':
                rest = 1 - ease((i - 32) / 32) + ease((i - 306) / 36)
            if rest:
                beat = 2 * pi * (i / 120 if label == 'Study' else t)
                blink = max(0, 1 - abs(sin(beat + phase)) / 0.167)
                pose['open'] = mix(pose['open'], opening * (1 - 0.955 * blink), rest)
                pose['Jaw'] = (
                    mix(pose['Jaw'][0], -gap * (1 + 0.05 * sin(beat * 2 + phase)), rest),
                    0,
                    0,
                )
                pitch, roll, yaw = pose['Head']
                pose['Head'] = (
                    pitch + rest * 0.021 * sin(beat + phase),
                    roll + rest * 0.056 * cos(phase),
                    yaw,
                )
            for bone in bones:
                bone.rotation_euler = pose.get(bone.name, (0, 0, 0))
                bone.keyframe_insert('rotation_euler', frame=i + 1)
            bones['Seat'].location = Vector(pose['root']) * body.spec.scale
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


def build(args):
    reset()
    args.output.mkdir(parents=True, exist_ok=True)
    body = CrewBear(args.id.removeprefix('crew-'))
    trunk(body)
    neckline(body)
    head(body)
    bears.limbs(body, body.spec.build)
    scale = body.spec.scale
    body.vertices = [v * scale for v in body.vertices]
    body.joints = {k: (p * scale, parent) for k, (p, parent) in body.joints.items()}
    rig = body.bind(empty('LOD0', parent=empty(args.id)))
    animate(body, rig)
    axes = list(zip(*body.vertices))
    center = [(min(axis) + max(axis)) / 2 for axis in axes]
    half = [(max(axis) - min(axis)) / 2 for axis in axes]
    bpy.data.texts.new('event-horizon.collision.json').write(
        json.dumps([{'shape': 'box', 'center': center, 'halfExtents': half}])
    )
    export(args.output)
    if args.source_copy:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.output / f'{args.id}.blend'), compress=True)
    if args.preview:
        preview(args.output / 'preview.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--id', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--source-copy', action='store_true')
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--seed', type=int)
    build(parser.parse_args(sys.argv[sys.argv.index('--') + 1 :]))
