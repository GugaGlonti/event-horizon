"""Event Horizon feline crew. Original art and motion, MIT. Metres, facing Blender +Y.

The four paw chains share the crew IK targets. Sculpt the ribs, hips, limbs and
tail as one skin. The separate rounded feline cranium has a hinged lip seam,
painted whisker pads, mobile ear cups and brows. Match coats and fitted gear
to public/assets/characters/felines/<name>/portrait.webp.
"""

import argparse
import json
import sys
from math import atan2, cos, degrees, hypot, pi, radians, sin, sqrt
from pathlib import Path
from typing import NamedTuple

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crew
from paws import paw_coat
from star_dogs import feather, mix

ink = '241923'
gold = 'efb458'


class Cat(NamedTuple):
    size: float
    girth: float
    head: float
    ear: str
    tail: str
    coat: str
    bib: str
    marks: str
    iris: str
    uniform: str
    trim: str
    slant: float


cast = {
    #                             pinna    brush    ground    muzzle    pattern   eyes      jacket    edging
    'miso': Cat(
        0.65,
        0.93,
        0.87,
        'prick',
        'curl',
        'fff0cb',
        'ffeacd',
        '32212a',
        'a36335',
        '305047',
        'e29a42',
        -0.003,
    ),
    'sable': Cat(
        1.14,
        1.08,
        0.82,
        'round',
        'plume',
        'dbbca6',
        'fff0d6',
        '50393b',
        'afa094',
        '343045',
        'ad9e94',
        0.016,
    ),
    'rake': Cat(
        1.41,
        1.15,
        0.85,
        'round',
        'long',
        'eb8a29',
        'ffcf85',
        '291920',
        'd79948',
        '645336',
        'bf8652',
        0.018,
    ),
    'regent': Cat(
        1.37,
        1.16,
        0.83,
        'round',
        'lion',
        'dc8e46',
        'f0bb72',
        '542224',
        'b26734',
        '572139',
        'f4c278',
        0.021,
    ),
    'saffron': Cat(
        0.59,
        0.87,
        0.85,
        'wide',
        'curl',
        'f6c26f',
        'fff0c1',
        'a8552b',
        'cc873b',
        '314b3d',
        'e4c28e',
        0.001,
    ),
    'ripple': Cat(
        0.88,
        1.05,
        0.78,
        'small',
        'short',
        '937465',
        'f4d0a6',
        '3d292d',
        'dd9c41',
        '39464b',
        'f47e2e',
        0.017,
    ),
    'spool': Cat(
        0.74,
        1.14,
        0.9,
        'small',
        'plume',
        'c5a898',
        'f1d8c3',
        '564044',
        '86a76a',
        '405e74',
        'f9be54',
        0.003,
    ),
    'meridian': Cat(
        0.91,
        0.89,
        0.76,
        'tuft',
        'short',
        'bd6238',
        'ffdcad',
        '482428',
        '95a36c',
        '283544',
        'e7cf9f',
        0.015,
    ),
    'lodestar': Cat(
        0.95,
        0.99,
        0.86,
        'tuft',
        'bob',
        'c79a80',
        'f9debd',
        '443135',
        '80b6c4',
        'a94224',
        'ffe0be',
        0.012,
    ),
    'inkwell': Cat(
        1.23,
        1.16,
        0.82,
        'round',
        'long',
        '50384c',
        '7e5863',
        '241728',
        'e7a639',
        '1b4142',
        'e4aa59',
        0.019,
    ),
    'fizz': Cat(
        1.04,
        0.81,
        0.72,
        'small',
        'long',
        'ffc052',
        'ffedc5',
        '28181a',
        'a5683a',
        '973631',
        'ffdb92',
        0.007,
    ),
    'ruckus': Cat(
        0.86,
        1.04,
        0.84,
        'tuft',
        'bob',
        'b86234',
        'ffce98',
        '502824',
        'bd7c3d',
        '533730',
        'af743b',
        0.019,
    ),
    'ricochet': Cat(
        0.82,
        0.94,
        0.81,
        'round',
        'long',
        'e29a45',
        'ffdfac',
        '321d21',
        '7dac64',
        '334b68',
        'f8d7a1',
        0.009,
    ),
    'velvet': Cat(
        1.08,
        0.94,
        0.76,
        'round',
        'long',
        'dfa565',
        'f9deb4',
        '78432e',
        'aec14d',
        '50213c',
        'e7a547',
        0.01,
    ),
    'lien': Cat(
        0.90,
        0.79,
        0.78,
        'tall',
        'short',
        'f7be76',
        'ffe6ba',
        '35202a',
        '9fa659',
        '702232',
        'd2b88e',
        0.006,
    ),
    'vespers': Cat(
        0.94,
        1.05,
        0.82,
        'round',
        'plume',
        'bd8e71',
        'f7d8b8',
        '442828',
        'a35e36',
        '483c47',
        '887067',
        0.016,
    ),
}
headsets = {'miso': 'ad9880', 'meridian': '9f836f', 'ricochet': '807066', 'vespers': 'cd6323'}
rosettes = {'sable', 'inkwell', 'vespers', 'ricochet'}
solid_spots = {'lien', 'ripple', 'fizz'}
tufts = {'sable', 'rake', 'spool', 'lodestar', 'ruckus', 'lien'}


