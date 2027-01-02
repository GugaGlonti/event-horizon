"""Original Star Dogs reference cast. MIT. Metres, facing Blender +Y.

Use the flight dog's authored spine, face topology and gait curves. Each breed
has its own rest skeleton, silhouette, pigment fields and fitted accessories.
"""

import argparse
import json
import sys
from math import asin, atan2, cos, degrees, hypot, pi, radians, sin
from pathlib import Path
from typing import NamedTuple

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crew


class Breed(NamedTuple):
    size: float
    legs: float
    girth: float
    length: float
    head: float
    cheeks: float
    muzzle: float
    ear: str
    tail: str
    coat: str
    marking: str
    bib: str
    uniform: str
    trim: str


cast = {
    'voss': Breed(
        1.09,
        1.24,
        0.93,
        1.1,
        0.682,
        0.90,
        1.19,
        'lance',
        'bob',
        '292333',
        'b55a2b',
        'c06d38',
        '303043',
        'edb253',
    ),
    'corkscrew': Breed(
        0.97,
        1.14,
        0.86,
        0.96,
        0.705,
        0.95,
        1.15,
        'curls',
        'pom',
        'edc594',
        'c78e5b',
        'ffe9bf',
        'c15023',
        'ffe3a2',
    ),
    'fetch': Breed(
        1,
        1,
        1.04,
        1.03,
        0.73,
        1.04,
        1,
        'flop',
        'plume',
        'd6963e',
        'ae592c',
        'ffda88',
        '347775',
        'ffe5a0',
    ),
    'latch': Breed(
        1.04,
        1.06,
        1.04,
        1.08,
        0.73,
        1,
        1.08,
        'alert',
        'plume',
        '3d302e',
        'd58036',
        'f2bc78',
        'b26223',
        'ffca58',
    ),
    'shortstack': Breed(
        0.765,
        0.59,
        1.04,
        1.23,
        0.79,
        1.06,
        0.95,
        'wide',
        'bob',
        'de762d',
        'a04623',
        'fff0c8',
        '635440',
        'f4aa33',
    ),
    'snooze': Breed(
        0.88,
        0.685,
        1.18,
        1.32,
        0.849,
        1.03,
        1.07,
        'hound',
        'flag',
        '743619',
        'be693a',
        'ffebc7',
        '757548',
        'fed28a',
    ),
    'patch': Breed(
        0.99,
        1.14,
        0.965,
        1.115,
        0.71,
        0.98,
        0.96,
        'fold',
        'whip',
        'fff1d6',
        '31252c',
        'fff5e3',
        '477675',
        'f5db9d',
    ),
    'kite': Breed(
        0.76,
        1.0,
        1.04,
        0.945,
        0.813,
        1.07,
        0.83,
        'fox',
        'curl',
        'cb5825',
        '853519',
        'ffdfaa',
        '303048',
        'f7bd61',
    ),
    'needle': Breed(
        1.05,
        1.46,
        0.81,
        1.23,
        0.676,
        0.87,
        1.86,
        'rose',
        'whip',
        '626778',
        '343a4b',
        'ffe1ad',
        'a65a25',
        'fac458',
    ),
    'ballast': Breed(
        1.21,
        0.97,
        1.30,
        1.09,
        0.81,
        1.21,
        1.04,
        'flop',
        'brush',
        '5a342c',
        '34242a',
        '925538',
        '394f52',
        'd6ac74',
    ),
    'whiteout': Breed(
        1.01,
        1,
        1.1,
        1.02,
        0.745,
        1.04,
        1.01,
        'alert',
        'curl',
        '474759',
        '6c7484',
        'fff4db',
        'c85932',
        'cad2d4',
    ),
    'vector': Breed(
        0.945,
        1.01,
        0.99,
        1.04,
        0.697,
        0.98,
        1.02,
        'tip',
        'plume',
        '302833',
        '68403c',
        'fff2d6',
        '28433f',
        'f9bd56',
    ),
    'bulkhead': Breed(
        0.842,
        0.765,
        1.41,
        0.927,
        0.915,
        1.22,
        0.57,
        'rose',
        'bob',
        'a65a37',
        '683824',
        'f6dab7',
        '843428',
        'd7ac73',
    ),
    'morrow': Breed(
        0.87,
        0.984,
        1.12,
        1.115,
        0.755,
        1.02,
        0.93,
        'lance',
        'brush',
        '7b7980',
        '262431',
        'e8ab77',
        '34463c',
        'bc9151',
    ),
}
ink = '241f29'
brass = 'edaf50'
origin = Vector((0, 0.318, 0.64))


