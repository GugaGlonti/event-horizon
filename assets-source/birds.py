"""Event Horizon • bird crew. Original procedural models and motion, MIT.

Blender +Y faces forward. The resting wing is folded, with a recurved ulna,
overlapping vanes and independently spreading primary and secondary feathers.
The two hind limbs are solved from planted toes up through the hock.
"""

import argparse
import json
import sys
from dataclasses import dataclass
from math import acos, atan2, cos, pi, radians, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from crew import Skin, empty, export, preview, reset

sides = [('L', -1), ('R', 1)]
ink, black, light, gold, ochre = '251c24', '15121c', 'ffe7be', 'ffbd52', 'd78331'


@dataclass(frozen=True)
class Profile:
    scale: float
    leg: float
    neck: float
    size: float
    tail: float
    crown: str
    mantle: str
    bib: str
    eye: str
    bill: str
    point: str
    length: float
    hook: float
    uniform: str
    piping: str
    strap: str
    brow: int


# Local profiles set leg and neck length independently of overall size.
crew = {
    'juniper': Profile(
        0.71,
        0.81,
        0.78,
        1.22,
        0.84,
        'd78536',
        'a85a30',
        'ffe5bf',
        '572820',
        'f8ae39',
        '96462a',
        0.087,
        0.044,
        '194443',
        'dfb059',
        'a84521',
        9,
    ),
    'crosswind': Profile(
        0.74,
        0.97,
        0.90,
        0.99,
        1.04,
        '404154',
        '272936',
        'ffd69f',
        '744025',
        'ffc23e',
        '483846',
        0.113,
        0.060,
        '29324f',
        'ecbe7e',
        'aaa39a',
        -16,
    ),
    'crowbar': Profile(
        0.83,
        1.01,
        1.02,
        1.02,
        1.21,
        '323144',
        '191926',
        '343344',
        'a66e46',
        '423639',
        '261f29',
        0.165,
        0.046,
        '594139',
        'b55735',
        '82634a',
        -8,
    ),
    'spur': Profile(
        1.34,
        1.43,
        1.70,
        0.91,
        0.45,
        '285797',
        '20202a',
        '3969a5',
        'bb4523',
        '3d3035',
        '241e29',
        0.149,
        0.035,
        '342732',
        'd7a565',
        '875434',
        -20,
    ),
    'keening': Profile(
        0.89,
        1.06,
        1.00,
        1.02,
        1.15,
        '96452c',
        '653126',
        'ffdeac',
        'da7c20',
        'ffc343',
        '382b35',
        0.12,
        0.069,
        '16484a',
        'd59d54',
        '9f805e',
        -17,
    ),
    'plummet': Profile(
        0.55,
        0.65,
        0.84,
        1.04,
        0.67,
        '1e1b28',
        '262437',
        'ffedd0',
        '314876',
        'f9c43d',
        'ed5a19',
        0.102,
        0.095,
        '25344b',
        'f2d89d',
        'f57420',
        2,
    ),
    'sundial': Profile(
        1.11,
        1.69,
        1.98,
        0.83,
        0.94,
        '1c1724',
        '50505a',
        '79717a',
        'a9682d',
        '372631',
        '241e28',
        0.205,
        0.019,
        '631f34',
        'ecb750',
        'c58b3d',
        -14,
    ),
    'sounder': Profile(
        1.11,
        0.60,
        1.15,
        0.88,
        0.53,
        '25202b',
        '292735',
        'ffe6c4',
        '704425',
        '41363c',
        '28202a',
        0.159,
        0.022,
        '507897',
        'ffdeb0',
        'b05b33',
        -7,
    ),
    'finial': Profile(
        0.95,
        1.03,
        1.17,
        0.92,
        1.24,
        '292525',
        '1a1722',
        'ffe8bb',
        'ae2531',
        'ffa91e',
        'ffca42',
        0.228,
        0.102,
        '213623',
        'e4a941',
        'c3862d',
        -11,
    ),
    'vellum': Profile(
        1.16,
        1.80,
        1.25,
        0.87,
        1.43,
        'e1d5c6',
        '777380',
        'f5ebda',
        'bf6b2b',
        'c1b6a4',
        '776c62',
        0.103,
        0.052,
        '263447',
        'e7d4b5',
        '534b45',
        -12,
    ),
    'sprig': Profile(
        0.42,
        0.78,
        0.68,
        1.06,
        1.03,
        '97603a',
        '675135',
        'ed7828',
        '51241d',
        '824325',
        '452023',
        0.070,
        0.020,
        'f5ddaf',
        '8c703c',
        'a73527',
        12,
    ),
    'tiller': Profile(
        0.84,
        0.89,
        0.90,
        1.10,
        1.72,
        '197d8b',
        '14648b',
        'ffbc27',
        '865626',
        '3f3231',
        '251d24',
        0.118,
        0.113,
        '824724',
        'd88a3c',
        '493937',
        8,
    ),
    'clinker': Profile(
        0.90,
        0.99,
        0.98,
        1.01,
        1.25,
        '393548',
        '272431',
        '32303e',
        '7b301f',
        '413138',
        '291e28',
        0.142,
        0.110,
        '714732',
        'deb471',
        'b58a54',
        -13,
    ),
    'riptide': Profile(
        0.92,
        1.11,
        1.00,
        1.08,
        1.05,
        'f5dfbd',
        '4f372e',
        'fce5bf',
        'ca822d',
        '4c3a34',
        '271f28',
        0.127,
        0.074,
        '6a4532',
        'b88c57',
        '5c3a2a',
        -9,
    ),
    'pyre': Profile(
        1.10,
        1.07,
        1.16,
        1.02,
        1.25,
        'fac478',
        '35262c',
        'b75734',
        'bf3824',
        'ba9985',
        '7f635a',
        0.154,
        0.071,
        '741f31',
        'eeaa4a',
        '9a682e',
        -18,
    ),
    'cinder': Profile(
        0.52,
        1.11,
        0.86,
        1.00,
        0.77,
        '26363f',
        '312741',
        '392344',
        '7a3d26',
        'eeb648',
        'e59225',
        0.146,
        0.014,
        '25334a',
        'f1d59e',
        'a0875e',
        -12,
    ),
}

water = ('sounder', 'plummet')
flightless = ('sounder', 'spur')


def blend(a, b, t):
    return ''.join(
        f'{round(int(a[i : i + 2], 16) * (1 - t) + int(b[i : i + 2], 16) * t):02x}'
        for i in (0, 2, 4)
    )


def curve(
    body,
    joint,
    tint,
    a,
    b,
    c,
    width,
    thickness,
    axis=(1, 0, 0),
    shape=(0.35, 0.93, 1, 0.80, 0.48, 0.035),
    tip=None,
):
    """Convex feather sections. The width axis follows the curve's local tangent."""
    a, b, c = map(Vector, (a, b, c))
    rows = []
    for i, size in enumerate(shape):
        t = i / (len(shape) - 1)
        p = a.lerp(b, t).lerp(b.lerp(c, t), t)
        rows.append(
            (p, width * size, thickness * size, blend(tint, tip, t) if tip else tint, joint)
        )
    body.sweep(rows, 8, axis)


def cord(body, joint, tint, path, r, axis=(1, 0, 0)):
    body.sweep([(v, r, r, tint, joint) for v in path], 8, axis)