def body_color(name, cat, p):
    x, y, z = p
    x = abs(x)
    if name == 'miso':
        if z < 0.133 or (x < 0.06 and y > 0.14):
            return cat.bib
        if sin(20 * y + 7 * z) + 1.3 * x < 0.03:
            return 'ea843a'
        return cat.marks if y < -0.065 or x > 0.095 else cat.bib
    if y < -0.35:
        if cat.tail == 'lion':
            return cat.marks if y < -0.81 else cat.coat
        if cat.tail == 'bob' or name == 'velvet':
            return cat.marks if y < (-0.414 if cat.tail == 'bob' else -0.81) else cat.coat
        return cat.marks if sin(57 * y - 5 * z) > 0.3 else cat.coat
    if z < 0.085 or (x < 0.059 and (y > 0.18 or z < 0.355)):
        return cat.bib
    if name == 'rake':
        if cos(45 * y + 2 * sin(12 * z) + x * 12) > 0.43:
            return cat.marks
    elif name in rosettes | solid_spots:
        repeat = 10 if name in rosettes else 14
        a = repeat * y + sin(z * 33) * 0.14
        b = repeat * z + 0.28 * sin(23 * y)
        d = hypot(a - round(a), b - round(b))
        if 0.12 < d < 0.33 if name in rosettes else d < 0.23:
            return cat.marks
    elif (
        name in ('saffron', 'spool', 'ruckus', 'lodestar')
        and z < 0.29
        and sin(z * 74 + 5 * y) > 0.55
    ):
        return cat.marks
    return cat.coat


def torso(body, shell, name, cat):
    # The tucked stomach flows into a low keel. Narrow the waist and deepen
    # the ribs on the sprinters. Shoulder blades lift above the back in walk.
    g = cat.girth
    core = [
        (-0.341, 0.42, 0.032, 0.039, 'Seat'),
        (-0.31, 0.426, 0.09, 0.087, 'Seat'),
        (-0.23, 0.441, 0.125, 0.116, 'Seat'),
        (-0.165, 0.45, 0.112, 0.104, 'Seat'),
        (-0.085, 0.45, 0.097, 0.097, 'Spine'),
        (0.018, 0.433, 0.12, 0.128, 'Spine'),
        (0.105, 0.412, 0.138, 0.159, 'Chest'),
        (0.165, 0.414, 0.139, 0.166, 'Chest'),
        (0.218, 0.432, 0.126, 0.157, 'Chest'),
        (0.266, 0.46, 0.104, 0.131, 'Chest'),
        (0.3, 0.49, 0.078, 0.083, 'Chest'),
        (0.314, 0.497, 0.046, 0.054, 'Chest'),
    ]
    shell.sweep([((0, y, z), w * g, h * g, cat.coat, j) for y, z, w, h, j in core], 22)
    shell.sweep(
        [
            ((0, 0.17, 0.412), 0.122 * g, 0.127 * g, cat.bib, 'Chest'),
            ((0, 0.24, 0.498), 0.117 * g, 0.112 * g, cat.bib, 'Chest'),
            ((0, 0.286, 0.563), 0.111 * g, 0.106 * g, cat.bib, 'Chest'),
            ((0, 0.324, 0.61), 0.086 * g, 0.089 * g, cat.bib, 'Chest'),
        ],
        20,
    )
    # Shoulder mantle with split piping and a fitted breast panel.
    for sign in (-1, 1):
        for i in range(2):
            rows = []
            for x, y, z in [
                (0.053, 0.302, 0.448),
                (0.091, 0.267, 0.489),
                (0.107, 0.21, 0.53),
                (0.108, 0.151, 0.553),
                (0.105, 0.092, 0.566),
                (0.086, 0.033, 0.534),
            ]:
                rows.append(
                    (
                        (sign * x * g, y, z + (g - 1) * 0.124),
                        0.024 if not i else 0.012,
                        0.037 if not i else 0.025,
                        cat.uniform if not i else cat.trim,
                        'Chest',
                    )
                )
            if i:
                rows = [
                    ((x * 1.14, y + 0.012, z + 0.013), w, h, c, j) for (x, y, z), w, h, c, j in rows
                ]
            body.sweep(rows, 10)
        body.form(
            'Chest',
            cat.trim,
            (sign * 0.099 * g, 0.252, 0.504 + (g - 1) * 0.1),
            (0.027, 0.025, 0.019),
            (27, 12 * sign, 0),
            0.48,
            sides=8,
        )
    body.sweep(
        [
            ((0, y, z), w * g, d * g, c, 'Chest')
            for y, z, w, d, c in [
                (0.045, 0.427, 0.13, 0.159, cat.trim),
                (0.055, 0.427, 0.138, 0.169, cat.trim),
                (0.062, 0.427, 0.142, 0.171, cat.uniform),
                (0.105, 0.42, 0.15, 0.18, cat.uniform),
                (0.138, 0.42, 0.154, 0.184, cat.uniform),
                (0.144, 0.42, 0.154, 0.184, cat.trim),
            ]
        ],
        20,
    )

    scarf = {'miso': 'e5a545', 'saffron': 'ef7929', 'ruckus': '696337'}.get(name)
    jacket = scarf or cat.uniform
    band = scarf or cat.trim
    # Collar slopes away from the back to leave room for the lifted chin.
    high = name in ('regent', 'lien', 'sable', 'ripple', 'velvet', 'inkwell', 'spool', 'vespers')
    width = max(g, 0.93)
    rows = []
    for z, w, c in [
        (-0.06, 0.116, band),
        (-0.052, 0.133, jacket),
        (-0.041, 0.133, jacket),
        (0.004, 0.127, jacket),
        (0.023, 0.14 if high else 0.128, jacket),
        (0.028, 0.144 if high else 0.128, band),
        (0.04, 0.144 if high else 0.128, band),
        (0.04, 0.119, band),
        (0.018, 0.113, jacket),
    ]:
        rows.append(((0, 0.249 + 0.55 * z, 0.514 + z), w * width, w * width, c, 'Chest'))
    body.sweep(rows, 28)
    if high:
        for s in (-1, 1):
            body.sweep(
                [
                    ((s * 0.096 * g, 0.217, 0.461), 0.049, 0.06, cat.uniform, 'Chest'),
                    ((s * 0.117 * g, 0.225, 0.514), 0.054, 0.069, cat.uniform, 'Chest'),
                    ((s * 0.16 * g, 0.23, 0.575), 0.039, 0.074, cat.uniform, 'Chest'),
                    ((s * 0.166 * g, 0.233, 0.585), 0.038, 0.074, cat.trim, 'Chest'),
                ],
                10,
            )
    if name == 'lodestar':
        for i in range(24):
            a = 2 * pi * i / 24
            body.form(
                'Chest',
                cat.trim,
                (0.137 * cos(a), 0.24 + 0.12 * sin(a), 0.523 - 0.054 * sin(a)),
                (0.03, 0.03, 0.028),
                sides=8,
            )
    if name == 'rake':
        for s in (-1, 1):
            for d, c, r in [(0, 'aa7436', 0.062), (0.011, ink, 0.055), (0.016, '437478', 0.049)]:
                body.form(
                    'Chest',
                    c,
                    (s * 0.062, 0.376 + d, 0.419),
                    (r, 0.022, r * 0.76),
                    (-15, 0, -13 * s),
                    0.61,
                )
            body.form(
                'Chest',
                'b9e8d6',
                (s * 0.062 + 0.009, 0.411, 0.421),
                (0.006, 0.005, 0.03),
                (0, 26, 0),
                sides=8,
            )
    elif name in ('saffron', 'miso', 'ruckus'):
        body.form('Chest', scarf, (0, 0.361, 0.443), (0.039, 0.032, 0.032), shape=0.72)
        for s in (-1, 1):
            feather(
                body,
                'Chest',
                (0, 0.361, 0.445),
                (s * 0.039, 0.385, 0.414),
                (s * 0.05, 0.37, 0.354),
                0.029,
                scarf,
            )
    else:
        y = 0.245 + width * 0.119
        body.form('Chest', cat.trim, (0, y, 0.45), (0.031, 0.018, 0.037), (-15, 0, 0), 0.8)
        body.form(
            'Chest',
            'bb3c36' if name == 'velvet' else mix(cat.trim, ink, 0.32),
            (0, y + 0.016, 0.45),
            (0.019, 0.011, 0.024),
            (-15, 0, 0),
            0.81,
        )