def tint(hexcode):
    return tuple(int(hexcode[i : i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)


def mix(a, b, t):
    t = max(0, min(1, t))
    return ''.join(
        f'{round(x + (y - x) * t):02x}' for x, y in zip(bytes.fromhex(a), bytes.fromhex(b))
    )


def mottling(p, frequency):
    x, y, z = p * frequency
    return sin(x + cos(y * 0.71)) + cos(y + 0.71 * sin(z)) + sin(z + 1.6 * cos(x))


def spot_distance(point):
    # Round Dalmatian markings on the two flanks, with a different placement
    # on the far side. Continue over the breast, back, stockings and tail.
    x, y, z = point
    u = abs(x)
    if y < -0.368:
        return min(
            hypot(x - 0.024, y + 0.463, z - 0.44) - 0.026,
            hypot(x + 0.009, y + 0.699, z - 0.419) - 0.016,
        )
    if x < 0:
        y += 0.024
        z += 0.019 * sin(31 * y)
    return min(
        hypot(u - cx, y - cy, z - cz) - radius
        for cx, cy, cz, radius in [
            (0.125, -0.251, 0.510, 0.036),
            (0.157, -0.188, 0.415, 0.041),
            (0.128, -0.276, 0.372, 0.027),
            (0.096, -0.110, 0.531, 0.024),
            (0.032, -0.177, 0.582, 0.034),
            (0.131, -0.153, 0.296, 0.019),
            (0.083, -0.274, 0.166, 0.026),
            (0.154, 0.198, 0.476, 0.039),
            (0.146, 0.155, 0.345, 0.023),
            (0.106, 0.266, 0.386, 0.029),
            (0.123, 0.18, 0.165, 0.02),
            (0.04, 0.318, 0.324, 0.034),
            (0.093, 0.285, 0.554, 0.022),
            (0.041, 0.225, 0.636, 0.024),
        ]
    )


def refine_spots(mesh):
    # The body decimator leaves long triangles on flat muscles. Split edges
    # only along the pigment boundary before sampling the final skin weights.
    import bmesh

    clay = bmesh.new()
    clay.from_mesh(mesh)
    for _ in range(2):
        distances = {v: spot_distance(v.co) for v in clay.verts}
        edges = [
            edge
            for edge in clay.edges
            if edge.calc_length() > 0.0105
            and min(abs(distances[v]) for v in edge.verts) < edge.calc_length() * 0.56
        ]
        bmesh.ops.subdivide_edges(clay, edges=edges, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(clay, faces=list(clay.faces))
    clay.to_mesh(mesh)
    clay.free()
    mesh.update()


def pigment(name, b, point, face=False):
    x, y, z = point
    u = abs(x)
    coat, mark, pale = b.coat, b.marking, b.bib
    if name == 'patch':
        # Asymmetric spots wrap around the final surface, including the legs.
        if face and ((u - 0.09) / 0.078) ** 2 + ((z - 0.035) / 0.068) ** 2 < 1 and y > 0.055:
            return coat
        if face and y > 0.12:
            spot = ((u - 0.074) / 0.017) ** 2 + ((y - 0.223) / 0.028) ** 2
            return mark if spot < 1 and z > -0.065 else coat
        if face:
            return mix(coat, mark, (mottling(point, 59) - 1.11) * 4)
        return mix(coat, mark, 0.5 - spot_distance(point) * 165)
    if face:
        muzzle = y > 0.166 or (z < -0.054 and y > 0.018)
        blaze = u < 0.021 + 0.042 * max(0, 1 - z * 12) and y > -0.047
        brow = ((u - 0.09) / 0.048) ** 2 + ((z - 0.085) / 0.023) ** 2 < 1
        if name == 'voss':
            return mark if brow or z < -0.006 - 0.13 * (0.167 - y) or y > 0.158 else coat
        if name == 'latch':
            if y > 0.17 or (y > 0.102 and z < -0.045):
                return 'd1a475' if z < -0.036 else '67433a'
            mask = 0.077 - 0.43 * u
            return coat if abs(z - mask) < 0.029 or (u < 0.035 and z < 0.07) else mark

        if name == 'morrow':
            if y > 0.16 or z < -0.045:
                return 'e3b887' if y > 0.14 else 'c77e3e'
            if y > 0.02 and u > 0.022 and abs(z - 0.018 - u * 0.2) < 0.046:
                return mark
            return mix('908d96', mark, (mottling(point, 177) - 1.36) * 0.66)
        if name in ('snooze', 'bulkhead'):
            if muzzle or blaze:
                return pale
            if name == 'bulkhead' and sin(90 * x + 30 * z) > 0.65:
                return mark
            return mark if y > 0.021 else coat
        if name == 'whiteout':
            if u > 0.14 and z < 0.015 and y > -0.128:
                return pale
            return (
                pale
                if muzzle
                or (y > 0.075 and z < 0.12 - u * 0.33 and u > max(0.013, z * 0.48))
                or (z < -0.035 and y > -0.132 + 0.026 * sin(54 * z))
                else coat
            )
        if name == 'vector' and ((u > 0.13 and z > -0.143 and y < 0.078) or y < -0.079):
            return coat
        if name == 'shortstack' and u > 0.159 and y < 0.07:
            return pale if z < -0.013 else coat
        if name == 'vector' and z < -0.042 - y * 0.07:
            return pale
        if name in ('shortstack', 'vector'):
            return pale if muzzle or blaze or z < -0.056 else coat
        if name == 'kite':
            return pale if muzzle or brow or z < -0.018 + y * 0.08 else coat
        if name == 'needle':
            return pale if z < -0.018 - 0.08 * (0.157 - y) else coat

        if name == 'ballast':
            return (
                mix(coat, '834733', 0.31 + 0.17 * mottling(point, 47)) if not muzzle else '794434'
            )
        if name in ('corkscrew', 'fetch'):
            return mix(
                coat,
                pale,
                (0.27 if muzzle else 0.12) if name == 'fetch' else 0.79 if muzzle else 0.45 + z * 2,
            )
        return pale if z < -0.032 - 0.22 * (0.157 - y) else coat
    if name == 'fetch':
        return mix(coat, pale, min(0.66, max(0, 0.52 - z) * 2.1) + 0.082 * mottling(point, 33))
    if name == 'corkscrew':
        return mix(coat, pale, 0.47 + 0.13 * mottling(point, 64))
    if name == 'whiteout' and y < -0.151 and z > 0.636:
        return pale if y > -0.391 else coat
    tail = y < -0.355
    if name == 'voss':
        points = y > 0.276 and 0.263 < z < 0.391 - 1.8 * (u - 0.068) ** 2 and u > 0.022
        socks = z < (0.214 if y > 0 else 0.161) - 0.5 * (u - 0.045)
        return mark if socks or points else coat
    if name == 'kite':
        if y < -0.357 or (y < -0.14 and z > 0.608):
            return pale if y > -0.287 or z > 0.786 else coat
        throat = y > 0.232 + 0.32 * (z - 0.374) and u < 0.128
        underside = z < 0.35 - 0.60 * u + 0.04 * cos(15 * y)
        return pale if throat or underside or z < 0.172 else coat
    if name == 'snooze':
        if tail:
            return pale if z > 0.646 else mark
        return pale if y > 0.208 or z < 0.254 else '3b282d' if y < 0.105 and z > 0.37 else mark
    if name == 'latch' and y < -0.37:
        return coat if y < -0.67 or z > 0.68 + y * 0.68 else mark
    if name in ('latch', 'morrow'):
        if z < 0.228 or y > 0.255:
            return pale if z < 0.115 or y > 0.299 else ('c17a41' if name == 'morrow' else mark)
        if name == 'morrow':
            return mix(coat, mark, (mottling(point, 112) - 0.25) * 0.46)
        return coat if z > 0.36 - 0.2 * y else mark
    if name == 'bulkhead':
        if z < 0.18 or y > 0.24:
            return pale
        return mix(coat, mark, 0.37 * mottling(point, 43))
    if name == 'ballast':
        # Warm highlights follow the waves down the shoulder and haunch.
        ridge = sin(87 * y + 2.6 * sin(z * 27 + x * 13) + 3 * x)
        return mix(coat, '804636', 0.16 + 0.12 * ridge + 0.14 * mottling(point, 35))
    if name == 'needle':
        if tail:
            return coat
        throat = y > 0.29 + max(0, z - 0.48) * 0.38
        return pale if throat or z < 0.094 or (y > 0.065 and z < 0.343 and u < 0.076) else coat
    if tail:
        return pale if y < -0.62 or z > 0.696 else coat
    if name in ('vector', 'whiteout', 'shortstack'):
        if (
            y > 0.206 + 0.13 * (z - 0.295) + 0.024 * sin(z * 31)
            or z < 0.206
            or (y > 0.089 and z < 0.334)
        ):
            return pale
        return coat if z > 0.312 + 0.016 * sin(67 * y) else pale
    return pale if z < 0.20 or (y > 0.135 and (u < 0.093 or y > 0.238)) or z < 0.343 else coat


def tail(kind):
    curves = {
        'plume': [(-0.45, 0.407), (-0.588, 0.296), (-0.762, 0.336)],
        'brush': [(-0.452, 0.39), (-0.572, 0.272), (-0.72, 0.26)],
        'curl': [(-0.428, 0.555), (-0.397, 0.701), (-0.214, 0.694)],
        'flag': [(-0.441, 0.507), (-0.535, 0.615), (-0.565, 0.753)],
        'whip': [(-0.475, 0.40), (-0.644, 0.31), (-0.81, 0.247)],
        'bob': [(-0.375, 0.49), (-0.410, 0.504), (-0.443, 0.506)],
        'pom': [(-0.415, 0.55), (-0.479, 0.669), (-0.49, 0.786)],
    }
    sizes = {
        'curl': [36, 43, 51, 58, 66, 73, 71, 62, 47, 5],
        'flag': [28, 33, 31, 29, 25, 24, 21, 19, 15, 4],
        'whip': [28, 29, 26, 23, 19, 16, 14, 12, 10, 3],
        'bob': [38, 39, 39, 37, 35, 32, 28, 23, 16, 3],
        'pom': [27, 26, 21, 18, 19, 28, 55, 67, 50, 5],
    }
    path = [Vector((0, -0.314, 0.46))] + [Vector((0, y, z)) for y, z in curves[kind]]
    return path, [r / 1000 for r in sizes.get(kind, [36, 43, 49, 57, 64, 70, 66, 54, 34, 4])]


def short_tail(name):
    # Four spine stations in the sagittal plane, then the ten sweep radii (mm).
    # Lift the set of the tail with the croup. The tip follows its own arc.
    spine, widths = {
        'voss': (
            [(-314, 475), (-361, 498), (-389, 526), (-405, 557)],
            [31, 33, 32, 29, 27, 24, 21, 17, 12, 4],
        ),
        'needle': (
            [(-309, 455), (-483, 263), (-631, 104), (-823, 152)],
            [31, 27, 22, 18, 15, 13, 12, 11, 9, 4],
        ),
        'patch': (
            [(-314, 483), (-477, 425), (-669, 408), (-845, 469)],
            [31, 29, 25, 22, 20, 17, 15, 13, 10, 4],
        ),
        'morrow': (
            [(-312, 467), (-450, 366), (-552, 233), (-673, 209)],
            [35, 39, 43, 48, 51, 53, 49, 42, 30, 7],
        ),
        'snooze': (
            [(-315, 457), (-467, 505), (-565, 631), (-567, 792)],
            [32, 32, 31, 28, 27, 24, 22, 19, 16, 5],
        ),
        'bulkhead': (
            [(-318, 478), (-394, 472), (-416, 422), (-401, 389)],
            [34, 39, 38, 35, 33, 30, 28, 23, 16, 6],
        ),
        'kite': (
            [(-301, 486), (-448, 672), (-292, 785), (-221, 631)],
            [42, 49, 56, 61, 66, 72, 70, 59, 37, 6],
        ),
    }[name]
    return [Vector((0, y / 1000, z / 1000)) for y, z in spine], [r / 1000 for r in widths]


def pinna(body, joint, s, point, name, b):
    # Concave upright shells, a folded rose ear, or a pendant leather.
    color = b.marking if name in ('patch', 'snooze', 'ballast', 'fetch') else b.coat
    if name == 'latch':
        color = 'ba6b37'
    if b.ear == 'tip':
        # The collie's ears bend at different heights. Carry the thickness
        # around each fold instead of stretching the tip of an upright ear.
        high = s > 0
        body.sweep(
            [
                (point((s * x, y, z if high else z * 0.91)), w * b.head, d * b.head, shade, joint)
                for x, y, z, w, d, shade in [
                    (0.117, -0.045, 0.071, 0.068, 0.036, color),
                    (0.151, -0.046, 0.135, 0.094, 0.047, color),
                    (
                        0.182,
                        -0.045,
                        0.203,
                        0.097,
                        0.048,
                        lambda u, v: '995642' if v > 0.6 else color,
                    ),
                    (
                        0.211,
                        -0.035,
                        0.262,
                        0.083,
                        0.041,
                        lambda u, v: '81483c' if v > 0.6 else color,
                    ),
                    (0.239, -0.008, 0.291, 0.069, 0.033, '44343a'),
                    (0.27, 0.036, 0.287, 0.061, 0.024, '4c383c'),
                    (0.306, 0.067, 0.259, 0.05, 0.022, '47343c'),
                    (0.333, 0.082, 0.217 if high else 0.188, 0.032, 0.019, '392e37'),
                    (0.36, 0.093, 0.193 if high else 0.137, 0.005, 0.005, color),
                ]
            ],
            22,
        )
        return
    if b.ear in ('lance', 'alert', 'wide', 'fox'):
        rise, spread, base = {
            'lance': (0.355, 0.117, 0.076),
            'alert': (0.334, 0.073, 0.095),
            'wide': (0.272, 0.128, 0.123),
            'fox': (0.267, 0.089, 0.096),
        }[b.ear]
        if name == 'morrow':
            rise, spread, base = 0.222, 0.079, 0.076
        if name == 'whiteout':
            rise, spread, base = 0.285, 0.09, 0.092
        rows = []
        for i in range(16):
            t = i / 15
            row = []
            w = base * (1 - t**1.72) ** 0.78 + 0.002
            for j in range(24):
                a = j * pi / 12
                u, v = cos(a), sin(a)
                x = 0.124 + spread * t + w * u + (0.036 if name == 'voss' else 0)
                y = -0.046 + 0.044 * t + 0.56 * w * v - 0.035 * u * (1 - t)
                z = 0.059 + rise * t
                if name == 'voss':
                    y += 0.062 * (1 - t)
                if name == 'latch' and s == 1 and u > 0:
                    x -= 0.027 * max(0, 1 - abs(t - 0.6) * 12) * u
                inner = v > 0.59 and 0.10 < t < 0.89
                if inner:
                    y -= 0.24 * w * (1 - u * u)
                shade = (
                    ('ad5746' if name in ('latch', 'voss', 'morrow') else 'f2a574')
                    if inner
                    else color
                )
                if inner and name == 'whiteout':
                    shade = 'e4b7a0'
                if name in ('voss', 'morrow', 'latch') and inner:
                    shade = 'dc7d43' if name == 'voss' else 'eda95e'
                if inner and t < 0.36:
                    shade = mix(shade, ink, 0.4)
                row.append((point((s * x, y, z)), shade))
            rows.append(row if s > 0 else row[::-1])
        body.surface(joint, rows)
        return
    if b.ear == 'curls':
        # One continuous pendant per ear. Offset rows of ringlets spiral
        # around a pear-shaped core with deeper shading at each parting.
        rows = []
        for i in range(33):
            t = i / 32
            phi = (t - 0.5) * 3.11
            row = []
            for j in range(40):
                a = 2 * pi * j / 40
                u = 6 * a + 1.6 * sin(phi * 3)
                v = phi * 12 + 1.4 * sin(3 * a + phi * 2)
                curl = (cos(u) + cos(v) + 0.54 * cos(u + v)) * 0.4
                wave = 1 + 0.145 * curl * cos(phi)
                r = (0.165 - 0.046 * sin(phi)) * cos(phi) * wave
                x = 0.227 + r * cos(a) * 0.87 - 0.038 * sin(phi)
                y = -0.024 + r * sin(a)
                z = -0.092 + 0.242 * sin(phi) * wave
                shade = mix(b.coat, b.bib, 0.44 + 0.21 * sin(phi) + 0.44 * curl)
                row.append((point((s * x, y, z)), shade))
            rows.append(row if s > 0 else row[::-1])
        body.surface(joint, rows)
        return
    length, width = {
        'hound': (0.461, 0.117),
        'fold': (0.257, 0.103),
        'rose': (0.107, 0.061),
        'flop': (0.309, 0.113),
    }[b.ear]
    if name == 'needle':
        body.sweep(
            [
                (point((s * x, y, z)), w * b.head, d * b.head, col, joint)
                for x, y, z, w, d, col in [
                    (0.098, -0.043, 0.114, 0.044, 0.042, b.coat),
                    (0.136, -0.024, 0.203, 0.065, 0.048, 'aa6b5c'),
                    (0.185, -0.007, 0.243, 0.069, 0.021, b.coat),
                    (0.262, 0.008, 0.213, 0.06, 0.019, b.coat),
                    (0.322, 0.026, 0.155, 0.039, 0.015, b.coat),
                    (0.366, 0.046, 0.097, 0.005, 0.004, b.coat),
                ]
            ],
            16,
            (0, 1, 0),
        )
        return
    if name == 'patch':
        color = '413035' if s > 0 else b.coat
    if name == 'ballast':
        # The heavy ear lies behind the cheek. The feathering over its
        # outer surface carries the visible silhouette when the head turns.
        color = b.coat
        length, width = 0.254, 0.082
    # Roll the outer lip around the skull. All cross sections share a single skin.
    stations = [
        (0.101, -0.019, 0.089, 0.056, 0.046),
        (0.15, -0.026, 0.129, 0.072, 0.054),
        (0.192, -0.027, 0.114, 0.085, 0.043),
        (0.207, -0.028, 0.079, 0.089, 0.037),
    ]
    for i in range(1, 11):
        t = i / 10
        end = (1 - t**3.8) ** 0.58 + 0.03
        x = 0.206 - 0.019 * t + 0.014 * sin(t * 5)
        if name == 'patch':
            x += 0.051 * t
        if b.ear == 'rose':
            x += 0.065 * t
        y = -0.024 + (-0.066 if name == 'ballast' else 0.044) * t
        stations.append((x, y, 0.079 - length * t, width * end, 0.043 * end))
    body.sweep(
        [
            (point((s * x, y, z)), w * b.head, d * b.head, color, joint)
            for x, y, z, w, d in stations
        ],
        22,
        (0, 1, 0),
    )
    if name == 'patch':
        for i in range(3):
            t = 0.21 + i * 0.27
            x = 0.206 + 0.032 * t + 0.014 * sin(t * 5)
            body.form(
                joint,
                '18131b',
                point(
                    (s * (x + 0.036), -0.023 + t * 0.05 + 0.037 * sin(11 * t), 0.079 - length * t)
                ),
                Vector((0.012, 0.024, 0.028)) * b.head,
                sides=12,
            )


class Build(NamedTuple):
    # Sagittal landmarks before fitting to breed length and leg scale.
    loin: float
    belly: float
    brisket: float
    croup: float
    neck: float
    reach: float
    bone: float
    thigh: float


builds = {
    #                 back  waist  chest   rump  neck  reach  legs  thigh
    'needle': Build(0.644, 0.435, 0.214, 0.575, 0.181, 0.108, 0.705, 0.862),
    'voss': Build(0.59, 0.38, 0.217, 0.562, 0.163, 0.033, 0.86, 0.993),
    'latch': Build(0.559, 0.316, 0.239, 0.504, 0.065, 0.058, 0.95, 1.04),
    'morrow': Build(0.589, 0.306, 0.221, 0.579, 0.032, 0.044, 1.034, 1.074),
    'patch': Build(0.592, 0.331, 0.239, 0.585, 0.103, 0.065, 0.852, 0.961),
    'shortstack': Build(0.569, 0.285, 0.226, 0.568, 0.033, 0.016, 1.04, 1.05),
    'snooze': Build(0.564, 0.253, 0.216, 0.562, 0.002, 0.083, 1.262, 1.05),
    'bulkhead': Build(0.627, 0.287, 0.197, 0.622, -0.035, 0.031, 1.38, 0.993),
    'fetch': Build(0.584, 0.296, 0.223, 0.564, 0.075, 0.054, 0.96, 1),
    'ballast': Build(0.638, 0.229, 0.192, 0.61, 0.073, 0.051, 1.28, 1.18),
    'corkscrew': Build(0.554, 0.389, 0.233, 0.548, 0.129, 0.008, 0.69, 0.83),
    'kite': Build(0.602, 0.333, 0.24, 0.592, 0.074, 0.012, 0.92, 1.03),
    'whiteout': Build(0.613, 0.292, 0.213, 0.588, 0.093, 0.031, 1.03, 1.01),
    'vector': Build(0.557, 0.359, 0.246, 0.541, 0.087, 0.051, 0.78, 0.95),
}


# The fused coat supplies mass. These larger locks break up its outline and
# carry the graphic light/dark planes of the portraits into the moving skin.
def feather(mesh, binding, root, bend, tip, width, color, *, axis=(1, 0, 0), depth=0.68, wave=0):
    a, b, c = map(Vector, (root, bend, tip))
    rows = []
    for i, size in enumerate((0.58, 0.94, 1, 0.81, 0.46, 0.065)):
        t = i / 5
        p = a.lerp(b, t).lerp(b.lerp(c, t), t)
        p += Vector(axis) * (wave * sin(2 * pi * t))
        shade = mix(color, ink, 0.24 * (1 - t) ** 3)
        w = width * size
        rows.append((p, w, w * depth, shade, binding(t) if callable(binding) else binding))
    mesh.sweep(rows, 7, axis)


class Coat(NamedTuple):
    # Shoulder spread, forward sweep, hanging fringe, breeches, forearm flag.
    width: float
    chest: float
    fringe: float
    thigh: float
    elbow: float


coats = {
    'ballast': Coat(0.198, 0.405, 0.165, 0.085, 0.083),
    'fetch': Coat(0.171, 0.368, 0.179, 0.072, 0.076),
    'vector': Coat(0.182, 0.39, 0.205, 0.074, 0.062),
    'whiteout': Coat(0.189, 0.387, 0.211, 0.068, 0.035),
    'latch': Coat(0.16, 0.363, 0.224, 0.047, 0.029),
    'shortstack': Coat(0.182, 0.355, 0.253, 0.056, 0),
}


def long_coat(shell, name, breed):
    coat = coats[name]
    warm = name in ('fetch', 'ballast')
    # Arc from shoulder to shoulder. A long central bib rolls back under
    # the keel, graduating to much shorter hair above the moving elbows.
    for i in range(-5, 6):
        a = i * 0.306
        x, y = sin(a) * coat.width, cos(a) * (coat.chest - 0.177)
        low = coat.fringe + (1 - cos(a)) * 0.172 + 0.018 * sin(i * 3.9)
        root = (0.53 * x, 0.19 + 0.46 * y, 0.502)
        bend = (x * 0.86, 0.169 + 0.81 * y, 0.366)
        shell.sweep(
            [
                (root, 0.066, 0.066, breed.bib, 'Chest'),
                (bend, 0.056, 0.054, breed.bib, 'Chest'),
                ((x * 0.75, 0.13 + 0.67 * y, low + 0.048), 0.039, 0.035, breed.bib, 'Chest'),
                ((x * 0.69, 0.126 + 0.65 * y, low + 0.02), 0.008, 0.008, breed.bib, 'Chest'),
            ],
            12,
        )
        feather(
            shell,
            'Chest',
            root,
            (x * 1.24, 0.19 + y * 1.24, 0.292 + 0.04 * sin(i * 2)),
            (x * 1.03, 0.102 + y * 0.84, low),
            0.055,
            breed.bib,
            axis=(cos(a), -sin(a), 0),
            wave=0.019 * sin(i * 3.5 + 1) if warm else 0,
        )

    for s, suffix in [(-1, 'L'), (1, 'R')]:
        # Leg joints use signed spread, opposite the head's ear coordinates.
        x = crew.legs[1][2] * s
        hip = 'Hip' + suffix
        for i in range(5):
            z = 0.478 - i * 0.036
            y = -0.251 + 0.009 * i
            reach = coat.thigh * (0.73 + 0.27 * sin(i * 3.6))
            color = breed.coat
            root = (x, y + 0.054, z)
            bend = (x * 1.37, y - reach, z - 0.044)
            tip = (x * 1.15, y - reach, z - 0.132 - 0.012 * sin(i * 3))
            shell.sweep(
                [
                    (root, 0.067, 0.069, color, hip),
                    ((x, y - reach * 0.37, z - 0.049), 0.059, 0.052, color, hip),
                    ((x, y - 0.47 * reach, z - 0.1), 0.023, 0.022, color, hip),
                ],
                12,
            )
            feather(shell, hip, root, bend, tip, 0.051, color, wave=0.008 * s if warm else 0)
            if name in ('ballast', 'vector', 'fetch'):
                feather(
                    shell,
                    hip,
                    (x * 1.34, y + 0.079, z),
                    (x * 2.25, y - 0.003, z - 0.042),
                    (x * 1.74, y - reach * 0.72, z - 0.132 - 0.012 * sin(i * 3)),
                    0.044,
                    color,
                    axis=(0, 1, 0),
                )
        if coat.elbow:
            x = crew.legs[0][2] * s
            for i in range(3):
                y, z = 0.151 + 0.011 * i, 0.265 - i * 0.032
                color = breed.coat
                feather(
                    shell,
                    'Elbow' + suffix,
                    (x, y, z),
                    (x * 1.08, y - 0.05, z - 0.034),
                    (x, y - 0.021 - coat.elbow * (1 - i * 0.27), z - 0.105 + 0.014 * i),
                    0.037 - i * 0.006,
                    color,
                )
        # Roll the neck coat back over the shoulders, stopping above the vest pocket.
        for i in range(4):
            h = 0.645 - 0.032 * i
            x = s * (0.041 + i * 0.033)
            color = breed.coat
            feather(
                shell,
                'Chest',
                (x * 0.7, 0.215, h - 0.054),
                (x * 1.19, 0.149, h + 0.047),
                (x * 1.14, 0.081 + 0.028 * sin(i * 4), h - 0.029 - 0.022 * i),
                0.048,
                color,
            )


def tail_fringe(shell, name, breed, path):
    # Vary the fan independently from the spine of the tail. Blend across the
    # two bends like the core so that the fringe folds with it when seated.
    def binding(u):
        t = min(2, max(0, u - 0.5))
        k = min(1, int(t))
        return [('Tail' + str(k), 1 - t + k), ('Tail' + str(k + 1), t - k)]

    def station(u):
        k = min(2, int(u))
        return path[k].lerp(path[k + 1], u - k)

    fall = {'fetch': 0.119, 'ballast': 0.103, 'vector': 0.088, 'latch': 0.072}[name]
    for i in range(8):
        u = 0.16 + 0.275 * i
        # The longest hair grows halfway along the tail. Shorten it
        # gradually to follow the upturned tip, even on a wagging plume.
        reach = fall * (0.91 + 0.10 * cos(4 * i)) * sin(pi * (u + 0.33) / 3) ** 0.78
        for s in (-1, 1):
            root = station(u) + Vector((s * 0.019, 0, 0))
            bend = station(u + 0.4) + Vector((s * 0.048, 0, -0.98 * reach))
            tip = station(u + 0.81) + Vector((s * 0.014, 0, -reach))
            feather(
                shell,
                lambda t, u=u: binding(u + 0.81 * t),
                root,
                bend,
                tip,
                0.046 - 0.011 * (u / 2.1) ** 3,
                breed.coat,
            )


class ShortCoat(NamedTuple):
    # Half spans at the fore and hind paws. Bow only affects the upper forearm.
    stance: tuple[float, float]
    bow: float
    nape: float
    withers: float
    chest: float
    breast: float
    # Shift the lowest rib back from the shoulder station, in metres.
    keel_offset: float


short_coats = {
    #                        stance      bow    nape   high   width   front   keel
    'needle': ShortCoat((0.078, 0.091), 0, 0.084, 0.628, 0.132, 0.321, -0.058),
    'voss': ShortCoat((0.097, 0.082), 0, 0.099, 0.644, 0.156, 0.366, -0.031),
    'patch': ShortCoat((0.098, 0.089), 0, 0.106, 0.615, 0.15, 0.349, -0.046),
    'kite': ShortCoat((0.091, 0.086), 0, 0.137, 0.63, 0.153, 0.356, -0.021),
    'morrow': ShortCoat((0.105, 0.091), 0.007, 0.133, 0.621, 0.165, 0.371, -0.025),
    'snooze': ShortCoat((0.096, 0.088), 0.03, 0.13, 0.597, 0.158, 0.374, -0.038),
    'bulkhead': ShortCoat((0.127, 0.074), 0.021, 0.152, 0.595, 0.183, 0.373, 0.006),
}


def short_ribs(profile, shape):
    """Sweep from the croup over the lumbar arch into the withers.
    The lower line can lead or trail the shoulder independently of the back.
    Keep the vest landmarks at the same stations on all the rib cages.
    """
    top, hip, tuck, floor = profile.loin, profile.croup, profile.belly, profile.brisket
    rear = shape.stance[1] + 0.043
    flank = rear * 0.89 - (tuck - 0.31) * 0.28
    high, chest, front = shape.withers, shape.chest, shape.breast
    rise = high - top
    drop = tuck - floor
    k = shape.keel_offset
    return [
        (-0.351, 0.02, hip - 0.103, 0.409),
        (-0.336, rear * 0.58, hip - 0.063, 0.36),
        (-0.294, rear * 0.88, hip - 0.021, 0.324),
        (-0.241, rear, hip, 0.314),
        (-0.189, rear * 0.95, hip + (top - hip) * 0.51, 0.312 + (tuck - 0.312) * 0.57),
        (-0.132, flank, top - 0.006, tuck),
        (-0.087, flank * 0.94, top, tuck - drop * 0.066),
        (-0.036, flank * 0.76 + chest * 0.24, top + rise * 0.04, tuck - drop * 0.32),
        (0.024, flank * 0.44 + chest * 0.56, top + rise * 0.22, floor + drop * (0.35 + k * 2.8)),
        (0.078, chest * 0.938, top + rise * 0.56, floor + drop * (0.122 + k * 1.9)),
        (0.134, chest, top + rise * 0.91, floor + drop * max(0, 0.037 + k)),
        (0.178, chest, high, floor + drop * abs(k) * 0.8),
        (0.226, chest * 0.943, high - 0.023, floor + 0.016 - k * 0.42),
        (front - 0.079, chest * 0.792, high - 0.054, floor + 0.048 - k * 0.4),
        (front - 0.026, chest * 0.49, 0.508, floor + 0.105),
        (front, 0.022, 0.436, floor + 0.17),
    ]


def short_muscles(shell, name, breed, shape):
    # Fuse the deltoid and the sweeping outer thigh into the coat before
    # painting it. The shoulder cap moves with the arm, clear of the vest.
    front, rear = shape.stance
    for s, side in ((1, 'L'), (-1, 'R')):
        arm = 'Shoulder' + side
        w = shape.chest * 0.48
        shell.sweep(
            [
                (
                    (s * front * 0.68, 0.153, shape.withers - 0.045),
                    w * 0.47,
                    0.055,
                    breed.coat,
                    arm,
                ),
                ((s * front, 0.192, 0.49), w * 0.92, 0.092, breed.coat, arm),
                ((s * front * 1.065, 0.208, 0.425), w, 0.105, breed.coat, arm),
                ((s * (front + shape.bow * 0.64), 0.182, 0.344), w * 0.85, 0.082, breed.coat, arm),
                ((s * (front + shape.bow), 0.15, 0.269), w * 0.44, 0.042, breed.coat, arm),
            ],
            18,
        )
        hip = 'Hip' + side
        width = 0.078 * builds[name].thigh
        shell.sweep(
            [
                (
                    (s * rear * 0.64, -0.213, builds[name].croup - 0.025),
                    width * 0.54,
                    0.064,
                    breed.coat,
                    hip,
                ),
                ((s * rear, -0.218, 0.482), width * 0.9, 0.099, breed.coat, hip),
                ((s * rear, -0.22, 0.411), width * 1.055, 0.125, breed.coat, hip),
                ((s * rear, -0.19, 0.349), width * 0.975, 0.107, breed.coat, hip),
                ((s * rear, -0.139, 0.267), width * 0.59, 0.064, breed.coat, hip),
            ],
            18,
        )
        if name in ('bulkhead', 'snooze'):
            # Soft dewlap folds under the jaw, ending in the forechest.
            y = 0.334 if name == 'bulkhead' else 0.363
            shell.sweep(
                [
                    ((s * 0.058, y, 0.555), 0.045, 0.049, breed.bib, 'Chest'),
                    ((s * 0.067, y + 0.013, 0.487), 0.049, 0.063, breed.bib, 'Chest'),
                    ((s * 0.052, y, 0.409), 0.043, 0.066, breed.bib, 'Chest'),
                    ((s * 0.038, 0.328, 0.343), 0.032, 0.046, breed.bib, 'Chest'),
                    ((s * 0.02, 0.285, 0.315), 0.02, 0.018, breed.bib, 'Chest'),
                ],
                16,
            )


def torso(body, shell, name, breed, path_tail):
    profile = builds[name]
    top, tuck, floor = profile.loin, profile.belly, profile.brisket
    # Cross sections are vertical, independent of the slope of the topline.
    # This keeps the sternum below the elbows and the tuck behind the last rib.
    shape = short_coats.get(name)
    if shape:
        ribs = short_ribs(profile, shape)
    else:
        waist = 0.121 - (tuck - 0.29) * 0.29
        hip = profile.croup
        ribs = [
            (-0.349, 0.018, 0.463, 0.414),
            (-0.326, 0.083, hip - 0.054, 0.365),
            (-0.278, 0.121, hip - 0.017, 0.332),
            (-0.221, 0.133, hip, 0.319),
            (-0.17, 0.119, hip * 0.53 + top * 0.47, 0.323 + (tuck - 0.32) * 0.76),
            (-0.122, waist, top - 0.009, tuck),
            (-0.077, waist * 0.97, top, tuck - 0.006),
            (-0.03, waist + 0.011, top - 0.005, tuck * 0.79 + floor * 0.21),
            (0.024, 0.125, top * 0.66 + 0.196, tuck * 0.48 + floor * 0.52),
            (0.077, 0.142, top * 0.36 + 0.38, tuck * 0.18 + floor * 0.82),
            (0.139, 0.151, 0.612, floor + 0.008),
            (0.179, 0.151, 0.619, floor),
            (0.221, 0.138, 0.598, floor + 0.013),
            (0.27, 0.119, 0.559, floor + 0.048),
            (0.309, 0.079, 0.519, floor + 0.106),
            (0.331, 0.028, 0.463, floor + 0.177),
        ]
    rows = []
    for y, width, high, low in ribs:
        row = []
        for i in range(32):
            a = pi * i / 16
            v = -sin(a)
            x = width * cos(a) * (1 + 0.12 * v)
            z = (high + low + (high - low) * v) * 0.5
            row.append((Vector((x, y, z)), breed.coat))
        rows.append(row)
    shell.surface(lambda i: 'Seat' if i < 5 else 'Spine' if i < 9 else 'Chest', rows)

    # Reach from the withers to just inside the occiput. A racing dog's
    # nape stays narrow and clear of the ear, the heavy coats flare at the bib.
    lift, reach = profile.neck, profile.reach
    radius = shape.nape if shape else 0.102 if name == 'corkscrew' else 0.129
    path = [
        (0.155, 0.403, 0.135, 0.141, 'Chest'),
        (0.198, 0.488, 0.144, 0.146, 'Chest'),
        (
            0.226 + 0.19 * reach,
            0.532 + 0.24 * lift,
            radius + 0.029,
            radius + 0.032,
            'Chest',
        ),
        (0.252 + 0.55 * reach, 0.563 + 0.55 * lift, radius, radius, 'Chest'),
        (
            0.286 + 0.89 * reach,
            0.6 + 0.91 * lift,
            radius * 0.92,
            radius * 0.94,
            [('Chest', 0.64), ('Head', 0.36)],
        ),
        (0.32 + reach, 0.649 + lift, radius * 0.74, radius * 0.72, 'Head'),
    ]
    shell.sweep([(Vector((0, y, z)), w, d, breed.bib, bone) for y, z, w, d, bone in path], 24)
    if name in coats:
        long_coat(shell, name, breed)
        if name not in ('whiteout', 'shortstack'):
            tail_fringe(shell, name, breed, path_tail)
    elif shape:
        short_muscles(shell, name, breed, shape)
    if name == 'corkscrew':
        # The clipped coat leaves a rounded jacket and cuffs above the feet.
        for points, labels, spread in crew.legs:
            for s, side in [(-1, 'L'), (1, 'R')]:
                shell.form(
                    labels[2] + side,
                    breed.coat,
                    (s * spread, *points[2]),
                    (0.068, 0.055 if labels[2] == 'Hock' else 0.071, 0.062),
                    sides=18,
                )
        for i in range(12):
            a = i * pi / 6
            shell.form(
                'Chest',
                breed.coat,
                (0.116 * cos(a), 0.177, 0.412 + 0.142 * sin(a)),
                (0.091, 0.173, 0.095),
                sides=16,
            )

    # Leave the racing and patrol silhouettes clear. Equip working dogs
    # with a close vest patterned on their own rib sections, behind the shoulder.
    if name in (
        'patch',
        'fetch',
        'ballast',
        'vector',
        'whiteout',
        'morrow',
        'bulkhead',
        'shortstack',
    ):
        vest = []
        # Roll the rear hem around a narrow strip of piping. Pull the
        # armhole back at elbow height so it clears the moving foreleg.
        for i, inset, color in [
            (6, True, ink),
            (6, False, ink),
            (6.14, False, ink),
            (6.18, False, breed.trim),
            (6.34, False, breed.trim),
            (6.38, False, breed.uniform),
            (7, False, breed.uniform),
            (8, False, breed.uniform),
            (9, False, breed.uniform),
            (10, False, breed.uniform),
            (10.12, False, ink),
            (10.26, False, ink),
            (10.26, True, ink),
        ]:
            row = []
            for j in range(40):
                a = pi * j / 20
                v = -sin(a)
                cut = max(0, i - 8) * (1 - v) * 0.39
                at = i - cut
                k = int(at)
                y, width, high, low = (
                    lo + (hi - lo) * (at - k) for lo, hi in zip(ribs[k], ribs[k + 1])
                )
                x = (width * (1 + 0.12 * v) + (-0.012 if inset else 0.009)) * cos(a)
                z = (high + low) / 2 + ((high - low) / 2 + (-0.014 if inset else 0.009)) * v
                row.append((Vector((x, y, z)), color))
            vest.append(row)
        body.surface('Chest', vest)
        if name in ('fetch', 'patch', 'ballast'):
            for s in (-1, 1):
                # Sew the rescue kit onto the side panel, clear of the elbow.
                x = 0.156 * s
                body.form(
                    'Chest',
                    ink,
                    (x, 0.028, 0.474),
                    (0.023, 0.077, 0.064),
                    shape=0.42,
                    sides=16,
                )
                body.form(
                    'Chest',
                    breed.uniform,
                    (x * 1.04, 0.028, 0.474),
                    (0.022, 0.073, 0.059),
                    shape=0.43,
                    sides=16,
                )
                if name == 'patch':
                    for d, h in ((0.036, 0.011), (0.011, 0.036)):
                        body.form(
                            'Chest',
                            'fff8dd',
                            (s * 0.184, 0.028, 0.474),
                            (0.004, d, h),
                            shape=0.3,
                        )
                elif name == 'fetch':
                    for z in (0.455, 0.477, 0.499):
                        body.form(
                            'Chest',
                            breed.trim,
                            (s * 0.185, 0.028, z),
                            (0.004, 0.045, 0.004),
                            shape=0.44,
                        )
                else:
                    body.form(
                        'Chest',
                        breed.trim,
                        (s * 0.184, 0.028, 0.477),
                        (0.008, 0.045, 0.021),
                        shape=0.48,
                    )
                    body.form(
                        'Chest',
                        ink,
                        (s * 0.19, 0.028, 0.477),
                        (0.006, 0.032, 0.011),
                        shape=0.45,
                    )
    center = Vector((0, 0.25 + 0.54 * reach, 0.556 + 0.52 * lift))
    rotation = Euler((radians(-30), 0, 0)).to_matrix()
    uniform_collar(body, center, rotation, name, breed, (radius + 0.017) / 0.154)


def uniform_collar(body, center, rotation, name, b, collar_scale):
    """Pattern the neckline around the sloped chest, including the lining and turned edge."""
    officer = name in ('voss', 'latch', 'kite', 'needle')
    high = name in ('morrow', 'vector', 'fetch', 'whiteout', 'patch')
    fabric = {
        'latch': 'da8729',
        'shortstack': '8e805e',
        'needle': 'ec8e25',
        'whiteout': '8490a2',
        'patch': '65796d',
        'fetch': '386055',
        'bulkhead': '883627',
        'vector': '213733',
        'voss': '343148',
    }.get(name, b.uniform)
    facing = b.trim if officer else mix(fabric, 'fff5d6', 0.36)
    # The open front dips below the muzzle while the points flare at the sides.
    rows = []
    for h, r, color in [
        (-0.042, 0.12, ink),
        (-0.042, 0.149, ink),
        (-0.036, 0.154, ink),
        (-0.033, 0.155, fabric),
        (0.019, 0.156, fabric),
        (0.024, 0.157, facing),
        (0.032, 0.157, facing),
        (0.034, 0.155, ink),
        (0.034, 0.147, ink),
        (0.027, 0.144, ink),
        (-0.008, 0.114, ink),
    ]:
        row = []
        for i in range(64):
            a = pi * i / 32
            front = max(0, sin(a))
            edge = max(0, (h + 0.042) / 0.076)
            taper = 1 - front**8 if high else 1 - front**40 if officer else 1 - front**4
            height = h + edge * (
                (0.025 if high else 0.022 if officer else 0.009) * taper - 0.032 * (1 - taper)
            )
            radius = (r + edge * taper * (0.022 if high else 0.006)) * collar_scale
            pos = Vector((cos(a) * radius, sin(a) * radius * 1.04, height))
            row.append((center + rotation @ pos, color))
        rows.append(row)
    body.surface('Chest', rows)
    # Paired rank bars and shoulder boards sit on the standing military collars.
    if officer or name in ('patch', 'vector'):
        for s in (-1, 1):
            for i in range(3 if name == 'voss' else 2):
                a = 0.46 + 0.123 * i
                pos = (
                    center
                    + rotation @ Vector((s * 0.164 * sin(a), 0.17 * cos(a), 0.001)) * collar_scale
                )
                body.form(
                    'Chest',
                    brass if officer else 'cfa878',
                    pos,
                    (0.005, 0.005, 0.023),
                    (-32, 0, -s * degrees(a)),
                    shape=0.47,
                    sides=8,
                )
    if name in ('voss', 'latch'):
        for s in (-1, 1):
            body.form(
                'Chest',
                ink,
                (s * 0.133, 0.122, 0.545),
                (0.062, 0.071, 0.02),
                (0, s * 21, 0),
                0.44,
            )
            body.form(
                'Chest',
                brass,
                (s * 0.135, 0.122, 0.558),
                (0.06, 0.067, 0.013),
                (0, s * 21, 0),
                0.43,
            )
            body.form(
                'Chest',
                b.uniform,
                (s * 0.136, 0.121, 0.565),
                (0.047, 0.059, 0.009),
                (0, s * 21, 0),
                0.44,
            )
            body.form(
                'Chest',
                brass,
                (s * 0.13, 0.156, 0.579),
                (0.012, 0.012, 0.006),
                (0, s * 21, 0),
            )
    if name in ('corkscrew', 'shortstack', 'bulkhead', 'morrow'):
        for w, h, d, col in [
            (0.046, 0.032, 0.009, ink),
            (0.041, 0.027, 0.013, facing),
            (0.032, 0.017, 0.016, fabric),
        ]:
            body.form(
                'Chest',
                col,
                center + rotation @ Vector((0, 0.164 * collar_scale + d, -0.018)),
                (w, 0.005, h),
                (-32, 0, 0),
                0.38,
                0,
                16,
            )


def trimmings(body, face, name, b):
    # Sculpted in the same local coordinates as the skull, before breed fitting.
    def pad(
        p,
        size,
        color,
        angles=(0, 0, 0),
        shape=0.72,
        sides=14,
        joint='Head',
        fused=False,
    ):
        (face if fused else body).form(
            joint,
            color,
            origin + Vector(p) * b.head,
            Vector(size) * b.head,
            angles,
            shape,
            0,
            sides,
        )

    def line(points, r, color):
        body.sweep(
            [(origin + Vector(p) * b.head, r * b.head, r * b.head, color, 'Head') for p in points],
            10,
            (0, 0, 1),
        )

    def lock(joint, root, bend, tip, radius, color):
        # Taper a curved lock along its own tangent. Stagger the lengths
        # and bury the broad end in the coat, especially along a moving ear.
        a, c, d = Vector(root), Vector(bend), Vector(tip)
        path = []
        for i in range(7):
            t = i / 6
            center = a.lerp(c, t).lerp(c.lerp(d, t), t)
            width = radius * (1 - t**1.8) ** 0.86 + 0.002
            path.append(
                (
                    origin + center * b.head,
                    width * b.head,
                    width * b.head * 0.74,
                    color,
                    joint,
                )
            )
        (face if joint == 'Head' else body).sweep(path, 10, (0, 1, 0))

    for s, suffix in [(-1, 'L'), (1, 'R')]:

        def strand(joint, root, bend, tip, width, color, wave=0, *, outer=False, s=s):
            def local(p):
                return origin + Vector((s * p[0], p[1], p[2])) * b.head

            feather(
                face if joint == 'Head' and not outer else body,
                joint,
                local(root),
                local(bend),
                local(tip),
                width * b.head,
                color,
                axis=(0, 1, 0),
                wave=wave * b.head,
            )

        fur = b.coat if name != 'fetch' else 'eba44c'
        if name in ('ballast', 'fetch', 'vector'):
            for i in range(3):
                y = 0.073 - i * 0.058
                strand(
                    'Head',
                    (0.012, y, 0.094),
                    (0.094, y + 0.013, 0.263 + 0.022 * sin(i * 4)),
                    (0.175 + i * 0.018, y + 0.029, 0.122 + 0.041 * sin(i * 4 + s)),
                    0.051,
                    mix(fur, b.bib, 0.075 + 0.05 * cos(i * 4)),
                )
            if name != 'vector':
                for i in range(6):
                    y = -0.106 + 0.028 * i
                    z = 0.062 - 0.021 * i
                    shade = mix(fur, b.marking, 0.14 + 0.13 * sin(3 * i))
                    strand(
                        'Ear' + suffix,
                        (0.189, y, z),
                        (0.302, y - 0.049, z - 0.115),
                        (0.222 + 0.032 * sin(i * 2), y - 0.062, z - 0.243 - 0.032 * sin(i * 4)),
                        0.049,
                        shade,
                        0.017,
                    )

        if name in coats:
            # The ruff flows behind the jaw towards the shoulders. Keep the
            # pale blaze continuous down the chest and leave the eye clear.
            white = name in ('shortstack', 'whiteout', 'vector')
            mantle = 0.78 if name == 'shortstack' else 1
            base = {'latch': b.marking, 'fetch': 'f6bf66'}.get(name, b.bib if white else b.coat)
            pad((s * 0.122, -0.032, -0.072), (0.109, 0.151, 0.152), base, shape=1, fused=True)
            for i in range(7):
                x = 0.155 - 0.013 * i
                z = 0.036 - i * 0.031
                reach = (0.166 + 0.052 * sin(i * 4.4)) * mantle
                strand(
                    'Head',
                    (x, 0.022, z),
                    (x + 0.126 * mantle, -0.041, z - 0.019),
                    (
                        x + 0.128 * mantle,
                        -reach + 0.016 * i,
                        z - 0.072 - 0.009 * i - 0.025 * cos(i * 4),
                    ),
                    0.069,
                    base,
                    0.013 if name == 'ballast' else 0,
                )
            if name in ('vector', 'whiteout', 'ballast', 'latch'):
                for i in range(4):
                    x = 0.12 + 0.021 * i
                    z = 0.03 - 0.044 * i
                    shade = b.coat if name != 'latch' else 'b2612f'
                    strand(
                        'Head',
                        (0.116, -0.045, z),
                        (x, -0.193, z + 0.02),
                        (x + 0.046, -0.26 + 0.028 * cos(i * 4), z - 0.071 - 0.026 * i),
                        0.068,
                        mix(shade, b.marking, 0.16 * i),
                    )
        # Short guard hairs sweep over the fused coat in the directions
        # of the drawn partings. Their roots stay inside the moving cheek.
        if name in ('latch', 'whiteout', 'vector'):
            edge = {'latch': 'ec9a48', 'whiteout': 'fff5dd', 'vector': '41333d'}[name]
            dark = {'latch': '67433a', 'whiteout': '545263', 'vector': '302833'}[name]
            strand(
                'Head',
                (0.155, 0.038, 0.02),
                (0.263, -0.051, 0.003),
                (0.25, -0.194, -0.018),
                0.041,
                dark,
                outer=True,
            )
            strand(
                'Head',
                (0.179, 0.034, -0.034),
                (0.307, -0.072, -0.04),
                (0.266, -0.201, -0.141),
                0.056,
                edge,
                outer=True,
            )
            strand(
                'Head',
                (0.126, 0.031, -0.076),
                (0.247, -0.011, -0.13),
                (0.224, -0.163, -0.23),
                0.047,
                edge,
                outer=True,
            )
            if name == 'vector':
                strand(
                    'Head',
                    (0.122, -0.052, 0.1),
                    (0.235, -0.055, 0.18),
                    (0.312, -0.145, 0.113),
                    0.045,
                    edge,
                    outer=True,
                )
        if name == 'ballast':
            strand(
                'Head',
                (0.13, 0.077, 0.1),
                (0.246, 0.023, 0.112),
                (0.292, -0.081, -0.029),
                0.066,
                '704130',
                0.011,
                outer=True,
            )
            strand(
                'Head',
                (0.11, 0.036, -0.013),
                (0.277, 0.086, -0.091),
                (0.201, 0.122, -0.246),
                0.065,
                '68392b',
                0.016,
                outer=True,
            )
            strand(
                'Head',
                (0.112, 0.04, -0.082),
                (0.194, 0.156, -0.197),
                (0.117, 0.151, -0.299),
                0.063,
                '633428',
                -0.017,
                outer=True,
            )
            strand(
                'Head',
                (0.093, 0.037, -0.101),
                (0.098, 0.137, -0.233),
                (0.059, 0.066, -0.34),
                0.067,
                '75412b',
                0.016,
                outer=True,
            )
        if name in ('ballast', 'fetch', 'vector'):
            # A swept part at the brow breaks the smooth forehead silhouette.
            strand(
                'Head',
                (0.019, 0.033, 0.127),
                (0.093, 0.052, 0.259),
                (0.205, -0.012, 0.163),
                0.038,
                mix(fur, b.bib, 0.15),
                outer=True,
            )
        if name == 'kite':
            for i in range(4):
                z = 0.019 - 0.029 * i
                x = 0.128 - 0.009 * i
                lock(
                    'Head',
                    (s * x, 0.016, z),
                    (s * (x + 0.075), 0.052, z - 0.032),
                    (
                        s * (x + 0.134 - 0.007 * i + 0.018 * sin(i * 3.9)),
                        -0.072 + 0.019 * i,
                        z - 0.017 - 0.011 * i,
                    ),
                    0.046,
                    b.bib,
                )
        if name in (
            'voss',
            'latch',
            'morrow',
            'snooze',
            'ballast',
            'shortstack',
            'kite',
            'needle',
            'patch',
        ):
            # The basset's brows droop outwards. The officers have a low, angled ridge.
            tilt = (
                -0.042
                if name in ('snooze', 'ballast')
                else 0.005
                if name == 'patch'
                else 0.054
                if name in ('voss', 'shortstack', 'morrow')
                else 0.036
            )
            shade = b.marking if name in ('voss', 'latch') else b.bib if name == 'kite' else ink
            ridge = []
            for i in range(9):
                t = i / 8
                center = Vector(
                    (
                        s * (0.041 + 0.097 * t),
                        0.157 - 0.042 * t - 0.019 * t * t,
                        (0.069 if name in ('voss', 'shortstack', 'morrow') else 0.086)
                        + tilt * (t - 0.5)
                        + 0.012 * sin(pi * t),
                    )
                )
                w = (0.014 if name in ('kite', 'voss', 'ballast', 'morrow') else 0.008) * sin(
                    pi * t
                ) ** 0.6 + 0.001
                ridge.append(
                    (
                        origin + center * b.head,
                        w * b.head,
                        w * b.head * 1.6,
                        shade,
                        'Brow' + suffix,
                    )
                )
            body.sweep(ridge, 10, (0, 0, 1))
    if name == 'corkscrew':
        for i in range(19):
            a = 2.4 * i
            r = 0.169 * (i / 19) ** 0.5
            pad(
                (r * cos(a), r * sin(a) - 0.02, 0.29 - r * 0.54),
                (0.073, 0.076, 0.077),
                mix(b.coat, b.bib, 0.13 + 0.2 * sin(a)),
                shape=1,
                fused=True,
            )
    if name in ('morrow', 'vector', 'voss'):
        # The cheek meets the lip in a blunt plane. Fill in the upturned
        # corner of the common canine smile on these three serious faces.
        for s in (-1, 1):
            pad(
                (s * 0.054, 0.191, -0.072),
                (0.047, 0.102, 0.054),
                b.coat,
                (0, 0, s * 9),
                0.82,
                20,
                fused=True,
            )
    if name in ('ballast', 'snooze', 'bulkhead'):
        for s in (-1, 1):
            # A broad lip and hanging jowl. The lower lip follows the jaw.
            pad(
                (s * 0.062, 0.209, -0.094),
                (0.061, 0.098, 0.064),
                b.bib if name != 'ballast' else '794434',
                (8, 0, s * 7),
                0.94,
                20,
                fused=True,
            )
            pad(
                (s * 0.033, 0.193, -0.144),
                (0.064, 0.099, 0.048),
                b.bib if name != 'ballast' else b.coat,
                (0, 0, 0),
                0.9,
                18,
                fused=True,
            )
            if name == 'bulkhead':
                for i in range(2):
                    pad(
                        (s * 0.068, 0.132, 0.093 - i * 0.024),
                        (0.068, 0.032, 0.018),
                        b.coat,
                        (0, -s * 12, -s * 22),
                        1,
                    )
    if name == 'bulkhead':
        for s in (-1, 1):
            pad(
                (s * 0.054, 0.304, -0.086),
                (0.015, 0.016, 0.032),
                'fff2c9',
                (-14, -s * 12, 0),
                0.83,
                12,
                'Jaw',
            )
            pad((s * 0.151, 0.088, 0.15), (0.014, 0.013, 0.014), brass)
    if name == 'ballast':
        for s in (-1, 1):
            for i in range(7):
                pad(
                    (s * (0.143 - 0.01 * i), -0.01, -0.025 * i),
                    (0.062, 0.101, 0.082),
                    mix(b.coat, b.marking, 0.16 * i),
                    (-32, -s * 16, 0),
                    1,
                    fused=True,
                )
    if name in ('voss', 'bulkhead'):
        uniform = b.uniform if name == 'voss' else '4b3840'
        pad((0, -0.016, 0.158), (0.176, 0.17, 0.039), ink, (-7, 0, 0), 0.7, 22)
        if name == 'voss':
            pad((0, -0.027, 0.214), (0.191, 0.184, 0.075), uniform, (15, 0, 0), 0.63, 28)
        else:
            pad((0, -0.031, 0.207), (0.169, 0.142, 0.063), uniform, (-8, 0, 0), 0.48, 24)
        pad((0, 0.131, 0.148), (0.146, 0.093, 0.014), ink, (-10, 0, 0), 0.72, 24)
        pad((0, 0.192, 0.141), (0.11, 0.031, 0.006), b.trim, (-10, 0, 0), 0.82, 18)
        if name == 'voss':
            for s in (-1, 1):
                line(
                    [
                        (0, 0.161, 0.171),
                        (s * 0.065, 0.148, 0.168),
                        (s * 0.133, 0.087, 0.163),
                    ],
                    0.006,
                    brass,
                )
            star = []
            for y in (0.15, 0.169):
                row = []
                for i in range(10):
                    r = 0.044 if i % 2 == 0 else 0.021
                    a = pi * i / 5
                    row.append(
                        (
                            origin + Vector((r * sin(a), y, 0.249 + r * cos(a))) * b.head,
                            brass,
                        )
                    )
                star.append(row)
            body.surface('Head', star)
    if name in ('fetch', 'shortstack'):
        line(
            [
                (-0.188, -0.026, 0.054),
                (-0.146, -0.057, 0.154),
                (-0.084, -0.059, 0.19),
                (0, -0.059, 0.202),
                (0.084, -0.059, 0.19),
                (0.146, -0.057, 0.154),
                (0.188, -0.026, 0.054),
            ],
            0.016,
            ink,
        )
        for s in (-1, 1):
            enamel = '5e7260' if name == 'fetch' else 'c5935d'
            for x, w, c in [
                (0.188, 0.041, ink),
                (0.238, 0.037, enamel),
                (0.27, 0.012, 'b9a783'),
            ]:
                pad((s * x, 0.018, 0.01), (w, 0.066, 0.075), c, shape=0.61, sides=18)
            for i in range(3):
                pad((s * 0.281, 0.026, 0.014 * i - 0.007), (0.003, 0.03, 0.003), ink)

        line(
            [
                (0.231, 0.057, -0.009),
                (0.202, 0.142, -0.071),
                (0.175, 0.146, -0.116),
                (0.158, 0.161, -0.148),
            ],
            0.009,
            ink,
        )
        pad((0.155, 0.165, -0.148), (0.032, 0.023, 0.019), ink)
        pad((0.154, 0.186, -0.145), (0.015, 0.004, 0.005), '76e5d7')
    if name in ('corkscrew', 'shortstack'):
        for s in (-1, 1):
            z = 0.218 if name == 'corkscrew' else 0.166
            pad(
                (s * 0.081, 0.114, z),
                (0.081, 0.037, 0.053),
                ink,
                (-16, 0, -s * 19),
                0.56,
                18,
            )
            pad(
                (s * 0.085, 0.129, z + 0.007),
                (0.074, 0.032, 0.049),
                b.trim,
                (-16, 0, -s * 19),
                0.58,
                18,
            )
            pad(
                (s * 0.089, 0.142, z + 0.009),
                (0.062, 0.028, 0.039),
                'ba7221' if name == 'shortstack' else '2b5264',
                (-16, 0, -s * 19),
                0.55,
                18,
            )
            pad(
                (s * 0.09, 0.169, z + 0.019),
                (0.008, 0.003, 0.021),
                'b6dee2',
                (-14, 28, -s * 19),
                0.6,
                8,
            )
    if name in ('kite', 'vector'):
        # An open, bevelled optical frame surrounds the working eyelid.
        # Its gold or jade inner edge catches the light without hiding the eye.
        axis = Euler((0, 0, radians(-32))).to_matrix()
        hub = Vector((0.105, 0.171, 0.038))
        color = '70b8a1' if name == 'kite' else 'ffb043'
        rings = []
        for y, w, h, shade in [
            (-0.011, 0.067, 0.037, ink),
            (-0.011, 0.079, 0.048, ink),
            (0.002, 0.079, 0.048, brass),
            (0.006, 0.077, 0.046, brass),
            (0.006, 0.07, 0.04, color),
            (0.003, 0.065, 0.035, color),
            (-0.011, 0.065, 0.035, ink),
        ]:
            ring = []
            for j in range(32):
                a = -pi * j / 16
                local = Vector((w * crew.signed(cos(a), 0.38), y, h * crew.signed(sin(a), 0.38)))
                ring.append((origin + (hub + axis @ local) * b.head, shade))
            rings.append(ring)
        # Close only the narrow wall, keeping the aperture open through the back.
        body.sweep(
            [
                (
                    origin + (hub + axis @ Vector((0.083, 0, 0))) * b.head,
                    0.021 * b.head,
                    0.019 * b.head,
                    ink,
                    'Head',
                ),
                (
                    origin + Vector((0.183, 0.078, 0.045)) * b.head,
                    0.021 * b.head,
                    0.017 * b.head,
                    brass,
                    'Head',
                ),
                (
                    origin + Vector((0.196, 0.005, 0.046)) * b.head,
                    0.018 * b.head,
                    0.011 * b.head,
                    ink,
                    'Head',
                ),
                (
                    origin + Vector((0.168, -0.082, 0.038)) * b.head,
                    0.017 * b.head,
                    0.011 * b.head,
                    b.uniform,
                    'Head',
                ),
            ],
            10,
            (0, 0, 1),
        )
        body.surface('Head', rings, caps=False)
        pad((0.187, 0.104, 0.04), (0.012, 0.015, 0.011), color)


def frown(x, y):
    # The centre of the upper lip meets the nose stripe. Corners drop
    # towards the cheek, accentuated by the stop in the fitted skull.
    return -0.084 - 0.019 * min(1, (x / 0.11) ** 2 + (0.33 - y) * 1.8)


def jowls(x, y):
    # The mouth curves around the heavy cheek and back to the hinge.
    t = min(1, max(0, (0.32 - y) / 0.16))
    return -0.088 - 0.044 * sin(pi * t) + 0.02 * t


def fit(body, name, b, start):
    """Fit the mesh and joint origins together. Preserve sole thickness and
    the lever ratios about each shoulder and hip through the gallop."""
    drop = 0.369 * (b.legs - 1)
    profile = builds[name]

    def skull(p):
        x, y, z = (Vector(p) - origin) / b.head
        # The stop is in front of the orbit. Keep the nose leather rounded.
        # Draw the lip line and bridge together. Move both sides of the
        # articulated mouth so the smile or frown survives a talking pose.
        expression = {
            'voss': -0.031,
            'morrow': -0.029,
            'vector': -0.024,
            'shortstack': -0.008,
            'snooze': -0.044,
            'bulkhead': -0.057,
            'latch': -0.046,
            'needle': 0.014,
            'kite': 0.014,
            'ballast': 0.018,
        }.get(name, 0.026)
        lower = min(1, max(0, (-z - 0.018) / 0.069))
        corner = max(0, 1 - ((y - 0.128) / 0.175) ** 2)
        z += expression * corner * lower
        extension = min(0.135, max(0, y - 0.162))
        y += extension * (b.muzzle - 1)
        if name in ('morrow', 'vector', 'voss'):
            # Deeper, square upper lip runs into the cheek above the jaw.
            x *= 1 + 0.12 * lower * min(1, extension / 0.07)
            z -= 0.015 * lower * min(1, extension / 0.07)
        if name == 'bulkhead':
            z += extension * 0.35
        if name in ('latch', 'morrow', 'voss', 'vector', 'needle'):
            # Flatten the stop between forehead and snout.
            z -= extension * (0.075 if name == 'needle' else 0.12)
        if name == 'needle':
            x *= 1 - 0.27 * extension / 0.135
            z -= 0.028 * min(1, extension / 0.13)
        if name == 'voss':
            # Sleek, straight-sided face under the peaked cap.
            x *= 1 - 0.14 * max(0, 1 - y * 8) * min(1, max(0, -z * 14))
        if name == 'snooze' and y > 0.15:
            z -= extension * 0.08
        return Vector(
            (
                x * b.head * b.cheeks,
                (0.318 + profile.reach) * b.length + y * b.head,
                0.64 + drop + profile.neck + z * b.head,
            )
        )

    def frame(p, weight=0, vertex=False):
        x, y, z = p
        pivot = 0.19 if y > 0 else -0.214
        offset = (y - pivot) * (b.legs - b.length)
        lift = (z - 0.04) * (b.legs - 1)
        if vertex:
            # Give the metacarpals and toes their own scale. A corgi has
            # short legs but full-sized paws, including the pads and nails.
            paw = min(1, max(0, (0.105 - z) / 0.055))
            toe = 0.209 if y > 0 else -0.249
            offset += (y - toe) * (1 - b.legs) * paw
            lift *= 1 - paw
        return Vector(
            (
                x * b.girth,
                y * b.length + offset * weight,
                z + drop * (1 - weight) + lift * weight,
            )
        )

    limbs = {
        label + suffix for _, labels, _ in crew.legs for label in labels for suffix in ('L', 'R')
    }
    digits = {key for key, (_, parent) in body.joints.items() if parent in limbs and 'Toe' in key}
    limbs.update(digits)
    # Use the same weights that deform the fused coat during locomotion.
    leg_weights = [0.0] * start
    for (joint, weight), indices in body.groups.items():
        if joint in limbs:
            for i in indices:
                leg_weights[i] += weight
    torso = set()
    for key, (xyz, parent) in body.joints.items():
        if key == 'Head' or parent in torso:
            torso.add(key)
            pos = skull(xyz)
        else:
            pos = frame(xyz, key in limbs, key in digits)
        body.joints[key] = (pos * b.size, parent)
    for i, point in enumerate(body.vertices):
        if i >= start:
            mapped = skull(point)
        else:
            t = min(1, max(0, (0.405 - point.z) / 0.165))
            mapped = frame(point, leg_weights[i] * t * t * (3 - 2 * t), True)
        body.vertices[i] = mapped * b.size
        if i in body.normals:
            n = body.normals[i]
            n.x /= b.cheeks if i >= start else b.girth
            n.y /= (
                b.muzzle
                if i >= start and point.y > 0.318 + 0.162 * b.head
                else 1
                if i >= start
                else b.length
            )
            n.normalize()


# Resting pitch, head cant, mouth opening, lid opening and interest in movement.
# Keep the mood clips free to override the resting expression.
idle_traits = {
    'voss': (9, 0, 0, 0.52, 0.35),
    'corkscrew': (12, 8, 2.45, 0.58, 1.07),
    'fetch': (12, -9, 2.86, 1, 1.21),
    'latch': (5, -3, -0.23, 0.74, 0.61),
    'shortstack': (6, -7, 3.4, 0.53, 1.19),
    'snooze': (6, 7, 0, 0.55, 0.31),
    'patch': (10, 4, 2.56, 0.59, 1.1),
    'kite': (2, -5, -0.14, 0.84, 0.91),
    'needle': (-14, 1, -0.24, 0.47, 0.74),
    'ballast': (9, -6, 0, 0.78, 0.53),
    'whiteout': (10, -3, 3.5, 0.63, 1.3),
    'vector': (3, 4, 0, 0.68, 0.81),
    'bulkhead': (9, -1, 0, 0.72, 0.46),
    'morrow': (7, 0, 0, 0.52, 0.49),
}


def animate(rig, breed, b, path, traits):
    """A wider stride for the long-legged breeds. Short dogs tuck less
    at the hip when seated so the front paws still reach the ground."""

    def fitted_sit(pose, progress, controls, depth):
        # The basset and corgi have full haunches on much shorter legs.
        # Stop the pelvis sooner and solve the elbows and hocks again,
        # keeping the pads planted as the seat takes the weight.
        lift = -depth * progress
        tilt = pose['Seat'][0]
        if b.legs < 0.7 and not controls:
            tilt -= 7 * progress
            pose['Seat'] = (tilt, 0, 0)
            pose['Head'] = (pose['Head'][0] + 7 * progress, 0, 0)
        for points, names, _ in crew.legs:
            fore = points is crew.front
            goal = ((0.448, 0.184) if controls else (0.191, 0.04)) if fore else (-0.051, 0.04)
            target = Vector(points[-1]).lerp(Vector(goal), progress)
            ankle = (42 if fore and controls else 0 if fore else 68) * progress
            for side in ('L', 'R'):
                crew.limb_pose(pose, points, names, side, target, tilt, lift, ankle)
        pose['lift'] = lift

    def adapt(name, pose):
        if name == 'Idle':
            pitch, cant, pant, lids, interest = traits
            x, y, z = pose['Head']
            pose['Head'] = (pitch + x * interest, cant + y * interest, z * interest)
            pose['Jaw'] = (pose['Jaw'][0] * pant, 0, 0)
            pose['open'] *= lids
            for joint in ('Tail0', 'Tail1', 'Tail2'):
                x, y, z = pose[joint]
                pose[joint] = (x, y, z * interest)
        seated = name in ('Sit', 'Stand', 'Controls')
        if seated:
            progress = pose['Seat'][0] / (18 if name == 'Controls' else 35)
            # Thick thighs reach the ground before the standard seat does.
            depth = {
                'shortstack': 0.186,
                'snooze': 0.197,
                'morrow': 0.261,
                'ballast': 0.234,
                'bulkhead': 0.234,
            }
            if breed in depth:
                fitted_sit(pose, progress, name == 'Controls', depth[breed])
        lift = pose.get('lift', 0)
        if name != 'Jump' or lift < 0:
            pose['lift'] = lift * b.legs
        for key in ('ShoulderL', 'ShoulderR', 'HipL', 'HipR'):
            slide = key + 'Slide'
            pose[slide] = pose.get(slide, 0) * b.legs
        for side in ('L', 'R'):
            ear = 'Ear' + side
            swing = {
                'lance': 0.42,
                'alert': 0.55,
                'hound': 1.32,
                'flop': 0.54 if breed == 'ballast' else 1.22,
                'fox': 0.6,
            }.get(b.ear, 0.88)
            pose[ear] = tuple(v * swing for v in pose.get(ear, (0, 0, 0)))
        if seated or name == 'Jump':
            tilt = pose.get('Seat', (0,))[0]
            # Preserve the solved shoulder elevation as the torso pitches.
            # The vertical span scales with leg length, the back with torso length.
            back = crew.front[0][0] - crew.hip[0]
            rise = crew.front[0][1] - crew.hip[1]
            span = back * b.length
            height = rise * b.legs
            elevation = (back * sin(radians(tilt)) + rise * cos(radians(tilt))) * b.legs
            angle = degrees(asin(elevation / hypot(span, height)) - atan2(height, span))
            pose['Seat'] = (angle, 0, 0)
            for key in ('ShoulderL', 'ShoulderR', 'HipL', 'HipR', 'Head'):
                x, y, z = pose.get(key, (0, 0, 0))
                pose[key] = (x + tilt - angle, y, z)
        if seated:
            parent = Euler((radians(angle), 0, 0)).to_quaternion()
            for i, yaw in enumerate((79, 128, 168)):
                delta = path[i + 1] - path[i]
                pitch = atan2(delta.z, -delta.y * b.length)
                # Lift the last two links to let the long underside fold onto the deck.
                if breed in ('fetch', 'ballast', 'vector', 'latch'):
                    pitch -= radians((5, 9, 6)[i])
                q = Euler((pitch * progress, 0, radians(yaw) * progress)).to_quaternion()
                pose['Tail' + str(i)] = tuple(map(degrees, (parent.inverted() @ q).to_euler()))
                parent = q
        elif b.tail in ('flag', 'curl', 'pom', 'bob'):
            x, y, z = pose.get('Tail0', (0, 0, 0))
            pose['Tail0'] = (x * 0.27, y, z * 0.76)
        return pose

    crew.animate(rig, b.size, False, False, adapt=adapt)


def build(args):
    crew.reset()
    args.output.mkdir(parents=True, exist_ok=True)
    name = args.id.removeprefix('crew-')
    b = cast[name]
    body = crew.Skin()
    brush = short_tail(name) if name in short_coats else tail(b.tail)
    profile = builds[name]

    if name in coats and name != 'shortstack':
        path, radii = brush
        if name == 'whiteout':
            path[1:] = [
                Vector((0, -0.46, 0.563)),
                Vector((0, -0.409, 0.735)),
                Vector((0, -0.179, 0.728)),
            ]
        if name == 'fetch':
            path[1:] = [
                Vector((0, -0.468, 0.439)),
                Vector((0, -0.655, 0.392)),
                Vector((0, -0.841, 0.453)),
            ]
        if name == 'latch':
            path[1:] = [
                Vector((0, -0.46, 0.371)),
                Vector((0, -0.58, 0.254)),
                Vector((0, -0.756, 0.21)),
            ]
        fullness = {
            'ballast': 1.17,
            'whiteout': 1.21,
            'fetch': 0.86,
            'vector': 0.93,
            'latch': 0.94,
        }[name]
        brush = (path, [r * fullness for r in radii])

    def limb_scale(fore, z):
        # The upper thigh is muscular even on the leanest sighthound.
        # Keep the ankle joint crisp and let the pad spread at deck level.
        muscle = min(1, max(0, (z - 0.193) / 0.155))
        paw = min(1, max(0, (0.12 - z) / 0.08))
        upper = profile.thigh if not fore else (profile.bone + profile.thigh) * 0.5
        width = profile.bone + (upper - profile.bone) * muscle
        return width + (1 - width) * paw

    shape = short_coats.get(name)
    crew.dog(
        body,
        1,
        b.uniform,
        b.trim,
        False,
        False,
        paint=lambda p: pigment(name, b, p),
        tail=brush,
        torso=lambda mesh, shell: torso(mesh, shell, name, b, brush[0]),
        limb_scale=limb_scale,
        stance=shape.stance if shape else None,
        elbow_bow=shape.bow if shape else 0,
        tail_curve=b.tail if shape else None,
        refine=refine_spots if name == 'patch' else None,
    )
    for i, p in enumerate(body.vertices):
        if body.colors[i] == tint('f2eadc'):
            body.colors[i] = tint(pigment(name, b, p))
    start = len(body.vertices)
    crew.portrait(
        body,
        1,
        b.head,
        False,
        False,
        paint=lambda p: pigment(name, b, (p - origin) / b.head, True),
        pinna=lambda mesh, joint, s, point: pinna(mesh, joint, s, point, name, b),
        chin=b.bib,
        lip=frown
        if name in ('morrow', 'vector', 'voss')
        else jowls
        if name in ('snooze', 'ballast', 'bulkhead')
        else None,
        groom=lambda face: trimmings(body, face, name, b),
        slant={
            'snooze': -0.024,
            'ballast': -0.008,
            'fetch': -0.004,
            'patch': 0.004,
            'corkscrew': 0.011,
            'voss': 0.017,
            'morrow': 0.018,
            'needle': 0.021,
            'shortstack': 0.024,
            'whiteout': 0.015,
            'bulkhead': 0.013,
        }.get(name, 0.01),
    )
    if name == 'whiteout':
        # The ice-blue iris stays inside the same dark limbal ring.
        iris = {
            tint('955c33'): tint('80bfd3'),
            tint('784426'): tint('609db7'),
            tint('56382c'): tint('405878'),
        }
        for side in ('L', 'R'):
            for i in body.groups['Eye' + side, 1]:
                body.colors[i] = iris.get(body.colors[i], body.colors[i])
    fit(body, name, b, start)
    rig = body.bind(crew.empty('LOD0', parent=crew.empty(args.id)))
    animate(rig, name, b, brush[0], idle_traits[name])
    axes = list(zip(*body.vertices))
    center = [(min(axis) + max(axis)) / 2 for axis in axes]
    half = [(max(axis) - min(axis)) / 2 for axis in axes]
    bpy.data.texts.new('event-horizon.collision.json').write(
        json.dumps([{'shape': 'box', 'center': center, 'halfExtents': half}])
    )
    crew.export(args.output)
    if args.source_copy:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(args.output / f'{args.id}.blend'), compress=True)
    if args.preview:
        crew.preview(args.output / 'preview.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--id', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--source-copy', action='store_true')
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--seed', type=int)
    build(parser.parse_args(sys.argv[sys.argv.index('--') + 1 :]))