def bird_head(body, name, p, center):
    """Spherical polar samples paint masks on the actual curved feather surface."""

    def at(x, y, z):
        return center + Vector((x, y, z)) * p.size

    def tuft(joint, c, a, b, d, w, h, axis=(1, 0, 0), tip=None):
        curve(body, joint, c, at(*a), at(*b), at(*d), w * p.size, h * p.size, axis, tip=tip)

    def mark(x, y, z):
        x = abs(x)
        if name == 'juniper':
            # Barn owl's heart-shaped facial disc and dark rim.
            z0 = z + 0.004 + 0.048 * max(0, 1 - abs(x) / 0.064) ** 2
            heart = (x / 0.165) ** 2 + (z0 / 0.157) ** 2
            if y > 0.021 and heart < 1:
                return p.bib
        elif name == 'crosswind':
            if (
                z < 0.011 - 0.12 * abs(y - 0.065)
                and y > -0.042
                and not (0.066 < y < 0.113 and z > -0.109)
            ):
                return p.bib
        elif name in ('keening', 'riptide', 'pyre'):
            if z < 0.071 and (z > -0.034 or 0.066 < y < 0.122 and z > -0.098):
                return {'keening': '733325', 'riptide': '482f29', 'pyre': '231920'}[name]
            if z < -0.016:
                return p.bib
        elif name == 'plummet':
            if (y - 0.096) ** 2 + (z - 0.015) ** 2 < 0.121**2 and y > -0.01:
                return p.bib
        elif name == 'sundial':
            if -0.012 < y and -0.090 < z < 0.065:
                return 'c43b33' if z > 0.038 else 'fff0d4'
            if z < -0.073:
                return p.bib
        elif name == 'tiller':
            if z > 0.087 and y > 0.066:
                return '789634'
            if y > 0.001 and z > -0.097:
                return 'ffe4b2'
            if z < -0.072:
                return p.bib
        elif name == 'clinker':
            if 0.034 < y and -0.089 < z < 0.014:
                return 'c34239'
        elif name == 'finial':
            if z < -0.076 and y > 0.062:
                return p.bib
        elif name == 'sprig' and y > 0 and z < 0.108:
            return p.bib
        elif name == 'sounder' and -0.104 < y < -0.014 and -0.124 < z < 0.014:
            return gold
        if name == 'cinder':
            return blend(p.crown, p.bib, 0.5 + 0.5 * sin(45 * z + 16 * y))
        return p.crown

    body.bone('Gaze', at(0, 0.14, 0.026), 'Head')
    body.bone('Crest', at(0, -0.016, 0.12), 'Head')
    rings = []
    for j in range(35):
        h = -0.499 * pi + 0.998 * pi * j / 34
        row = []
        for i in range(68):
            a = 2 * pi * i / 68
            z = 0.166 * sin(h)
            x = 0.167 * cos(h) * cos(a) * (1 - 0.04 * sin(h))
            y = 0.175 * cos(h) * sin(a) - 0.012 * sin(h)
            row.append((at(x, y, z), mark(x, y, z)))
        rings.append(row)
    start = len(body.vertices)
    face_start = len(body.faces)
    body.surface('Head', rings)

    # Adaptive colour boundaries. Split edges at their painted transitions so
    # a malar stripe, orbital mask or facial disc cannot stair-step across rings.
    def local_tint(q):
        return mark(*((q - center) / p.size))

    def face_vertex(q, color):
        index = len(body.vertices)
        body.vertices.append(q)
        body.groups[('Head', 1)].append(index)
        body.colors.append(tuple(int(color[j : j + 2], 16) / 255 for j in (0, 2, 4)) + (1,))
        body.uv.append((0, 0))
        return index

    if name != 'cinder':
        faces = body.faces[face_start:]
        del body.faces[face_start:]
        cache = {}
        for poly in faces:
            tints = [local_tint(body.vertices[i]) for i in poly]
            if len(set(tints)) != 2:
                body.faces.append(poly)
                continue
            regions = {}
            for j, a in enumerate(poly):
                b = poly[(j + 1) % len(poly)]
                ca = tints[j]
                cb = tints[(j + 1) % len(poly)]
                regions.setdefault(ca, []).append(a)
                if ca == cb:
                    continue
                if (a, b) not in cache:
                    lo, hi = body.vertices[a], body.vertices[b]
                    for _ in range(7):
                        q = lo.lerp(hi, 0.5)
                        if local_tint(q) == ca:
                            lo = q
                        else:
                            hi = q
                    mid = lo.lerp(hi, 0.5)
                    pair = face_vertex(mid, ca), face_vertex(mid, cb)
                    cache[a, b] = pair
                    cache[b, a] = pair[::-1]
                before, after = cache[a, b]
                regions[ca].append(before)
                regions.setdefault(cb, []).append(after)
            for ring in regions.values():
                for j in range(1, len(ring) - 1):
                    body.faces.append((ring[0], ring[j], ring[j + 1]))
    for i in range(start, len(body.vertices)):
        body.normals[i] = (body.vertices[i] - center).normalized()

    # Neck hackles, auricular fans and the swept-back contour at the nape.
    for side, s in sides:
        for i in range(8):
            a = 0.48 + i * 0.30
            y, z = 0.123 * cos(a), 0.136 * sin(a)
            if name in ('plummet', 'sounder', 'sundial', 'spur', 'juniper'):
                continue
            c = p.crown
            if name == 'riptide' and i > 4:
                c = '553e31'
            if name == 'pyre' and i > 3:
                c = p.bib
            if name == 'cinder':
                c = ['322742', '245357', '402857'][i % 3]
            if name == 'tiller':
                c = '157697'
            if name == 'sprig':
                c = '9b653d'
            d = 0.025 if name in ('sprig', 'juniper', 'crosswind') else 0.057
            tuft(
                'Head',
                c,
                (s * 0.061, y * 0.73, z * 0.73),
                (s * 0.101, y - 0.021, z + 0.003),
                (s * (0.14 - 0.009 * i), y - 0.09 - d, z - 0.034 - d * (i / 8)),
                0.045,
                0.021,
                (0, 0, 1),
                blend(c, ink, 0.25),
            )
        if name in (
            'juniper',
            'crosswind',
            'spur',
            'keening',
            'riptide',
            'pyre',
            'sprig',
            'vellum',
            'finial',
            'tiller',
            'crowbar',
        ):
            for i in range(6):
                a = 0.33 + i * 0.36
                x = 0.133 * sin(a)
                y = 0.123 * cos(a)
                c = p.bib
                if name in ('crosswind', 'spur') and i >= 4:
                    c = p.crown
                if name == 'keening' and i >= 3:
                    c = 'aa5338'
                if name == 'riptide' and i >= 4:
                    c = '57392c'
                if name == 'tiller' and i >= 4:
                    c = p.crown
                if name == 'finial' and i >= 3:
                    c = p.crown
                tuft(
                    'Head',
                    c,
                    (s * x * 0.8, y * 0.7, -0.043),
                    (s * x * 1.05, y + 0.002, -0.115),
                    (s * x * 0.97, y - 0.058, -0.194 + 0.009 * (i % 2) + 0.007 * i),
                    0.036,
                    0.016,
                    (cos(a), -s * sin(a), 0),
                    blend(c, ink, 0.16),
                )

        # Feathering sweeps from the eye stripe down the back of the head.
        if name not in ('sounder', 'plummet', 'sundial'):
            for j in range(7):
                a = 0.95 + 0.26 * j
                x = 0.158 * sin(a)
                y = 0.152 * cos(a)
                c = p.crown
                if name == 'tiller':
                    c = '257991'
                if name == 'crosswind' and j < 3:
                    c = p.bib
                if name == 'pyre':
                    c = p.bib
                if name == 'riptide':
                    c = '55362b' if j < 4 else p.bib
                if name == 'juniper':
                    c = 'db903c'
                if name == 'spur':
                    c = '345990'
                if name == 'cinder':
                    c = ['322742', '245357', '402857'][j % 3]
                if name == 'juniper' and j < 2:
                    continue
                tuft(
                    'Head',
                    c,
                    (s * x * 0.9, y * 0.94, 0.024),
                    (s * x * 1.19, y - 0.017, -0.062),
                    (s * x * 0.94, y - 0.109, -0.143 + 0.009 * j - 0.008 * (j % 2)),
                    0.037,
                    0.018,
                    (cos(a), -s * sin(a), 0),
                    blend(c, ink, 0.19),
                )

        # Inset eye wrapped around a curved cheek. Positive slope reads as a frown.
        angle = radians(28 if name == 'juniper' else 46)
        eye = at(s * 0.161 * sin(angle), 0.164 * cos(angle), 0.023)
        normal = Vector((s * sin(angle), cos(angle), 0))
        outer = Vector((s * cos(angle), -sin(angle), 0))

        def local(dx, dy, dz, eye=eye, outer=outer, normal=normal):
            return eye + (outer * dx + normal * dy + Vector((0, 0, dz))) * p.size

        def iris(tint, offset, radii, side=side, s=s, angle=angle):
            dx, dy, dz = offset
            w, h, r = radii
            body.form(
                'Eye' + side,
                tint,
                local(dx * 0.94, dy * 0.68, dz * 0.89),
                Vector((0.94 * w, 0.68 * h, 0.89 * r)) * p.size,
                (0, 0, -s * angle * 180 / pi),
                sides=22,
            )

        body.bone('Eye' + side, eye, 'Head')
        body.bone('Brow' + side, local(0, 0.007, 0.031), 'Head')
        if name in ('vellum', 'riptide', 'finial', 'clinker', 'pyre'):
            band = {
                'vellum': 'e26425',
                'riptide': '422c23',
                'finial': '15121b',
                'clinker': 'c6403b',
                'pyre': '271d25',
                'juniper': 'f8d7a4',
            }[name]
            body.form(
                'Head',
                band,
                local(0.002, -0.013, -0.007),
                Vector((0.082, 0.018, 0.063)) * p.size,
                (0, 0, -s * angle * 180 / pi),
                sides=20,
            )
        iris(ink, (0, 0.001, 0), (0.059, 0.017, 0.05))
        iris('ffefcf', (0, 0.006, -0.002), (0.054, 0.017, 0.044))
        iris('221622', (-0.013, 0.018, -0.003), (0.031, 0.01, 0.038))
        iris(p.eye, (-0.013, 0.019, -0.003), (0.028, 0.011, 0.035))
        iris('140f19', (-0.016, 0.022, 0), (0.019, 0.011, 0.029))
        iris('ffffff', (-0.006, 0.032, 0.011), (0.007, 0.0028, 0.009))
        iris('fffcf0', (-0.022, 0.032, -0.014), (0.003, 0.002, 0.003))
        # Friendly expressions have a raised arc over the orbital rim.
        brow = -p.brow / 442 if p.brow < 0 else 0
        c = '331f22' if name in ('juniper', 'sprig', 'plummet', 'vellum') else '171421'
        tuft_axis = (0, 0, 1)
        curve(
            body,
            'Brow' + side,
            c,
            local(-0.059, 0.004, 0.028 - brow),
            local(-0.018, 0.02, 0.071 if p.brow > 0 else 0.043),
            local(0.088, -0.005, 0.037 + brow * 0.63),
            (0.013 if p.brow < 0 else 0.007) * p.size,
            0.009 * p.size,
            tuft_axis,
            (0.3, 1, 0.89, 0.73, 0.61, 0.09),
        )
        if name in ('juniper', 'sprig', 'tiller'):
            body.bone('Lid' + side, eye, 'Head')
            curve(
                body,
                'Lid' + side,
                ink,
                local(-0.049, 0.011, -0.01),
                local(0, 0.026, 0.026),
                local(0.068, 0.004, -0.01),
                0.009 * p.size,
                0.005 * p.size,
                (0, 0, 1),
            )
        if name in ('tiller', 'plummet'):
            for j in range(3 if name == 'tiller' else 2):
                tuft(
                    'Head',
                    ink if name == 'tiller' else '3b4056',
                    (s * 0.133, 0.091, -0.033 - j * 0.017),
                    (s * 0.166, 0.055, -0.035 - j * 0.016),
                    (s * 0.163, -0.009, -0.062 - j * 0.016),
                    0.005,
                    0.004,
                    (0, 0, 1),
                )
        if name in ('cinder', 'juniper', 'keening', 'spur'):
            # Paint thin elliptical flecks tangent to the skull, including
            # the pale satellite spots around the owl's rusty crown.
            for j in range(24):
                a = (j % 6) * 0.194 - 0.26 + 0.06 * sin(j)
                h = 0.144 + 0.3 * (j // 6) + 0.072 * sin(4 * j)
                c = (
                    light
                    if name == 'cinder' or (name == 'juniper' and j % 5 == 1)
                    else blend(p.crown, ink, 0.63)
                )

                def point(u, v, s=s):
                    r = 0.1685 * cos(v)
                    return at(
                        s * r * cos(u) * (1 - 0.04 * sin(v)),
                        -0.177 * sin(u) * cos(v) - 0.012 * sin(v),
                        0.1675 * sin(v),
                    )

                tu = 0.042 / cos(h)
                center_spot = point(a, h)
                direction = (point(a, h + 0.01) - point(a, h - 0.01)).normalized()
                start = len(body.vertices)
                body.sweep(
                    [
                        (
                            point(a + tu * t, h + 0.029 * t),
                            0.011 * p.size * r,
                            0.0015 * p.size * r,
                            c,
                            'Head',
                        )
                        for t, r in ((-1, 0.12), (-0.61, 0.8), (0, 1), (0.61, 0.8), (1, 0.12))
                    ],
                    6,
                    direction,
                )
                for k in range(start, len(body.vertices)):
                    body.normals[k] = (center_spot - center).normalized()
    # Species crests and head ornamentation.
    if name == 'sundial':
        for i in range(41):
            a = (i - 20) * 0.093
            size = 0.317 + 0.02 * (i % 3)
            tuft(
                'Crest',
                '9d5227',
                (0, -0.071, 0.055),
                (0.12 * sin(a), -0.146, 0.081 + 0.135 * cos(a)),
                (size * sin(a), -0.182, 0.042 + size * cos(a)),
                0.01,
                0.006,
                (cos(a), 0, -sin(a)),
                gold,
            )
    if name == 'spur':
        tuft(
            'Crest',
            '62463b',
            (0, 0.024, 0.091),
            (0, 0.111, 0.227),
            (0, -0.069, 0.419),
            0.053,
            0.114,
            (1, 0, 0),
            '291f29',
        )
        cord(
            body,
            'Crest',
            'be8862',
            [at(0, 0.118, 0.115), at(0, 0.159, 0.216), at(0, 0.09, 0.323), at(0, -0.069, 0.419)],
            0.006,
        )
    if name == 'finial':
        # Swept casque, broad over the nares and upturned at the base.
        rows = []
        for i in range(32):
            t = i / 31
            r = 0.026 + sin(pi * t) ** 0.54
            y = -0.071 + 0.374 * t
            z = 0.158 + 0.07 * cos(t * pi) - 0.038 * t
            c = ink if i in (13, 14, 15, 20, 21, 22, 26, 27) else 'f6ad23'
            rows.append((at(0, y, z), 0.088 * r * p.size, 0.072 * r * p.size, c, 'Crest'))
        body.sweep(rows, 20)
    if name in ('vellum', 'crowbar', 'clinker', 'tiller', 'riptide', 'pyre', 'cinder'):
        for i in range(-4, 5):
            long = name in ('vellum', 'clinker')
            y = -0.23 - (0.19 if long else 0.037) * (1 - abs(i) / 7)
            z = 0.174 + 0.065 * cos(i * 1.6) + (0.075 if name == 'clinker' else 0) - 0.044 * abs(i)
            c = {'vellum': ink, 'clinker': '3a3443', 'tiller': '207c92'}.get(name, p.crown)
            tuft(
                'Crest',
                c,
                (0.018 * i, 0.075, 0.097),
                (0.043 * i, -0.107, 0.231 - 0.017 * abs(i)),
                (0.046 * i, y, z),
                0.015 if name == 'vellum' else 0.034,
                0.017,
                tip=blend(c, ink, 0.35),
            )
    if name == 'pyre':
        for i in range(-2, 3):
            tuft(
                'Head',
                ink,
                (0.009 * i, 0.127, -0.101),
                (0.009 * i, 0.173, -0.13),
                (0.012 * i, 0.17, -0.247 + 0.019 * abs(i)),
                0.018,
                0.012,
            )
    bill(body, name, p, at)


def bill(body, name, p, at):
    """Hinged lower mandible nested under a convex upper bill with a hooked tip."""
    body.bone('Jaw', at(0, 0.109, -0.039), 'Head')
    width = 0.074 if name in ('tiller', 'clinker', 'finial', 'plummet') else 0.058
    if name in ('sundial', 'sounder', 'cinder'):
        width = 0.035
    if name in ('sprig', 'juniper'):
        width = 0.044
    upper = []
    lower = []
    for i in range(17):
        t = i / 16
        narrowing = (1 - t**1.65) ** 0.67 + 0.026
        y = 0.114 + (0.066 + p.length) * t
        seam = -0.04 + 0.012 * sin(t * pi) - p.hook * t**5 * 0.78
        top = (0.033 + 0.79 * p.hook) * narrowing * (0.64 + 0.59 * sin(pi * t**0.68))
        if name == 'finial':
            top += 0.021 * narrowing
        if name in ('crosswind', 'keening', 'riptide', 'pyre'):
            top *= 1.08
        if name == 'juniper':
            top *= 0.83
        row = []
        mandibular = []
        for j in range(24):
            a = j * pi / 12
            x = width * narrowing * cos(a)
            z = seam - max(0, sin(a)) * narrowing * 0.009 + max(0, -sin(a)) ** 0.81 * top
            c = blend(p.bill, p.point, min(1, max(0, t * 3 - 1.25)))
            if name == 'plummet':
                c = '392732' if i in (7, 10, 13) else ('efa52e' if i < 7 else p.point)
            if name in ('crosswind', 'keening'):
                c = p.bill if t < 0.51 else p.point
            if abs(sin(a)) < 0.12 or sin(a) > 0.01:
                c = ink
            row.append((at(x, y, z), c))
            if i < 15:
                bottom = seam - 0.007 - 0.029 * narrowing * max(0, sin(a))
                mandibular.append(
                    (
                        at(0.91 * x, y, bottom),
                        ink
                        if sin(a) < 0.16
                        else 'df752f'
                        if name == 'sounder'
                        else blend(p.point, 'aa5538', 0.22),
                    )
                )
        upper.append(row)
        if mandibular:
            lower.append(mandibular)
    body.surface('Head', upper)
    body.surface('Jaw', lower)
    for _, s in sides:
        if name not in ('sprig', 'juniper', 'plummet', 'cinder'):
            body.form(
                'Head',
                ink,
                at(
                    s * width * 0.69,
                    0.144 + 0.28 * p.length,
                    -0.027 + 0.7 * (0.033 + 0.79 * p.hook),
                ),
                Vector((0.007, 0.014, 0.006)) * p.size,
                (0, s * 32, 0),
                sides=10,
            )


def body_and_coat(body, name, p, hip, center):
    body.bone('Seat', Vector((0, 0, hip)))
    body.bone('Chest', Vector((0, 0.042, hip + 0.112)), 'Seat')
    body.bone('Neck', Vector((0, 0.102, hip + 0.278)), 'Chest')
    body.bone('Head', center + Vector((0, -0.038, -0.092)) * p.size, 'Neck')
    body.bone('Tail', Vector((0, -0.165, hip + 0.07)), 'Chest')

    def at(x, y, z):
        return Vector((x, y, z + hip))

    # Ring centres follow the S bend from breast up through neck to the skull.
    width = 1.09 if name in ('sprig', 'juniper', 'sounder', 'plummet', 'spur') else 1
    short = name in ('plummet', 'sounder')
    rings = []
    for y, z, w, h, color, joint in [
        (-0.062, -0.115, 0.019, 0.035, p.bib, 'Seat'),
        (-0.08, -0.103, 0.083, 0.109, p.bib, 'Seat'),
        (-0.053, -0.067, 0.126, 0.184, p.bib, 'Seat'),
        (-0.046, -0.016, 0.156, 0.226, p.bib, 'Seat'),
        (-0.042, 0.035, 0.177, 0.263, p.bib, [('Seat', 0.54), ('Chest', 0.46)]),
        (-0.029, 0.101, 0.181, 0.259, p.uniform, 'Chest'),
        (0.003, 0.168, 0.172, 0.23, p.uniform, 'Chest'),
        (0.046, 0.223, 0.149, 0.185, p.uniform, 'Chest'),
        (0.077, 0.274, 0.125, 0.141, p.uniform, 'Chest'),
        (0.094, 0.312, 0.108, 0.107, p.bib, 'Chest'),
        (0.111, 0.323 + 0.054 * p.neck, 0.097, 0.094, p.bib, [('Chest', 0.35), ('Neck', 0.65)]),
        (0.107, 0.301 + 0.123 * p.neck, 0.084, 0.085, p.bib, 'Neck'),
        (0.127, 0.293 + 0.18 * p.neck, 0.092, 0.084, p.bib, 'Neck'),
        (0.152, 0.302 + 0.224 * p.neck, 0.086, 0.085, p.bib, 'Neck'),
        (0.158, 0.329 + 0.229 * p.neck, 0.057, 0.06, p.bib, 'Neck'),
    ]:

        def color_at(x, y, c=color):
            return c if c == p.uniform or y > 0.11 else p.mantle

        rings.append((at(0, y, z), w * width, h, color_at, joint))
    # A horizontal ellipse per ring gives the breast its rounded keel without
    # twisting the cross section at the top of the shoulders.
    # Neck rings follow the spine but keep horizontal normals, without
    # the backward flips of a perpendicular profile at the round haunch.
    rows = []
    for q, w, h, c, joint in rings:
        points = []
        for j in range(34):
            a = 2 * pi * j / 34
            x, y = cos(a), sin(a)
            points.append((q + Vector((w * x, h * y, 0)), c(x, y)))
        rows.append(points)
    start = len(body.vertices)
    body.surface(
        lambda k: rings[k][4] if isinstance(rings[k][4], str) else 'Neck' if k > 7 else 'Chest',
        rows,
    )
    for k, (_, _, _, _, joint) in enumerate(rings):
        if isinstance(joint, str):
            continue
        row = range(start + 34 * k, start + 34 * (k + 1))
        for vertex in row:
            body.groups[('Neck' if k > 7 else 'Chest', 1)].remove(vertex)
        for bone, weight in joint:
            body.groups.setdefault((bone, weight), []).extend(row)
    # Shoulder cape over the raised chest and standing collar around the throat.
    colour = p.uniform
    band = '922f26' if name in ('crowbar', 'riptide') else p.uniform
    ring = []
    for y, z, w, h, c in [
        (0.007, 0.07, 0.19, 0.25, ink),
        (0.007, 0.08, 0.19, 0.25, p.piping),
        (0.009, 0.089, 0.19, 0.25, colour),
        (0.021, 0.155, 0.184, 0.236, colour),
        (0.045, 0.222, 0.166, 0.201, colour),
        (0.074, 0.269, 0.145, 0.164, colour),
        (0.085, 0.294, 0.136, 0.136, colour),
        (0.089, 0.298, 0.137, 0.138, band),
        (0.091, 0.329, 0.145, 0.142, band),
        (0.091, 0.342, 0.148, 0.142, p.piping),
        (0.091, 0.35, 0.148, 0.143, p.piping),
        (0.091, 0.351, 0.137, 0.135, ink),
        (0.091, 0.335, 0.123, 0.119, ink),
    ]:
        points = []
        for i in range(34):
            a = 2 * pi * i / 34
            notch = 0.056 * max(0, (sin(a) - 0.86) / 0.14) ** 1.5 if z > 0.29 else 0
            points.append(
                (at(w * width * cos(a), y + h * sin(a), z - notch * (z - 0.29) / 0.061), c)
            )
        ring.append(points)
    body.surface('Chest', ring, caps=False)
    for _, s in sides:

        def path(x, s=s):
            return [
                at(x * s, y, z)
                for y, z in (
                    (0.257, 0.082),
                    (0.258, 0.157),
                    (0.247, 0.216),
                    (0.23, 0.268),
                    (0.215, 0.292),
                )
            ]

        cord(body, 'Chest', ink, path(0.012), 0.009)
        cord(body, 'Chest', p.piping, path(0.011), 0.005)
        # Webbing over the leading edge and brass sliders. Keep the arm socket clear.
        if name in (
            'juniper',
            'crosswind',
            'keening',
            'spur',
            'plummet',
            'sprig',
            'sounder',
            'crowbar',
            'riptide',
        ):
            track = [
                at(s * x, y, z)
                for x, y, z in (
                    (0.095, 0.235, 0.081),
                    (0.106, 0.222, 0.169),
                    (0.118, 0.193, 0.239),
                    (0.139, 0.15, 0.288),
                    (0.143, 0.096, 0.298),
                    (0.151, 0.02, 0.266),
                    (0.133, -0.095, 0.214),
                    (0.114, -0.19, 0.166),
                )
            ]
            body.sweep([(v, 0.029, 0.012, p.strap, 'Chest') for v in track], 10)
            for c, w, h, d in [
                (ink, 0.036, 0.034, 0.217),
                (p.piping, 0.032, 0.029, 0.224),
                (ink, 0.026, 0.02, 0.228),
                (p.strap, 0.024, 0.016, 0.233),
            ]:
                body.form(
                    'Chest',
                    c,
                    at(0.111 * s, d, 0.197),
                    (w, 0.009, h),
                    (24, s * 8, -s * 20),
                    shape=0.42,
                    sides=12,
                )
        if name in ('sundial', 'vellum', 'pyre', 'finial'):
            for j in range(5):
                body.form(
                    'Chest',
                    gold,
                    at((0.14 - 0.002 * j) * s, 0.076 - 0.023 * j, 0.279),
                    (0.04, 0.014, 0.017),
                    sides=12,
                )
        if name in ('clinker', 'pyre', 'sundial', 'cinder'):
            for j in range(6):
                a = 0.12 + 0.235 * j
                body.form(
                    'Chest',
                    p.piping,
                    at(0.144 * width * s * sin(a), 0.091 + 0.14 * cos(a), 0.293 + 0.015 * sin(a)),
                    (0.012, 0.012, 0.013),
                    sides=10,
                )
        if name in ('sundial', 'spur'):
            body.bone('Wattle' + str(s), center + Vector((s * 0.02, 0.086, -0.071)), 'Head')
            curve(
                body,
                'Wattle' + str(s),
                'cd4334',
                center + Vector((0.021 * s, 0.082, -0.061)),
                center + Vector((s * 0.014, 0.117, -0.15)),
                center + Vector((s * 0.026, 0.091, -0.274)),
                0.022,
                0.03,
                shape=(0.49, 0.74, 0.85, 0.82, 1, 0.25),
            )
    if name not in ('sounder', 'plummet', 'sundial'):
        # The throat feathers stay on the neck as the head swivels above them.
        for j in range(-6, 7):
            a = 0.21 * j
            root = center + Vector((0.091 * sin(a), 0.068 * cos(a), -0.065))
            guide = at(0.119 * sin(a), 0.12 + 0.128 * cos(a), 0.340 + 0.052 * p.neck)
            end = at(
                0.121 * sin(a), 0.107 + 0.113 * cos(a), 0.292 + 0.032 * abs(j) / 6 - 0.006 * (j % 2)
            )
            if name == 'spur':
                guide.y -= 0.036
                end.y -= 0.012
            curve(
                body,
                'Neck',
                p.bib,
                root,
                guide,
                end,
                0.023,
                0.014,
                (cos(a), -sin(a), 0),
                tip=blend(p.bib, ink, 0.16),
            )
    if name == 'sounder':
        for i in range(23):
            a = 2 * pi * i / 23
            body.form(
                'Chest',
                p.piping,
                at(
                    0.148 * width * cos(a),
                    0.091 + 0.143 * sin(a),
                    0.351 - 0.057 * max(0, (sin(a) - 0.86) / 0.14) ** 1.5,
                ),
                (0.026, 0.026, 0.016),
                sides=10,
            )
    if name in ('vellum', 'sprig', 'cinder'):
        badge = '7fac50' if name == 'sprig' else gold
        body.form('Chest', ink, at(-0.053, 0.241, 0.266), (0.034, 0.009, 0.034), sides=16)
        body.form('Chest', badge, at(-0.053, 0.248, 0.268), (0.029, 0.008, 0.029), sides=16)
        for j in range(6):
            a = j * pi / 3
            body.form(
                'Chest',
                light,
                at(-0.053 + 0.014 * cos(a), 0.255, 0.268 + 0.014 * sin(a)),
                (0.005, 0.004, 0.005),
                sides=8,
            )
    if name == 'tiller':
        body.form(
            'Chest', ink, at(0.145, 0.076, 0.289), (0.029, 0.031, 0.048), shape=0.46, sides=12
        )
        cord(body, 'Chest', ink, [at(0.145, 0.071, 0.32), at(0.16, 0.027, 0.425)], 0.006)
    if name in ('keening', 'cinder'):
        for i in range(-2, 3):
            y = 0.111 + sqrt(0.096**2 - (i * 0.031) ** 2)
            curve(
                body,
                'Neck',
                '884126' if name == 'keening' else light,
                at(i * 0.031, y, 0.339),
                at(i * 0.028, y + 0.007, 0.363),
                at(i * 0.027, y, 0.387),
                0.009,
                0.008,
            )
    for i in range(-5, 6):
        # A long central pair for the macaw and the secretarybird.
        reach = 0.313 * p.tail * (1 - 0.015 * i * i)
        if name in ('vellum', 'tiller') and abs(i) < 2:
            reach *= 1.33
        c = 'a24e31' if name == 'keening' else p.mantle
        curve(
            body,
            'Tail',
            c,
            at(0.01 * i, -0.168, 0.069),
            at(0.02 * i, -0.251, 0.071),
            at(0.029 * i, -0.19 - reach, -0.015 if short else 0.018 - 0.035 * reach),
            0.033,
            0.011,
            tip=blend(c, light, 0.4 if name in ('finial', 'crosswind', 'vellum') else 0.09),
        )


def wings(body, name, p, hip):
    """Ulna coverts own the inner flight feathers, hand owns the outer fan.
    Individual roots spread along the elbow/wrist at extension.
    """
    for side, s in sides:

        def at(x, y, z, s=s):
            return Vector((s * x, y, hip + z))

        wing, elbow, wrist = 'Wing' + side, 'Elbow' + side, 'Wrist' + side
        a, b, c = at(0.142, 0.095, 0.206), at(0.202, -0.113, 0.133), at(0.231, 0.039, 0.159)
        body.bone(wing, a, 'Chest')
        body.bone(elbow, b, wing)
        body.bone(wrist, c, elbow)
        if name in flightless:
            penguin = name == 'sounder'
            tip = at(0.245, -0.145, -0.200) if penguin else at(0.216, -0.211, 0.022)
            curve(
                body,
                wing,
                p.mantle,
                a,
                at(0.208, 0.022, 0.126),
                tip,
                0.098,
                0.038,
                (0, 1, 0),
                (0.49, 0.85, 1, 0.80, 0.52, 0.11),
                blend(p.mantle, ink, 0.31),
            )
            if penguin:
                curve(
                    body,
                    wing,
                    'eee6d0',
                    at(0.158, 0.095, 0.205),
                    at(0.213, 0.116, 0.094),
                    tip,
                    0.027,
                    0.014,
                    (0, 1, 0),
                )
            else:
                for i in range(8):
                    curve(
                        body,
                        wing,
                        p.mantle,
                        at(0.189, 0.062 - 0.019 * i, 0.174),
                        at(0.238, -0.078 - 0.011 * i, 0.129),
                        at(0.215, -0.251 + 0.01 * i, 0.062 - 0.012 * i),
                        0.025,
                        0.008,
                        (0, 0, 1),
                    )
            continue
        # The paired bones nest against each other on the flank at rest.
        body.sweep(
            [
                (a, 0.065, 0.073, p.mantle, wing),
                (a.lerp(b, 0.55), 0.072, 0.081, p.mantle, wing),
                (b, 0.038, 0.045, p.mantle, [(wing, 0.5), (elbow, 0.5)]),
                (b.lerp(c, 0.5), 0.041, 0.066, p.mantle, elbow),
                (c, 0.032, 0.043, p.mantle, elbow),
            ],
            14,
        )
        # Drape scapulars over the upper joint and leading edge.
        body.form(wing, p.mantle, a.lerp(b, 0.39), (0.083, 0.138, 0.10), (16, 0, s * 13), sides=16)
        body.form(wrist, p.mantle, c, (0.037, 0.065, 0.057), sides=14)
        # Feathered shoulder pad flows into lesser coverts.
        for j in range(6):
            t = j / 5
            curve(
                body,
                wrist,
                blend(p.mantle, p.crown, 0.44 + 0.1 * t),
                at(0.215, 0.094, 0.155 + 0.011 * t),
                at(0.276, 0.061 - t * 0.037, 0.079 + 0.2 * t),
                at(0.254, -0.077 - 0.02 * t, 0.039 + 0.206 * t),
                0.031,
                0.019,
                (0, 0, 1),
                (0.38, 0.84, 1, 0.95, 0.81, 0.21),
            )
        for i in range(7):
            t = i / 6
            root = a.lerp(b, t)
            end = root + Vector((s * (0.038 - 0.035 * t), -0.21, -0.119 + 0.053 * t))
            curve(
                body,
                wing,
                blend(p.mantle, p.crown, 0.44),
                root,
                root + Vector((s * 0.083, -0.071, 0.041)),
                end,
                0.049,
                0.022,
                (0, 0, 1),
            )
        for i in range(9):
            u = i / 8
            pivot = b.lerp(c, u)
            joint = 'Secondary' + str(i) + side
            body.bone(joint, pivot, elbow)
            curve(
                body,
                joint,
                p.mantle,
                pivot,
                pivot + Vector((0.027 * s, -0.10, -0.071)),
                pivot + Vector((0.018 * s, -0.167 - 0.092 * u, -0.172 + 0.027 * u)),
                0.052,
                0.011,
                (0, 0, 1),
                tip=blend(p.mantle, 'eec995', 0.29 if name in ('keening', 'riptide') else 0.09),
            )
        for i in range(10):
            u = i / 9
            joint = 'Primary' + str(i) + side
            body.bone(joint, c, wrist)
            root = c + Vector((0.007 * s, -0.014, -0.023 + 0.042 * u))
            tip = at(0.24 + 0.025 * u, -0.31 - 0.192 * u, -0.016 + 0.106 * u)
            c1 = blend(p.mantle, ink, 0.38)
            curve(
                body,
                joint,
                c1,
                root,
                at(0.275, -0.165, 0.046 + 0.087 * u),
                tip,
                0.055,
                0.013,
                (0, 0, 1),
                (0.55, 0.84, 1, 0.92, 0.72, 0.15),
                tip=blend(c1, light, 0.23 if name in ('cinder', 'crosswind', 'riptide') else 0.05),
            )
        # Tile the folded edge with shorter rounded covert feathers in two rows.
        for row in range(2):
            for i in range(7):
                t = i / 6
                base = p.mantle if not row else blend(p.mantle, p.crown, 0.44)
                root = at(0.244, 0.083 - 0.012 * i, 0.156 + 0.063 * t - 0.024 * row)
                middle = at(0.274 + 0.01 * row, -0.02 - 0.091 * t, 0.106 + 0.13 * t - 0.011 * row)
                end = at(0.266, -0.143 - 0.153 * t + 0.10 * row, 0.005 + 0.15 * t + 0.025 * row)
                curve(
                    body,
                    wrist,
                    base,
                    root,
                    middle,
                    end,
                    0.038,
                    0.013,
                    (0, 0, 1),
                    (0.46, 0.87, 1, 0.95, 0.73, 0.11),
                    tip=blend(base, light, 0.18 if not row else 0.08),
                )


def legs(body, name, p, hip):
    for side, s in sides:

        def at(x, y, z, s=s):
            return Vector((s * (0.089 + x), y, z))

        foot = 0.023
        a = at(0, 0, hip)
        b = at(0, 0.071 * p.leg, foot + 0.224 * p.leg)
        c = at(0, -0.062 * p.leg, foot + 0.138 * p.leg)
        d = at(0, 0.019 * p.leg, foot)
        thigh, knee, hock, pad = 'Hip' + side, 'Knee' + side, 'Ankle' + side, 'Foot' + side
        body.bone(thigh, a, 'Seat')
        body.bone(knee, b, thigh)
        body.bone(hock, c, knee)
        body.bone(pad, d, hock)
        body.bone('Toes' + side, d + Vector((0, 0.051, -0.006)), pad)
        scaled = (
            'e7a43c'
            if name in ('crosswind', 'keening', 'riptide', 'plummet', 'pyre', 'sundial')
            else '826150'
        )
        if name in ('sounder', 'clinker', 'crowbar', 'spur'):
            scaled = '443743'
        r = (
            0.022
            if name in ('spur', 'sounder')
            else 0.012
            if name in ('vellum', 'sundial', 'sprig')
            else 0.016
        )
        body.sweep(
            [
                (a, 0.051, 0.056, p.mantle, thigh),
                (a.lerp(b, 0.62), 0.063, 0.06, p.mantle, thigh),
                (b, 0.05, 0.052, p.mantle, [(thigh, 0.5), (knee, 0.5)]),
                (b.lerp(c, 0.38), 0.044, 0.039, p.bib, knee),
                (b.lerp(c, 0.72), 0.027, 0.023, p.mantle, knee),
                (b.lerp(c, 0.77), r, r, scaled, knee),
                (c, r * 1.25, r * 1.25, scaled, [(knee, 0.5), (hock, 0.5)]),
                (c.lerp(d, 0.19), r, r, scaled, hock),
                (c.lerp(d, 0.78), r * 0.92, r * 0.92, scaled, hock),
                (d, r * 1.2, r * 1.14, scaled, hock),
            ],
            14,
        )
        for i in range(5):
            body.form(
                hock,
                blend(scaled, ink, 0.14),
                c.lerp(d, 0.27 + 0.128 * i),
                (r * 1.02, r * 1.02, 0.005),
                (30, 0, 0),
                sides=10,
            )
        body.form(pad, scaled, d, (0.032, 0.036, 0.023), sides=16)
        # Parrots oppose two digits, other perching birds just the hallux.
        paired = name in ('tiller', 'clinker')
        web = name in water
        for digit in (-1, 0, 1, 2):
            rear = digit == 2 or digit == 1 and paired
            if rear and name == 'spur':
                continue
            u = -1 if rear else 1
            q = -0.024 if digit == 2 else digit * (0.063 if web else 0.049)
            if paired:
                q = 0.032 if digit in (0, 1) else -0.032
            radius = 0.015 if name == 'spur' or web else 0.012
            joint = 'Talon' + str(digit + 1) + side
            parent = pad if rear else 'Toes' + side
            length = (0.079 if paired else 0.064) if rear else 0.11 - 0.014 * abs(digit)
            ray = Vector((s * q, u * length, 0))
            body.bone(joint, d + ray * 0.52 - Vector((0, 0, 0.009)), parent)
            rings = []
            for t, w, h, lightness in [
                (0.11, 1.24, 0.022, 0),
                (0.28, 1.18, 0.017, 0.15),
                (0.36, 1.01, 0.015, -0.13),
                (0.4, 1.08, 0.015, 0.06),
                (0.49, 1.05, 0.014, 0.15),
                (0.53, 0.92, 0.013, -0.15),
                (0.59, 0.97, 0.013, 0),
                (0.69, 0.93, 0.014, 0.13),
                (0.73, 0.8, 0.013, -0.15),
                (0.84, 0.97, 0.012, 0.04),
                (0.93, 1.04, 0.012, 0.13),
                (1, 0.78, 0.014, -0.12),
            ]:
                center = d + ray * t + Vector((0, 0, h - foot))
                tint = blend(scaled, light if lightness > 0 else ink, abs(lightness))
                weight = max(0, min(1, (t - 0.27) * 2.4))
                binding = [(pad, 1 - weight), (joint, weight)]
                rings.append((center, radius * w, min(h, 0.012 * w), tint, binding))
            body.sweep(rings, 12)
            tip = rings[-1][0]
            reach = ray.normalized() * (0.019 if web else 0.033)
            body.sweep(
                [
                    (tip + reach * t + Vector((0, 0, z)), w, w * 1.17, tint, joint)
                    for t, z, w, tint in [
                        (-0.25, 0.001, 0.007, ink),
                        (0.05, 0.003, 0.008, '534047'),
                        (0.39, 0.005, 0.0065, '45313b'),
                        (0.73, 0.001, 0.0045, ink),
                        (0.94, -0.006, 0.0026, black),
                        (1, -0.013, 0.0007, black),
                    ]
                ],
                9,
            )
        if web:
            # Thin scalloped membrane lies between the three forward rays.
            for j in (-1, 1):
                rows = []
                for i in range(11):
                    t = i / 10
                    y = 0.103 - 0.009 * t - 0.012 * sin(pi * t)
                    x = j * t * y * 0.63
                    rows.append((d + Vector((x * 0.2, 0.019, -0.015)), d + Vector((x, y, -0.018))))
                body.surface(
                    'Toes' + side,
                    [
                        [
                            (v + Vector((0, 0, h)), blend(scaled, light, brightness))
                            for v, h, brightness in [
                                (a, -0.002, 0.04),
                                (b, -0.002, 0.09),
                                (b, 0.003, 0.23),
                                (a, 0.003, 0.07),
                            ]
                        ]
                        for a, b in (rows if j > 0 else rows[::-1])
                    ],
                )


def angles(x=0, y=0, z=0):
    return Euler(tuple(map(radians, (x, y, z)))).to_quaternion()


def kick(pose, side, p, travel, rise, toe):
    """Solve knee and hock in sagittal plane, then level the foot on contact."""
    thigh = Vector((0.071, -0.099))
    shin = Vector((-0.133, -0.086))
    shank = Vector((0.081, -0.138))

    def angle(v):
        return atan2(v.y, v.x)

    def rotate(v, q):
        return Vector((v.x * cos(q) - v.y * sin(q), v.x * sin(q) + v.y * cos(q)))

    # Tuck the hock as the shoulder settles into a crouch.
    shift = radians(toe * 0.56 + max(0, rise) * -147 / p.leg)
    goal = thigh + shin + Vector((travel, rise)) / p.leg + shank - rotate(shank, shift)
    reach = max(0.001, goal.length)
    c = (reach * reach + thigh.length_squared - shin.length_squared) / (2 * reach * thigh.length)
    theta = angle(goal) + acos(min(1, max(-1, c))) - angle(thigh)
    lower = angle(goal - rotate(thigh, theta)) - angle(shin)
    for joint, value in [
        ('Hip', theta),
        ('Knee', lower - theta),
        ('Ankle', shift - lower),
        ('Foot', radians(toe) - shift),
    ]:
        pose[joint + side] = Euler((value, 0, 0)).to_quaternion()


def stroke(pose, side, s, name, open_wing, flap):
    """Relative shoulder, elbow and wrist rotations from a shared stroke plane."""
    w = open_wing
    if name in flightless:
        pose['Wing' + side] = angles(10 * w, -s * (36 * w + flap), s * 14 * w)
        return
    tilt = angles(0, -s * flap, 0)
    upper = tilt @ angles(-14 * w, 0, s * 71 * w)
    fore = tilt @ angles(-6 * w, 0, -s * 72 * w)
    hand = tilt @ angles(0, 0, s * 52 * w) @ angles(0, s * 72 * w, 0)
    pose['Wing' + side] = upper
    pose['Elbow' + side] = upper.inverted() @ fore
    pose['Wrist' + side] = fore.inverted() @ hand
    for i in range(9):
        # The secondaries extend inward to close the gap between elbow and flank.
        plane = tilt @ angles(0, 0, s * (-19 + i * 3) * w) @ angles(0, s * 68 * w, 0)
        pose['Secondary' + str(i) + side] = fore.inverted() @ plane
    for i in range(10):
        plane = tilt @ angles(0, 0, s * (32 + 5.9 * i) * w) @ angles(0, s * 83 * w, 0)
        pose['Primary' + str(i) + side] = hand.inverted() @ plane


def cycle(name, p, label, t):
    f = t * 2 * pi
    smooth = t * t * (3 - 2 * t)
    pulse = sin(f / 2) ** 2
    pose = {}
    crouch = lift = spread = flap = tonus = 0
    pitch = look = tilt = roll = turn = tail = jaw = brow = 0
    eyes = 1
    blink = max(0, 1 - abs(t - 0.61) * 28)
    pitch = 1.6 * sin(f * 2)
    look = 3 * sin(f)
    tail = 3.5 * sin(f * 2 - 0.5)
    stride = label in ('Walk', 'Run', 'Turn')
    flight = label in ('Fly', 'Takeoff', 'Land', 'Dive', 'Swim')
    if label == 'Idle':
        look = 13 * sin(f) * (1 - 0.66 * cos(f))
        tilt = 5 * sin(f)
        eyes -= 0.965 * blink
        spread = 0.021 * (1 - cos(f * 2))
        tonus = 0.003 * sin(2 * f)
        if name in ('juniper', 'sprig', 'tiller'):
            smile = max(0, 1 - min(t, 1 - t) * 9)
            eyes -= 0.965 * smile
            jaw = 14 * smile if name == 'juniper' else 0
    if label in ('Sit', 'Stand', 'Perch'):
        u = {'Sit': smooth, 'Stand': 1 - smooth, 'Perch': 0.55 + 0.12 * sin(f)}[label]
        crouch = 0.123 * p.leg * u
        roll = -7 * u
        pitch += 9 * u
        tail -= 12 * u
        eyes -= 0.95 * blink
    if stride:
        run = label == 'Run'
        turn = 25 * pulse if label == 'Turn' else 0
        pitch = (6 if run else 3.8) * sin(f * 2)
        crouch = p.leg * ((0.036 if run else 0.016) + 0.012 * cos(f * 2))
        roll = -20 if run else -6
        tail += 8 * sin(f)
        spread = (0.25 if run else 0.061) + 0.034 * sin(f * 2)
        flap = 6 * sin(f)
        look = 3 * sin(f) + turn
    if label == 'Jump':
        air = max(0, min(1, (t - 0.23) / 0.54))
        lift = 0.27 * sin(pi * air)
        crouch = 0.094 * p.leg * max(0, 1 - abs(abs(t - 0.5) - 0.32) * 7)
        roll = -14 * sin(f) * pulse
        spread = 0.74 * pulse
        flap = 32 * sin(f * 2 - 1.6) * pulse
        pitch = 10 * sin(f)
        tail = 12 * pulse
    if flight:
        # Looping free flight and strokes, with distinct launch and touchdown endpoints.
        level = {'Fly': 1, 'Takeoff': smooth, 'Land': 1 - smooth, 'Dive': pulse, 'Swim': 0.82}[
            label
        ]
        if label == 'Takeoff':
            crouch = 0.078 * p.leg * max(0, 1 - abs(t - 0.12) * 8)
        if label == 'Land':
            crouch = 0.079 * p.leg * max(0, 1 - abs(t - 0.84) * 7)
        wave = f * (2 if label in ('Takeoff', 'Land', 'Dive') else 1)
        pitch = 22 * level
        roll = -27 * level
        lift = (0.176 - 0.04 * sin(wave)) * level
        tail = 10 * level
        spread = level * (0.93 + 0.065 * sin(wave))
        flap = level * (7 + 36 * cos(wave))
        if label == 'Dive':
            roll = -66 * level
            pitch = 7 * level
            spread *= 0.56
            flap *= 0.36
            lift = 0.22 - 0.12 * sin(f - 0.2)
        if label == 'Swim':
            roll = -30 * level
            lift = 0.055
            flap = 30 * cos(wave) if name == 'sounder' else 5 * cos(wave)
            if name == 'plummet':
                spread = 0.11
    if label == 'Listen':
        tilt = 25 * pulse
        pitch = 7 * pulse
        look = 36 * pulse
        brow = 7 * pulse
        tail = 10 * sin(f)
    rhythm = {
        'Talk': (0, 0.61, 0.11, 1, 0.2, 0.56, 0.14, 0.08, 0.23, 0.65, 0.25, 0.1, 0),
        'Happy': (0, 0.76, 0.35, 0.89, 0.53, 0.2, 0.9, 0.6, 0.81, 0.32, 0.5, 0.13, 0),
        'Angry': (0, 1, 0.42, 0.67, 0.2, 0.18, 0.77, 0.94, 0.33, 0.15, 0.46, 0.14, 0),
        'Serious': (0, 0.32, 0.1, 0.24, 0.68, 0.17, 0.22, 0.46, 0.2, 0.17, 0.1, 0.07, 0),
        'Stressed': (0, 0.77, 0.33, 0.24, 0.88, 0.17, 0.62, 0.22, 0.13, 0.86, 0.27, 0.25, 0),
        'Laugh': (0, 1, 0.48, 0.96, 0.53, 0.12, 0.87, 0.33, 0.91, 0.47, 0.74, 0.18, 0),
    }.get(label)
    if rhythm:
        i = min(11, int(t * 12))
        gap = rhythm[i] + (rhythm[i + 1] - rhythm[i]) * (t * 12 - i)
        jaw = gap * (27 if label == 'Laugh' else 18)
        mood = {'Happy': 8, 'Angry': -12, 'Serious': -6, 'Stressed': 3, 'Talk': 0, 'Laugh': 14}[
            label
        ]
        pitch = pulse * mood + gap * 5
        brow = pulse * mood * 0.93
        look = sin(f) * 8
        tilt = 4 * sin(f) * pulse
        eyes -= max(blink * 0.93, gap * (0.95 if label in ('Happy', 'Laugh') else 0.18))
        tail = gap * 5
        spread = 0.04 * gap
        if label == 'Stressed':
            tilt += 4 * sin(f * 3) * pulse
            brow = 13 * pulse
            spread += 0.15 * pulse
    pose['Chest'] = angles(roll, 4 * sin(f) if stride else 0, turn)
    pose['Neck'] = angles(pitch * 0.31, -tilt * 0.3, look * 0.36)
    pose['Head'] = angles(pitch * 0.69, -tilt * 0.7, look * 0.64)
    pose['Crest'] = angles(4 * sin(2 * f) + 0.44 * pitch)
    pose['Jaw'] = angles(-jaw)
    pose['Tail'] = angles(tail, 0, 2 * sin(f))
    dz = lift - crouch + tonus
    for side, s in sides:
        pose['Brow' + side] = angles(0, s * brow)
        pose['Wattle' + str(s)] = angles(s * 3 * sin(3 * f) + jaw * 0.4)
        stroke(pose, side, s, name, spread, flap)
        travel = rise = toe = 0
        if stride:
            phase = (t + (0.5 if s > 0 else 0)) % 1
            arc = sin(pi * max(0, phase * 2 - 1))
            span = 0.112 if label == 'Run' else 0.082
            travel = span * p.leg * (cos(2 * pi * phase) if phase > 0.5 else 1 - 4 * phase)
            rise = (0.104 if label == 'Run' else 0.077) * arc * p.leg
            # Talons have a fixed reach while the swing height follows leg length.
            # Limit pitch on short legs so a webbed foot clears the contact plane.
            toe = -min(22, 18 * p.leg) * arc
            if label == 'Turn':
                travel *= s * 0.7
        if flight:
            travel = -0.169 * p.leg * level
            rise = 0.095 * p.leg * level
            toe = -69 * level
            if label == 'Swim':
                travel += 0.046 * s * cos(f)
                rise += 0.026 * s * sin(f)
                toe += 21 * s * sin(f)
        if label == 'Jump':
            rise = 0.091 * p.leg * pulse
            travel = -0.056 * p.leg * pulse
            toe = -min(24, 21 * p.leg) * pulse
        kick(pose, side, p, travel, rise + lift - dz, toe)
        pose['Toes' + side] = angles(-28 if label == 'Perch' else toe * 0.23)
        bend = 23 if label == 'Perch' else min(12, 125 * max(0, rise))
        for digit in range(4):
            rear = digit == 3 or (digit == 2 and name in ('tiller', 'clinker'))
            pose['Talon' + str(digit) + side] = angles(bend * 1.4 if rear else -bend)
    return pose, dz, eyes


def animate(rig, name, p):
    data = rig.animation_data_create()
    bones = rig.pose.bones
    clips = {
        'Idle': 90,
        'Walk': 28,
        'Run': 18,
        'Jump': 36,
        'Turn': 40,
        'Sit': 36,
        'Stand': 36,
        'Listen': 48,
        'Talk': 48,
        'Happy': 48,
        'Angry': 48,
        'Serious': 48,
        'Stressed': 48,
        'Laugh': 48,
    }
    if name not in flightless:
        clips.update(Takeoff=36, Fly=24, Land=36, Perch=72)
    if name == 'sounder':
        del clips['Run']
    if name in water:
        clips['Swim'] = 42
    if name in (*water, 'riptide'):
        clips['Dive'] = 54
    for label, frames in clips.items():
        action = bpy.data.actions.new(label)
        data.action = action
        previous = {}
        # Solve every ground frame, especially the single-support exchange
        # halfway through the run. Interpolating that pose lifts both feet.
        step = 1 if label in ('Walk', 'Run', 'Jump', 'Turn') else 2
        for frame in sorted(set(range(0, frames + 1, step)) | {round(frames * 0.61)}):
            pose, lift, aperture = cycle(name, p, label, frame / frames)
            for joint in bones:
                q = pose.get(joint.name)
                if q is None:
                    continue
                if joint.name in previous and previous[joint.name].dot(q) < 0:
                    q.negate()
                previous[joint.name] = q
                joint.rotation_quaternion = q
                joint.keyframe_insert('rotation_quaternion', frame=frame + 1)
            bones['Seat'].location.z = lift * p.scale
            bones['Seat'].keyframe_insert('location', frame=frame + 1)
            for side, _ in sides:
                eye = bones['Eye' + side]
                eye.scale.z = aperture
                eye.keyframe_insert('scale', frame=frame + 1)
                if name in ('juniper', 'sprig', 'tiller'):
                    lid = bones['Lid' + side]
                    lid.location.y = -aperture * 0.014 * p.scale * p.size
                    lid.location.x = (
                        -aperture * 0.014 * p.scale * p.size * (-1 if side == 'L' else 1)
                    )
                    lid.location.z = aperture * 0.034 * p.scale * p.size
                    lid.keyframe_insert('location', frame=frame + 1)
        track = data.nla_tracks.new()
        track.name = label
        track.strips.new(label, 0, action)
        data.action = None
        track.mute = True


def build(args):
    reset()
    args.output.mkdir(parents=True, exist_ok=True)
    name = args.id.removeprefix('crew-')
    p = crew[name]
    hip = 0.023 + 0.323 * p.leg
    center = Vector((0, 0.166, hip + 0.313 + 0.226 * p.neck))
    body = Skin()
    body_and_coat(body, name, p, hip, center)
    bird_head(body, name, p, center)
    wings(body, name, p, hip)
    legs(body, name, p, hip)
    body.vertices = [v * p.scale for v in body.vertices]
    body.joints = {k: (xyz * p.scale, parent) for k, (xyz, parent) in body.joints.items()}
    rig = body.bind(empty('LOD0', parent=empty(args.id)))
    animate(rig, name, p)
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
    parser.add_argument('--seed', type=int)
    parser.add_argument('--preview', action='store_true')
    build(parser.parse_args(sys.argv[sys.argv.index('--') + 1 :]))