def antialias(paint, radius):
    # Subpixel markings continue across edges of the decimated surface.
    # Integrate the color field over the local footprint in bind space.
    offsets = [
        Vector(v) * radius for v in [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    ]

    def sample(p):
        c = paint(p)
        shades = [paint(p + offset) for offset in offsets]
        if all(shade == c for shade in shades):
            return c
        colors = [bytes.fromhex(shade) for shade in [c, *shades]]
        return ''.join(f'{round(sum(channel) / len(colors)):02x}' for channel in zip(*colors))

    return sample


def refine(mesh, paint, budget):
    # Decimation leaves long triangles on the forehead and flanks. Restore
    # edge density only at color boundaries and cap the number of splits.
    import bmesh

    clay = bmesh.new()
    clay.from_mesh(mesh)
    colors = {v: paint(v.co) for v in clay.verts}
    edges = [e for e in clay.edges if colors[e.verts[0]] != colors[e.verts[1]]]
    edges.sort(key=lambda e: -e.calc_length())
    bmesh.ops.subdivide_edges(clay, edges=edges[:budget], cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(clay, faces=list(clay.faces))
    clay.to_mesh(mesh)
    clay.free()
    mesh.update()


def feline_paw(body, paw, x, y, fore, name, cat):
    # The outer digits sit farther back and the inside middle digit leads.
    # Mirror the stagger, keeping each pad underneath its own toe on both sides.
    side = 1 if x > 0 else -1
    span = (0.54 + 0.46 * cat.girth) * (1 if fore else 0.9)
    length = 1 if fore else 0.95

    def point(dx, reach, height):
        return Vector((x + dx * span * 0.001, y + reach * length * 0.001, height * 0.001))

    def stagger(u):
        return 20 * u**2 + 3 * u * side

    # A two-lobed leading edge and three heel lobes distinguish the central
    # pad. Keep a flat contact patch inside a softly rolled pigmented rim.
    pink = name in ('miso', 'saffron', 'spool', 'lodestar', 'sable', 'ruckus')
    tones = ('f59999', 'df797f', '904354') if pink else ('956069', '623d4c', '422839')

    def pad(joint, dx, dy, width, depth, tilt=0):
        heel = joint == paw
        sides = 48 if heel else 12
        rings = []
        for h, r, color in [(0, 0.65, tones[0]), (1.7, 0.95, tones[1]), (10, 1, tones[2])]:
            ring = []
            for j in range(sides):
                angle = 2 * pi * j / sides
                u, v = cos(angle), sin(angle)
                if heel:
                    u *= 1 - v * 0.18
                    v -= 0.31 * max(0, v)**12
                    v += 0.135 * max(0, -v)**2 * (1 - cos(3 * pi * u))
                p = point(dx + width * r * (u + tilt * v), dy + depth * r * v, h)
                ring.append((p, color))
            rings.append(ring)
        # A fan from the perimeter would triangulate across the notches.
        start = len(body.vertices)
        body.surface(joint, rings, caps=False)
        for rim, h, color in [(start, 0, tones[0]), (start + 2 * sides, 10, tones[2])]:
            center = len(body.vertices)
            body.vertices.append(point(dx, dy, h))
            body.groups[joint, 1].append(center)
            body.colors.append(tuple(c / 255 for c in bytes.fromhex(color)) + (1,))
            body.uv.append((0.5, 0.5))
            for i in range(sides):
                tri = (center, rim + i, rim + (i + 1) % sides)
                body.faces.append(tri if h else tri[::-1])

    pad(paw, 0, 13, 27, 21)
    digits = [paw + 'Toe' + str(i) for i in range(4)]
    for i, toe in enumerate(digits):
        u = (i - 1.5) / 2
        body.bone(toe, point(36 * u, 27, 24), paw)
        pad(toe, 43.5 * u, 53 - stagger(u) * 0.82, 10.1, 11.6, -0.32 * u)

    # Sweep from heel to sole and up over the rounded, claw-sheathed toes.
    # Reach, height, half-width, relief of the four domes, flexion weight.
    profile = [
        (-30, 45, 37, 0, 0), (-24, 15, 38, 0, 0), (7, 4, 41, 0, 0),
        (37, 1.8, 49, 0.22, 0.25), (61, 1.6, 52, 0.65, 1),
        (70, 2.4, 54, 0.84, 1), (77, 6, 55, 0.96, 1), (81, 13, 55, 1, 1),
        (82, 22, 56, 1, 1), (80, 31, 56, 1, 1),
        (75, 41, 54, 0.92, 1), (65, 50, 52, 0.69, 0.9), (50, 56, 48, 0.24, 0.45),
        (37, 58, 39, 0, 0),
    ]
    rows = []
    for column in range(33):
        u = column / 16 - 1
        valley = (0.5 + 0.5 * cos(4 * pi * u))**1.7
        edge = u**12
        row = []
        for reach, h, width, relief, _ in profile:
            if relief:
                crease = valley * (1 - edge)
                forward = reach - relief * (stagger(u + 0.054 * sin(4 * pi * u)) + 8.5 * crease)
                forward += (33 - forward) * 0.8 * edge
                arch = (0.04 if h < 8 else 0.14) * u**2 + 0.76 * edge
                crown = h + (23 - h) * (arch + (0.13 if h < 13 else 0.38) * crease * relief)
            else:
                forward = 4 + (reach - 4) * sqrt(1 - 0.95 * u**2) + (10 * u**4 if h < 8 else 0)
                crown = h - (5 if h > 40 else -7) * u**2
            tint = mix(cat.bib, cat.marks, relief * valley * (1 - edge) * 0.22)
            row.append((point(width * u, forward, crown), tint))
        rows.append(row)
    return paw_coat(body, paw, rows, digits, [station[-1] for station in profile])


def trunk(body, name, cat):
    # Share crew's four-limb IK landmark protocol but author the waist, shoulder
    # profile, stance, coat, shoulder harness and tail to the feline silhouette.
    paths = {
        'curl': [(-0.302, 0.481), (-0.445, 0.621), (-0.423, 0.82), (-0.554, 0.905)],
        'short': [(-0.299, 0.461), (-0.427, 0.427), (-0.537, 0.337), (-0.646, 0.328)],
        'bob': [(-0.299, 0.451), (-0.357, 0.441), (-0.414, 0.435), (-0.465, 0.399)],
        'long': [(-0.299, 0.462), (-0.507, 0.359), (-0.693, 0.323), (-0.896, 0.393)],
        'lion': [(-0.299, 0.462), (-0.527, 0.36), (-0.718, 0.264), (-0.901, 0.313)],
        'plume': [(-0.299, 0.465), (-0.538, 0.337), (-0.731, 0.327), (-0.947, 0.434)],
    }
    path = [Vector((0, y, z)) for y, z in paths[cat.tail]]
    radius = [0.039, 0.035, 0.031, 0.028, 0.027, 0.026, 0.025, 0.024, 0.021, 0.005]
    if cat.tail == 'lion':
        radius = [0.037, 0.03, 0.024, 0.021, 0.019, 0.016, 0.016, 0.028, 0.043, 0.005]
    if cat.tail in ('bob', 'plume'):
        radius = [0.051, 0.049, 0.048, 0.047, 0.046, 0.047, 0.047, 0.047, 0.044, 0.017]
    g = cat.girth

    def thickness(fore, z):
        root = min(1, max(0, (z - 0.10) / 0.22))
        return 0.92 + (g - 0.93) * (0.5 + root) + (0.055 if not fore else 0) * root

    crew.dog(
        body,
        1,
        cat.uniform,
        cat.trim,
        False,
        False,
        digits=lambda paw, x, y, fore: feline_paw(body, paw, x, y, fore, name, cat),
        paint=antialias(lambda p: body_color(name, cat, p), 0.0058),
        tail=(path, radius),
        torso=lambda b, s: torso(b, s, name, cat),
        limb_scale=thickness,
        refine=lambda mesh: refine(mesh, lambda p: body_color(name, cat, p), 1890),
        stance=(0.083 * g, 0.083 * g),
        tail_curve='curl' if cat.tail == 'curl' else 'long',
    )
    return path


def pigment(name, cat, point):
    x, y, z = point
    side = x
    x = abs(x)
    if name == 'miso':
        if z + 0.056 > y * 1.05 - x * 1.42 and y < 0.182:
            return cat.marks if side > 0 else 'e78539'
        return cat.bib
    if z < -0.025 and (y > 0.092 or z < -0.098):
        return cat.bib
    if y > 0.045 and 0.027 < z < 0.069 and x < 0.118:
        return mix(cat.coat, cat.bib, 0.45)
    if name in ('rake', 'ruckus', 'ricochet', 'meridian', 'spool', 'lodestar', 'saffron'):
        band = 0.016 if name in ('rake', 'ricochet', 'ruckus') else 0.011
        # The tabby "M", temple stripe and swept cheek bars.
        if z > 0.125 - 0.035 * cos(97 * x) + 0.12 * x and x < 0.084:
            return cat.marks
        if x > 0.112 and abs(z - 0.065 + (0.144 - y) * 0.37) < band:
            return cat.marks
        if x > 0.116 and y > 0.018 and abs(z + 0.027 - (x - 0.116) * 0.18) < band:
            return cat.marks
        if x > 0.14 and y < 0.08 and abs(z + 0.071 - (x - 0.14) * 0.45) < band:
            return cat.marks
    if (
        name in rosettes | solid_spots | {'lodestar', 'spool'}
        and (z > 0.07 or x > 0.124)
        and (y < 0.136 or z > 0.084)
    ):
        xx = (x * 0.9 + y * 0.45) * 20
        zz = (z + 0.1 * y) * 22 + 0.27 * sin(xx * 2)
        dist = hypot(xx - round(xx), zz - round(zz))
        if dist < (0.32 if name in rosettes else 0.215):
            return cat.marks
    return cat.coat


def face(body, name, cat):
    center = Vector((0, 0.348, 0.636))
    scale = cat.head

    def at(x, y, z):
        return center + Vector((x, y, z)) * scale

    def pad(joint, color, pos, radii, rotation=(0, 0, 0), shape=1, taper=0, sides=12):
        body.form(joint, color, at(*pos), Vector(radii) * scale, rotation, shape, taper, sides)

    def stripe(bone, color, stations, axis=(0, 0, 1), sides=7):
        body.sweep(
            [(at(x, y, z), w * scale, d * scale, color, bone) for x, y, z, w, d in stations],
            sides,
            axis,
        )

    def tuft(joint, color, start, bend, tip, width, axis=(0, 0, 1), depth=0.65):
        feather(
            body,
            joint,
            at(*start),
            at(*bend),
            at(*tip),
            width * scale,
            color,
            axis=axis,
            depth=depth,
        )

    def bone(joint, point):
        body.bone(joint, at(*point), 'Head')

    body.bone('Head', Vector((0, 0.278, 0.537)), 'Spine')
    bone('Gaze', (0, 0.159, 0.02))
    bone('Jaw', (0, 0.072, -0.075))
    plump = name in ('spool', 'sable', 'rake', 'regent', 'inkwell')
    friendly = name in ('saffron', 'miso', 'spool', 'fizz', 'lien')
    muzzle = 0.011 if plump else 0
    shell = crew.Skin()
    # Broad temples, a short sloped bridge, twin whisker pads and rounded chin.
    shell.form('Head', cat.coat, center, Vector((0.18, 0.162, 0.166)) * scale, shape=0.96, sides=32)
    shell.form(
        'Head',
        cat.bib,
        at(0, 0.132 + muzzle, -0.091),
        Vector((0.082, 0.071, 0.047)) * scale,
        shape=0.88,
        sides=22,
    )
    shell.form(
        'Head',
        cat.coat,
        at(0, 0.151 + muzzle, -0.015),
        Vector((0.043, 0.044, 0.063)) * scale,
        (-29, 0, 0),
        sides=18,
    )
    for s in (-1, 1):
        shell.form(
            'Head',
            cat.coat,
            at(s * 0.098, 0.029, -0.047),
            Vector((0.092 if plump else 0.084, 0.114, 0.088)) * scale,
            sides=22,
        )
        shell.form(
            'Head',
            cat.bib,
            at(s * 0.044, 0.151 + muzzle, -0.064),
            Vector((0.061, 0.066, 0.048)) * scale,
            sides=20,
        )
    start, first = len(body.vertices), len(body.faces)

    def coat(p):
        return pigment(name, cat, (p - center) / scale)

    body.sculpt(
        shell,
        0.0035 * scale,
        8050,
        antialias(coat, 0.003 * scale),
        scale,
        refine=lambda mesh: refine(mesh, coat, 1670),
    )

    def lip(x, y):
        return -0.089 - 0.004 * cos(60 * x) + (0.25 if friendly else -0.13) * abs(x)

    crew.articulate_muzzle(body, start, first, center, scale, lip, 0.078, 0.073)
    nose = 'c35f5c' if name in ('miso', 'saffron', 'spool', 'ripple', 'lodestar') else '523437'
    # Nose leather tapers to the philtrum between the whisker pads.
    for dz, c, w in [(0, ink, 0.035), (0.002, nose, 0.031)]:
        stripe(
            'Head',
            c,
            [
                (0, 0.209 + muzzle + dz, -0.055, 0.005, 0.006),
                (0, 0.209 + muzzle + dz, -0.041, w * 0.67, 0.016),
                (0, 0.205 + muzzle + dz, -0.029, w, 0.017),
                (0, 0.205 + muzzle + dz, -0.022, w * 0.85, 0.013),
                (0, 0.205 + muzzle + dz, -0.019, w * 0.43, 0.01),
            ],
            (1, 0, 0),
            12,
        )
    stripe(
        'Head',
        ink,
        [
            (0, 0.208 + muzzle, -0.05, 0.002, 0.003),
            (0, 0.2 + muzzle, -0.068, 0.0027, 0.003),
            (0, 0.194 + muzzle, -0.091, 0.002, 0.002),
        ],
        (1, 0, 0),
    )
    if name == 'regent':
        # The dark layered mane turns with the head, not with the collar.
        pad('Head', '592529', (0, -0.045, -0.024), (0.236, 0.176, 0.244), sides=24)
        for i in range(22):
            a = i * 2 * pi / 22
            x, z = sin(a), cos(a)
            c = ['612724', '833127', '662126'][i % 3]
            tuft(
                'Head',
                c,
                (x * 0.13, 0.046, z * 0.139),
                (x * 0.255, 0.048, z * 0.248 - 0.024),
                (
                    x * (0.28 + 0.019 * sin(2 * i)) + 0.067 * z,
                    -0.026,
                    z * (0.264 + 0.015 * cos(i)) - 0.065,
                ),
                0.053,
                (z, 0, -x),
                0.91,
            )
        for i in range(5):
            x = i * 0.033 - 0.067
            tuft(
                'Head',
                '773122',
                (x, 0.05, 0.14),
                (x + 0.017, 0.1, 0.247),
                (x - 0.089, 0.066, 0.226),
                0.041,
                (1, 0, 0),
            )

    for s, suffix in [(-1, 'L'), (1, 'R')]:
        ear = 'Ear' + suffix
        base = 0.126 if cat.ear not in ('small', 'wide') else 0.148
        bone(ear, (s * base, 0.002, 0.08))
        marking = cat.marks if name != 'miso' or s > 0 else 'df713b'
        ear_color = cat.coat if name != 'miso' else marking
        # A cupped ear with a pale rim, dark back and inset pink pinna.
        width, top, flare = {
            'round': (0.065, 0.211, 0.024),
            'small': (0.058, 0.184, 0.023),
            'wide': (0.078, 0.262, 0.074),
            'prick': (0.069, 0.258, 0.045),
            'tall': (0.071, 0.299, 0.061),
            'tuft': (0.06, 0.269, 0.059),
        }[cat.ear]
        rounded = cat.ear in ('round', 'small', 'tall')
        for layer, (color, depth, size) in enumerate(
            [
                (marking, 0, 1.05),
                (ear_color, 0.013, 0.95),
                ('eaa584' if name == 'miso' else mix(cat.bib, 'be705c', 0.48), 0.04, 0.74),
            ]
        ):
            rings = []
            for t in (0, 0.16, 0.34, 0.52, 0.7, 0.84, 0.94, 0.995):
                h = t * size
                radius = (
                    width
                    * size
                    * (sqrt(1 - (1.46 * t - 0.46) ** 2) if rounded else (1 - t) ** 0.74)
                )
                rings.append(
                    (
                        s * (base + flare * h),
                        depth - 0.01 * t + (0.081 if name == 'regent' else 0),
                        0.073 + h * (top - 0.073),
                        radius,
                        radius * (0.5 if layer < 2 else 0.32),
                    )
                )
            stripe(ear, color, rings, (1, 0, 0), 14)
        if cat.ear == 'tuft':
            for j in range(3):
                tuft(
                    ear,
                    ink,
                    (s * 0.17, -0.004, 0.22),
                    (s * (0.19 + j * 0.01), 0.003, 0.314),
                    (s * (0.21 + j * 0.024), -0.044, 0.326 - j * 0.014),
                    0.012,
                    (1, 0, 0),
                )
        if name in tufts:
            for i in range(5 if name == 'spool' else 3):
                width = 0.245 if name == 'spool' else 0.217
                c = cat.coat if i == 0 else cat.bib
                tuft(
                    'Head',
                    c,
                    (s * 0.116, 0.05, 0.022 - i * 0.034),
                    (s * (width - 0.022), 0.059, 0.012 - i * 0.035),
                    (s * (width - 0.009 * i), 0.015, -0.029 - i * 0.041),
                    0.037,
                    depth=0.99,
                )
            if name in ('ruckus', 'lodestar'):
                tuft(
                    'Head',
                    cat.bib,
                    (s * 0.116, 0.038, -0.079),
                    (s * 0.146, 0.047, -0.125),
                    (s * 0.137, 0.05, -0.199),
                    0.036,
                    (1, 0, 0),
                )
        if name in ('rake', 'ruckus', 'saffron', 'spool', 'lodestar', 'lien'):
            for i in range(2):
                tuft(
                    'Head',
                    cat.coat,
                    (s * 0.018, 0, 0.144),
                    (s * (0.044 + i * 0.018), 0.026, 0.211),
                    (s * (0.093 + i * 0.03), 0.015, 0.198 - i * 0.027),
                    0.023,
                    (1, 0, 0),
                )
        eye, rim, brow = [k + suffix for k in ('Eye', 'EyeRim', 'Brow')]
        eye_origin = (s * 0.075, 0.147, 0.024)
        bone(eye, eye_origin)
        bone(rim, eye_origin)
        bone(brow, (s * 0.076, 0.126, 0.082))
        ht = 0.044 if friendly else 0.03
        lean = cat.slant

        # Almond eyelids. Build colored cornea and black rim as nested convex
        # surfaces. Face normals lean outward slightly across the temples.
        def optic(x, z, offset, s=s, lean=lean):
            return (
                s * (0.075 + x),
                0.157 - 0.39 * x - 0.23 * z - 3.1 * x * x - 3.5 * z * z + offset,
                0.024 + z + lean * x / 0.055,
            )

        # The iris follows the corneal profile. Paint its perimeter as
        # concentric rings rather than placing a sphere on the eyelid.
        for joint, c, w, h, d in [
            (eye if friendly else rim, ink, 0.061, ht + 0.007, 0),
            (eye, 'fff0cd', 0.053, ht, 0.004),
        ]:
            rings = []
            for r in (1, 0.83, 0.63, 0.36, 0.12, 0.02):
                row = []
                for j in range(26):
                    a = -s * 2 * pi * j / 26
                    x = w * cos(a) * r
                    z = h * sin(a) * r * (1 - 0.41 * abs(cos(a)))
                    if z > 0 and not friendly:
                        z *= 0.67
                    row.append((at(*optic(x, z, d + 0.011 * (1 - r * r))), c))
                rings.append(row)
            body.surface(joint, rings, caps=False)
        ir = 0.032 if friendly else 0.021
        rings = []
        pupil = 0.53 if friendly else 0.41
        for r, height, c in [
            (1.0, 1.14, ink),
            (0.92, 1.06, ink),
            (0.89, 1, cat.iris),
            (pupil + 0.03, 0.87, cat.iris),
            (pupil, 0.83, ink),
            (0.08, 0.14, ink),
        ]:
            row = []
            for j in range(24):
                a = -s * 2 * pi * j / 24
                x = 0.001 + ir * r * cos(a)
                z = ir * height * sin(a) - 0.003
                row.append((at(*optic(x, z, 0.018 - 0.006 * r * r)), c))
            rings.append(row)
        body.surface(eye, rings)
        pad(eye, 'ffffff', optic(-0.002, 0.01, 0.021), (0.005, 0.003, 0.006), sides=8)
        pad(eye, 'fffcf0', optic(0.011, -0.013, 0.018), (0.002, 0.003, 0.002), sides=8)
        # A fine curved upper lid survives the blink in a feline smile.
        if friendly:
            stripe(
                rim,
                ink,
                [
                    (*optic(-0.054, 0.003, 0.001), 0.002, 0.002),
                    (*optic(-0.039, 0.028, 0.004), 0.004, 0.005),
                    (*optic(-0.016, 0.043, 0.004), 0.005, 0.006),
                    (*optic(0.004, 0.045, 0.004), 0.006, 0.007),
                    (*optic(0.028, 0.036, 0.004), 0.006, 0.007),
                    (*optic(0.048, 0.019, 0.004), 0.006, 0.007),
                    (*optic(0.061, 0.007, 0.004), 0.005, 0.005),
                    (*optic(0.078, 0.012, 0.002), 0.001, 0.001),
                ],
            )
        # A swept eyebrow, coupled to the skin of the forehead.
        stripe(
            brow,
            ink,
            [
                (s * 0.034, 0.135, 0.091, 0.002, 0.003),
                (s * 0.05, 0.126, 0.101, 0.006, 0.007),
                (s * 0.071, 0.112, 0.106, 0.007, 0.008),
                (s * 0.092, 0.102, 0.101, 0.006, 0.007),
                (s * 0.12, 0.092, 0.081, 0.002, 0.002),
            ]
            if friendly
            else [
                (s * 0.025, 0.154, 0.062 - lean, 0.004, 0.004),
                (s * 0.044, 0.149, 0.068 - lean, 0.009, 0.009),
                (s * 0.079, 0.132, 0.083, 0.01, 0.011),
                (s * 0.11, 0.108, 0.094, 0.007, 0.008),
                (s * 0.141, 0.083, 0.088, 0.001, 0.001),
            ],
        )
        if name == 'fizz':
            stripe(
                'Head',
                ink,
                [
                    (s * 0.028, 0.17, 0.011, 0.009, 0.009),
                    (s * 0.054, 0.18, -0.021, 0.009, 0.01),
                    (s * 0.083, 0.189, -0.04, 0.008, 0.01),
                    (s * 0.095, 0.175, -0.073, 0.003, 0.003),
                ],
                (1, 0, 0),
            )
        for i in range(3):
            pad(
                'Head',
                cat.marks,
                (s * (0.053 + i * 0.011), 0.216 + muzzle - 0.003 * i, -0.058 - 0.006 * i),
                (0.0029, 0.003, 0.003),
                sides=6,
            )
        for i in range(3):
            # Sweep separate vibrissae out from the two whisker pads.
            stripe(
                'Head',
                'efd4af' if cat.bib != cat.coat else ink,
                [
                    (s * 0.06, 0.199 + muzzle, -0.062 - i * 0.006, 0.002, 0.0017),
                    (s * 0.102, 0.217 + muzzle, -0.044 - i * 0.017, 0.0018, 0.0016),
                    (s * 0.173, 0.208 + muzzle, -0.04 - i * 0.029, 0.0014, 0.0014),
                    (s * (0.237 - 0.008 * i), 0.176 + muzzle, -0.064 - i * 0.04, 0.0007, 0.0007),
                ],
                sides=5,
            )
        if name in headsets:
            for x, r, c in [
                (0.181, 0.064, ink),
                (0.195, 0.058, headsets[name]),
                (0.21, 0.041, headsets[name]),
            ]:
                pad('Head', c, (s * x, 0.006, -0.012), (0.021, r, r), sides=14)
            for i in range(3):
                a = i * 2 * pi / 3
                pad(
                    'Head',
                    ink,
                    (s * 0.226, 0.006 + 0.031 * cos(a), -0.012 + 0.031 * sin(a)),
                    (0.005, 0.005, 0.005),
                    sides=6,
                )
            stripe(
                'Head',
                ink,
                [
                    (s * 0.191, 0.003, 0.012, 0.021, 0.015),
                    (s * 0.167, 0.005, 0.102, 0.018, 0.012),
                    (s * 0.116, 0.008, 0.161, 0.018, 0.012),
                    (s * 0.063, 0.009, 0.183, 0.017, 0.011),
                    (0, 0.012, 0.189, 0.017, 0.01),
                ],
                (0, 1, 0),
            )
            stripe(
                'Head',
                headsets[name],
                [
                    (s * 0.165, 0.006, 0.12, 0.015, 0.008),
                    (s * 0.115, 0.01, 0.173, 0.015, 0.008),
                    (s * 0.06, 0.01, 0.193, 0.015, 0.008),
                    (0, 0.01, 0.2, 0.015, 0.008),
                ],
                (0, 1, 0),
            )
    if name in headsets:
        stripe(
            'Head',
            ink,
            [
                (0.214, 0.023, -0.021, 0.009, 0.009),
                (0.211, 0.097, -0.06, 0.008, 0.008),
                (0.184, 0.155, -0.092, 0.007, 0.007),
                (0.121, 0.215, -0.097, 0.007, 0.007),
            ],
        )
        pad('Head', ink, (0.12, 0.215, -0.097), (0.033, 0.016, 0.018), (0, 0, -16), 0.81)


def spring(t, pounce):
    # Load through all four pads, extend the wrists in flight and land wrists
    # first. The rump stays higher than the chin while tracking the target.
    if pounce:
        u = max(0, min(1, (t - 0.29) / 0.42))
        pose = crew.leap(20 * u, False, False)
        if 0 < u < 1:
            arc = sin(pi * u)
            pose['lift'] *= 0.51
            pose['Head'] = (-12 * arc, 0, 0)
            for side in ('L', 'R'):
                pose['Shoulder' + side] = (pose['Shoulder' + side][0] + 29 * arc, 0, 0)
                pose['Hip' + side] = (pose['Hip' + side][0] - 23 * arc, 0, 0)
            pose['Tail0'] = (-12 * arc, 0, 0)
            return pose
        t = t / 0.29 if t <= 0.29 else (1 - t) / 0.29
        load = sin(pi * t) ** 2
    else:
        load = sin(pi * t) ** 2
    lift, pitch = -0.133 * load, -9 * load
    pose = {
        'lift': lift,
        'Seat': (pitch, 0, 0),
        'Head': (3 * load, 0, 0),
        'Tail0': (11 * load, 0, 18 * load),
        'Tail1': (-7 * load, 0, -13 * load),
        'Tail2': (-24 * load, 0, 21 * sin(6 * pi * t) * load),
    }
    for side in ('L', 'R'):
        pose['Ear' + side] = (13 * load, 0, 0)
        for points, names, _ in crew.legs:
            fore = points is crew.front
            crew.limb_pose(
                pose, points, names, side, points[-1], pitch, lift, (31 if fore else 52) * load
            )
    return pose


def animate(rig, name, cat, path):
    # Use the shared armature's dialogue, idle and IK contact sampler. Fit
    # distinct strides, low head carriage, tail and seated fold to each cat.
    index = {k: 0 for k in ('Walk', 'Run', 'Idle')}

    def adapt(label, pose):
        if label in index:
            index[label] += 1
        if label in ('Walk', 'Run'):
            t = (index[label] - 1) / 48
            run = label == 'Run'
            pose = crew.gait(t, 1.51 if run else 0.49, 0.137 if run else 0.05, run, False, False)
            # Tuck the outer toes on pickup, then relax into the planted shape.
            for limb in ('ForePaw', 'HindPaw'):
                for side in ('L', 'R'):
                    for i in range(4):
                        key = f'{limb}{side}Toe{i}'
                        curl, _, gather = pose[key]
                        pose[key] = (curl * (1.32 if i in (0, 3) else 1.1), 0, gather * 0.8)
            a = 2 * pi * t
            pose['Head'] = (-6 - 4 * run + 2 * sin(2 * a), sin(a), -2 * cos(a))
            pose['Jaw'] = (-5 if run else 0, 0, 0)
            pose['Chest'] = ((6 if run else 2) * sin(2 * a - 0.9), 3 * sin(a), 4 * cos(a))
            pose['Spine'] = (0, 0, 1.3 * sin(a))
            pose['Tail0'] = (-7 + 3 * cos(2 * a), 0, 8 * sin(a))
            pose['Tail1'] = (5 * sin(a), 0, 9 * sin(a - 0.7))
            pose['Tail2'] = (7 * sin(a), 0, 12 * sin(a - 1.6))
        if label in ('Sit', 'Stand'):
            pitch = pose['Seat'][0]
            progress = pitch / 35
            # Keep the folded thigh clear of the floor on heavy cats.
            if cat.girth > 1:
                pose['lift'] += (cat.girth - 1) * 0.119 * progress
                for side in ('L', 'R'):
                    for points, names, _ in crew.legs:
                        fore = points is crew.front
                        target = Vector(points[-1]).lerp(
                            Vector((0.191 if fore else -0.051, 0.04)), progress
                        )
                        crew.limb_pose(
                            pose,
                            points,
                            names,
                            side,
                            target,
                            pitch,
                            pose['lift'],
                            0 if fore else 68 * progress,
                        )
            parent = crew.Euler((radians(pitch), 0, 0)).to_quaternion()
            for i, yaw in enumerate((62, 122, 165)):
                v = path[i + 1] - path[i]
                angle = atan2(v.z, -v.y) + (0.17 if i == 0 else 0.03)
                target = crew.Euler((angle * progress, 0, radians(yaw) * progress)).to_quaternion()
                pose['Tail' + str(i)] = tuple(map(degrees, (parent.inverted() @ target).to_euler()))
                parent = target
        if label == 'Idle':
            pose['Jaw'] = (-18 if name == 'miso' else 0, 0, 0)
            if name == 'miso':
                # Lead and end on the smiling portrait, then look up at the pilot.
                if index[label] in (1, 2, 30, 31):
                    pose['open'] = 0.035
                pose['BrowL'] = pose['BrowR'] = (0, 0, 0)
                pose['Head'] = (pose['Head'][0] + 4, *pose['Head'][1:])
            pose['Tail0'] = (0, 0, pose['Tail0'][2] * 0.55)
            pose['Tail2'] = (pose['Tail2'][0], 0, pose['Tail2'][2] * 1.61)
        return pose

    crew.animate(rig, cat.size, False, False, adapt=adapt)
    data = rig.animation_data
    # Only export feline actions. A feline pounce uses the 48-frame sample grid.
    for track in list(data.nla_tracks):
        if track.name in ('Controls', 'Stop', 'Blink', 'Climb'):
            action = track.strips[0].action
            data.nla_tracks.remove(track)
            bpy.data.actions.remove(action)

    for label in ('Crouch', 'Pounce'):
        action = bpy.data.actions.new(label)
        data.action = action
        for i in range(49):
            pose = spring(i / 48, label == 'Pounce')
            for joint in rig.pose.bones:
                joint.rotation_euler = tuple(map(radians, pose.get(joint.name, (0, 0, 0))))
                joint.keyframe_insert('rotation_euler', frame=i + 1)
            for shoulder in ('ShoulderL', 'ShoulderR', 'HipL', 'HipR'):
                rig.pose.bones[shoulder].location.y = pose.get(shoulder + 'Slide', 0) * cat.size
                rig.pose.bones[shoulder].keyframe_insert('location', frame=i + 1)
            seat = rig.pose.bones['Seat']
            seat.location.z = pose['lift'] * cat.size
            seat.keyframe_insert('location', frame=i + 1)
        track = data.nla_tracks.new()
        track.name = label
        track.strips.new(label, 0, action)
        data.action = None
        track.mute = True


def build(args):
    crew.reset()
    args.output.mkdir(parents=True, exist_ok=True)
    name = args.id.removeprefix('crew-')
    cat = cast[name]
    body = crew.Skin()
    path = trunk(body, name, cat)
    face(body, name, cat)
    body.vertices = [v * cat.size for v in body.vertices]
    body.joints = {k: (p * cat.size, ancestor) for k, (p, ancestor) in body.joints.items()}
    rig = body.bind(crew.empty('LOD0', parent=crew.empty(args.id)))
    animate(rig, name, cat, path)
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
