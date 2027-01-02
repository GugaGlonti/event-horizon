"""Hearth, North, Gravel and Guile. Original Event Horizon bear studies, MIT.

Blender +Y is forward. Local dimensions below describe the grizzly-sized base
skeleton in metres. Bake the species scale into both skin and joints before export.
"""

import argparse
import json
import sys
from math import acos, atan2, cos, pi, radians, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from crew import Skin, articulate_muzzle, empty, export, preview, reset


def clamp(t):
    return min(1, max(0, t))


def ease(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def dye(a, b, t):
    return ''.join(
        f'{round(mix(int(a[k : k + 2], 16), int(b[k : k + 2], 16), clamp(t))):02x}'
        for k in (0, 2, 4)
    )


# Each forefoot has a short, flexible carpus. The heel of the hind foot
# rests on the ground, unlike the raised hock of the dogs.
hind = [(0, 0.72), (0.136, 0.417), (0, 0.113)]
fore = [(0.045, 1.354), (-0.015, 1.026), (0.052, 0.68)]
sides = [('L', -1), ('R', 1)]
profiles = {
    # scale, girth, coat, mantle, muzzle, paw, uniform, edging, secondary
    'hearth': (0.83, 0.96, '332832', '584041', 'e49b56', '251c28', 'bd4126', 'ffda92', '582528'),
    'north': (1.09, 0.94, 'ecdec5', 'fff6e3', 'fff2dc', 'd4c6b1', '276669', 'ffe3a3', '384960'),
    'guile': (0.695, 0.87, '1d1923', '463039', 'efb578', '231a21', '84273a', 'ffbd63', '3d1c2b'),
    'gravel': (1, 1.08, '743d2d', 'ab6341', 'd99a68', '48262a', '97522d', 'e7b367', '403248'),
}
ink = '211b23'


class BearSkin(Skin):
    # A paw or shoulder moves far from the trunk in a gallop. Keep the
    # coat shading soft there, without a dark imprint from the bind pose.
    def __init__(self):
        super().__init__()
        self.coat = set()

    def sculpt(self, shell, voxel, triangles, pigment, *, face=False):
        start = len(self.vertices)
        # Preserve the knuckle valleys through remeshing, including the crew variants.
        if any('Paw' in joint for joint, _ in shell.groups):
            voxel, triangles = (0.0048, 7100) if getattr(self, 'name', None) == 'guga' else (0.0075, 3200)
        super().sculpt(shell, voxel, triangles, pigment)
        if not face:
            self.coat.update(range(start, len(self.vertices)))

    def dye(self, mesh):
        super().dye(mesh)
        paint = mesh.color_attributes['Livery']
        for i in self.coat:
            color = paint.data[i]
            color.color_srgb = self.colors[i]
            light = 0.93 + 0.07 * self.normals[i].z
            color.color = tuple(c * light for c in color.color[:3]) + (1,)
            self.uv[i] = (0, 1 - light)


def tube(body, joint, tint, path, radius, sides=8):
    body.sweep([(v, r, r, tint, joint) for v, r in zip(path, radius)], sides)


def lock(mesh, joint, tint, root, bend, tip, width, thickness, axis=(1, 0, 0)):
    """A curved tuft pressed into the underlying coat before the voxel union."""
    a, b, c = map(Vector, (root, bend, tip))
    rows = []
    for i, radius in enumerate((0.72, 1, 0.96, 0.73, 0.38, 0.055)):
        t = i / 5
        p = a.lerp(b, t).lerp(b.lerp(c, t), t)
        rows.append((p, width * radius, thickness * radius, tint, joint))
    mesh.sweep(rows, 12, axis)


def ruff(clay, name, at):
    # The flowing edge runs from the temple behind the ear to the throat.
    # Shape the whole cheek first so the tips emerge from one soft mass.
    coat = profiles[name][2]
    reach, fall, fullness = {
        'hearth': (0.312, 0.303, 0.293),
        'north': (0.286, 0.266, 0.272),
        'gravel': (0.32, 0.275, 0.314),
        'guile': (0.248, 0.21, 0.26),
    }[name]
    for _, s in sides:
        clay.form(
            'Head',
            coat,
            at(s * 0.154, -0.047, -0.064),
            (fullness - 0.144, reach * 0.684, 0.178),
            (-16, 0, 0),
            sides=26,
        )
        if name == 'guile':
            # Sleek, close coat with just a fold below the jaw.
            lock(
                clay,
                'Head',
                coat,
                at(s * 0.177, 0.038, -0.012),
                at(s * 0.276, -0.059, -0.122),
                at(s * 0.205, -0.209, -0.186),
                0.085,
                0.076,
            )
            continue
        for x, y, z, drop, spread in [
            (0.174, -1.02, 0.111, 0.37, 0.68),
            (0.224, -0.91, 0.068, 0.58, 0.92),
            (0.197, -1.08, 0.006, 0.79, 0.78),
            (0.207, -0.76, 0.014, 0.94, 1.03),
            (0.213, -0.51, -0.026, 0.81, 0.89),
            (0.188, -0.37, -0.055, 1.01, 0.78),
            (0.162, -0.045, -0.088, 0.9, 0.63),
        ]:
            lock(
                clay,
                'Head',
                coat,
                at(s * x, 0.014, z),
                at(s * fullness * 1.14, reach * y * 0.57 + 0.078, z - 0.091),
                at(s * fullness * spread, reach * y, -fall * drop),
                0.072,
                0.079,
            )
        if name == 'gravel':
            # Short beard framing the lighter lip, clear of the moving chin.
            for j in range(3):
                x = 0.154 - 0.017 * j
                lock(
                    clay,
                    'Head',
                    coat,
                    at(s * x, 0.116, -0.094),
                    at(s * (x + 0.044), 0.131, -0.189),
                    at(s * x, 0.092, -0.243 - 0.018 * cos(j * 3)),
                    0.052,
                    0.046,
                )

    if name in ('hearth', 'gravel', 'north'):
        rise = {'hearth': 0.268, 'gravel': 0.28, 'north': 0.218}[name]
        for j in range(4):
            x = -0.14 + j * 0.065
            lock(
                clay,
                'Head',
                coat,
                at(x, 0.044, 0.161),
                at(x + 0.029, -0.052, rise + 0.032),
                at(x + 0.107, -0.142 - 0.034 * cos(j * 4), rise - 0.019 + 0.029 * sin(j * 4)),
                0.056,
                0.048,
            )


def cheek_fur(body, surface, center, name):
    """Comb curved ridges along the sculpt, from the ear down to the neckline."""
    coat, mantle = profiles[name][2:4]
    # Each parting runs between two angles around the cheek. The broad
    # root lies under the skin and the tip just clears the next layer.
    locks = [
        (0.33, 0.114, -0.84, -0.039, 0.05),
        (-0.06, 0.071, -0.94, -0.112, 0.062),
        (0.21, 0.012, -0.44, -0.196, 0.068),
        (0.52, -0.024, -0.017, -0.207, 0.044),
    ]
    if name == 'guile':
        locks = [(0.51, 0.073, -0.22, -0.064, 0.047)]
    relief = {'hearth': 0.037, 'north': 0.024, 'gravel': 0.039, 'guile': 0.017}[name]
    for _, s in sides:
        for index, (start, high, end, low, width) in enumerate(locks):
            rows = []
            for j in range(10):
                t = j / 9
                a = mix(start, end, t) - 0.126 * sin(t * pi)
                z = mix(high, low, t) + 0.019 * sin(t * pi)
                radial = Vector((s * cos(a), sin(a), 0))
                origin = center + Vector((0, -0.05, z)) + radial * 0.55
                p = surface.ray_cast(origin, -radial)[0]
                if p is None:
                    raise ValueError(f'Missing cheek surface on {name}')
                offset = relief * (0.52 * t**2 - 1.85 * (1 - t) ** 2)
                size = 0.035 + sin(pi * t) ** 0.78 * (1 - 0.41 * t)
                tint = dye(coat, mantle, 0.18 + 0.16 * t + 0.08 * cos(4 * index))
                rows.append((p + radial * offset, relief * size, width * size, tint, 'Head'))
            body.sweep(rows, 10)


def face(body, name):
    _, _, coat, mantle, honey, dark, *_ = profiles[name]
    north, hearth = name == 'north', name == 'hearth'
    guile = name == 'guile'
    width = 1.015 if guile else 0.94 if north else 1 if hearth else 1.07
    length = 0.299 if guile else 0.362 if north else 0.295 if hearth else 0.318
    center = Vector((0, 0.226 if north else 0.157, 1.837 if north else 1.768))

    def at(x, y, z):
        # Curl the mouth corners independently of the jaw opening. The
        # cheek and lip share this shape so they meet again after speech.
        corner = ease((-z - 0.024) * 13) * ease((y - 0.078) * 8)
        corner *= ease(abs(x) * 8)
        z += corner * (0.022 if hearth else -0.018 if guile else -0.012)
        return center + Vector((x * width, y, z))

    def form(mesh, joint, color, xyz, size, angles=(0, 0, 0), shape=1, taper=0, sides=16):
        mesh.form(joint, color, at(*xyz), (size[0] * width, *size[1:]), angles, shape, taper, sides)

    body.bone('Head', at(0, -0.09, -0.185), 'Chest')
    body.bone('Gaze', at(0, 0.205, 0.026), 'Head')
    body.bone('Jaw', at(0, 0.112, -0.103), 'Head')
    clay = Skin()
    form(clay, 'Head', coat, (0, -0.02, 0.006), (0.253, 0.233, 0.236), shape=0.94, sides=32)
    form(clay, 'Head', coat, (0, -0.055, -0.09), (0.252, 0.227, 0.162), shape=0.84, sides=28)
    # Continuous bridge with fuller jowls on the grizzly, and a long,
    # narrow polar snout. The separate lower jaw pivots inside the cheeks.
    clay.sweep(
        [
            (at(0, y, z), w * width, h, coat, 'Head')
            for y, z, w, h in [
                (0.06, -0.031, 0.15, 0.13),
                (0.15, -0.026, 0.155, 0.135),
                (0.193, -0.035, 0.157, 0.124),
                (length - 0.048, -0.045, 0.139, 0.106),
                (length, -0.047, 0.114, 0.089),
                (length + 0.019, -0.043, 0.081, 0.063),
                (length + 0.024, -0.04, 0.024, 0.023),
            ]
        ],
        28,
    )
    for side, sign in sides:
        form(clay, 'Head', coat, (sign * 0.148, 0.053, -0.074), (0.121, 0.15, 0.132), sides=22)
        form(
            clay,
            'Head',
            coat,
            (sign * 0.047, length - 0.022, -0.067),
            (0.084, 0.059, 0.068),
            sides=18,
        )
        form(
            clay,
            'Head',
            coat,
            (sign * 0.121, 0.136, 0.092),
            (0.091, 0.071, 0.058),
            (0, sign * 10, 0),
        )
    ruff(clay, name, at)

    def paint(p):
        x, y, z = p - center
        x = abs(x) / width
        base = dye(
            coat,
            mantle,
            0.23 + 0.44 * z / 0.235 + 0.11 * sin(56 * x + 36 * y + 1.9 * sin(z * 23)),
        )
        if north:
            return dye(base, honey, ease((y - 0.14) * 8))
        mask = (x / (0.195 if hearth else 0.181)) ** 2 + ((z + 0.082) / 0.145) ** 2
        muzzle = ease((y - 0.133) * 19) * ease((1.51 - mask) * 6)
        if hearth:
            badge = ((x - 0.118) / 0.081) ** 2 + ((z - 0.078) / 0.072) ** 2
            muzzle = max(muzzle, 0.96 * ease((1.05 - badge) * 3) * ease((y - 0.12) * 21))
        return dye(base, honey, muzzle)

    # Sculpt the chin and cheek as one continuous volume before opening the lips.
    rows = []
    for y, r, h, z in [
        (0.045, 0.095, 0.069, -0.11),
        (0.119, 0.134, 0.086, -0.117),
        (length - 0.125, 0.142, 0.081, -0.12),
        (length - 0.076, 0.131, 0.079, -0.122),
        (length - 0.039, 0.124, 0.078, -0.125),
        (length - 0.009, 0.111, 0.063, -0.136),
        (length + 0.009, 0.083, 0.047, -0.132),
        (length + 0.017, 0.045, 0.033, -0.122),
        (length + 0.02, 0.009, 0.012, -0.115),
    ]:
        row = []
        for i in range(32):
            a = pi * i / 16
            lift = (0.009 if hearth else 0.004) * cos(a) ** 2
            row.append((at(r * cos(a), y, z - h * sin(a) + lift), honey))
        rows.append(row)
    clay.surface('Head', rows)
    start, first_face = len(body.vertices), len(body.faces)
    body.sculpt(clay, 0.0064, 8100, paint, face=True)

    def lip(x, y):
        corner = min(1, (x / 0.175) ** 2 + (length + 0.03 - y) * 2.25)
        return -0.097 + corner * (0.057 if hearth else -0.037)

    articulate_muzzle(body, start, first_face, center, 1, lip, length - 0.15, 0.075)
    # Cast only against the skull. The high collar already exists in the
    # mesh and would otherwise pull the ends of the fur through its trim.
    surface = BVHTree.FromPolygons(body.vertices, body.faces[first_face:])

    def skin(x, z, offset=0):
        origin = at(x, 0.65, z)
        hit = surface.ray_cast(origin, Vector((0, -1, 0)))[0]
        if hit is None:
            raise ValueError(f'No facial surface at {x},{z}')
        return hit + Vector((0, offset, 0))

    cheek_fur(body, surface, center, name)
    # Dished pinnae. The coloured inner rings share the rim vertices.
    for side, s in sides:
        ear = 'Ear' + side
        body.bone(ear, at(s * 0.169, -0.041, 0.135), 'Head')
        r = 0.071 if guile else 0.069 if north else 0.121 if hearth else 0.088
        base = at(s * 0.203, -0.037, 0.191 if north else 0.208)
        body.surface(
            ear,
            [
                [
                    (
                        base
                        + Vector(
                            (
                                a * r * cos(angle) + s * y * 0.25,
                                y - s * 0.22 * a * r * cos(angle),
                                -b * r * sin(angle),
                            )
                        ),
                        tint,
                    )
                    for angle in (k * pi / 14 for k in range(28))
                ]
                for y, a, b, tint in [
                    (-0.055, 0.23, 0.26, coat),
                    (-0.038, 0.78, 0.85, coat),
                    (-0.015, 0.98, 1.04, mantle),
                    (0.008, 1, 1.03, mantle),
                    (0.027, 0.9, 0.95, mantle),
                    (0.035, 0.76, 0.79, mantle),
                    (0.028, 0.69, 0.72, dark),
                    (0.013, 0.59, 0.63, dark),
                    (0.006, 0.4, 0.43, 'a97762' if north else '5d3538'),
                    (0.003, 0.1, 0.11, 'bb9379' if north else '744443'),
                ]
            ],
        )
        eye = 'Eye' + side
        x = s * (0.125 if north else 0.133)
        z = 0.05 if hearth else 0.047
        p = skin(x, z, 0.004)
        body.bone(eye, p, 'Head')
        normal = Vector((s * 0.39, 0.92, 0.05)).normalized()
        rot = (2, s * (5 if hearth else -21 if guile else -13), -s * 23)
        radius = 0.034 if hearth else 0.033
        body.form(eye, '39242a', p, (radius * 1.54, 0.016, radius * 0.88), rot, sides=20)
        body.form(
            eye,
            'efa43c' if guile else 'd98c4a' if hearth else 'ffdfaf',
            p + normal * 0.006,
            (radius * 1.39, 0.013, radius * 0.71),
            rot,
            sides=18,
        )
        body.form(
            eye,
            '1a141c' if not north else '38474a',
            p + normal * 0.012 + Vector((-s * 0.004, 0.004, 0.001)),
            (radius * 0.59, 0.009, radius * 0.65),
            rot,
            sides=18,
        )
        body.form(
            eye,
            'fffcf0',
            p + normal * 0.024 + Vector((-s * 0.004 - 0.004, 0, 0.007)),
            (0.005, 0.003, 0.005),
            rot,
            sides=10,
        )
        brow = 'Brow' + side
        body.bone(brow, skin(x, 0.101), 'Head')
        points = []
        for i in range(9):
            t = i / 8
            f = 0.067 + 0.123 * t
            h = (
                (0.116 if hearth else 0.087)
                + (0.025 if hearth else 0.011) * sin(pi * t)
                + (0.016 if hearth else -0.072 if guile else -0.047) * (0.5 - t)
            )
            points.append(skin(s * f, h, 0.003))
        body.sweep(
            [
                (
                    v,
                    (0.011 if hearth or north else 0.019) * sqrt(sin(pi * i / 8)) + 0.002,
                    0.010 * sqrt(sin(pi * i / 8)) + 0.0015,
                    '735947' if north else '362128' if not hearth else '251823',
                    brow,
                )
                for i, v in enumerate(points)
            ],
            10,
            (0, 0, 1),
        )
        if hearth:
            # The smiling eyelid keeps its bow when the eye closes.
            arch = []
            for i in range(13):
                t = i / 12
                u = 0.083 + 0.101 * t
                arch.append(skin(s * u, 0.048 + 0.021 * sin(pi * t), 0.008))
            tube(body, 'Head', ink, arch, [0.001 + 0.006 * sin(pi * i / 12) for i in range(13)])
        if name == 'gravel' and s > 0:
            for a, b in [((0.083, -0.009), (0.12, -0.077)), ((0.091, -0.049), (0.115, -0.037))]:
                tube(
                    body,
                    'Head',
                    '71372d',
                    [
                        skin(mix(a[0], b[0], t), mix(a[1], b[1], t), 0.001)
                        for t in (0, 0.25, 0.5, 0.75, 1)
                    ],
                    [0.001, 0.004, 0.005, 0.004, 0.001],
                )
    # Nose leather, recessed nares and a soft lower lip.
    form(
        body,
        'Head',
        ink,
        (0, length + 0.015, 0.002),
        (0.071, 0.039, 0.044),
        shape=0.79,
        taper=-0.24,
        sides=22,
    )
    for _, s in sides:
        form(
            body,
            'Head',
            '0c0a10',
            (s * 0.042, length + 0.052, 0.004),
            (0.015, 0.006, 0.009),
            (0, s * 18, -s * 20),
            sides=12,
        )
    form(body, 'Head', '51434a', (0, length + 0.048, 0.033), (0.038, 0.004, 0.005), sides=12)
    tube(
        body,
        'Head',
        ink,
        [skin(0, z, 0.002) for z in (-0.027, -0.05, -0.074, -0.098)],
        [0.002, 0.003, 0.003, 0.003],
    )


# Width and the two edges in the sagittal plane, in metres. After the
# 90-degree pitch into a gallop the rear edge becomes the bear's topline.
# Keep the haunches over the seat pivot and fit the collar to the withers.
barrels = {
    # Low, rounded haunches, narrowing into the rescue cowl.
    'hearth': [
        (0.45, 0.227, -0.218, 0.193),
        (0.556, 0.367, -0.349, 0.329),
        (0.716, 0.435, -0.39, 0.413),
        (0.875, 0.478, -0.391, 0.484),
        (1.002, 0.46, -0.349, 0.492),
        (1.142, 0.404, -0.317, 0.431),
        (1.244, 0.352, -0.29, 0.357),
        (1.404, 0.324, -0.241, 0.316),
        (1.547, 0.266, -0.174, 0.281),
        (1.693, 0.182, -0.094, 0.263),
    ],
    # Broad rump, tucked flank, long wedge from the ribs to the polar skull.
    'north': [
        (0.45, 0.198, -0.198, 0.162),
        (0.556, 0.309, -0.315, 0.282),
        (0.715, 0.391, -0.37, 0.327),
        (0.84, 0.379, -0.346, 0.338),
        (0.991, 0.347, -0.321, 0.351),
        (1.163, 0.384, -0.317, 0.384),
        (1.291, 0.361, -0.282, 0.355),
        (1.416, 0.315, -0.254, 0.31),
        (1.558, 0.275, -0.205, 0.29),
        (1.707, 0.236, -0.133, 0.317),
        (1.833, 0.188, -0.076, 0.335),
    ],
    # Wide breast and a pronounced dorsal hump above the shoulder blades.
    'gravel': [
        (0.45, 0.211, -0.184, 0.172),
        (0.558, 0.342, -0.281, 0.305),
        (0.72, 0.409, -0.315, 0.377),
        (0.887, 0.419, -0.331, 0.416),
        (1.038, 0.447, -0.396, 0.417),
        (1.176, 0.46, -0.471, 0.396),
        (1.296, 0.439, -0.493, 0.356),
        (1.433, 0.377, -0.419, 0.294),
        (1.542, 0.329, -0.279, 0.287),
        (1.658, 0.243, -0.142, 0.301),
    ],
    # Compact sun bear, close-cropped flanks and a high crescent.
    'guile': [
        (0.45, 0.163, -0.147, 0.14),
        (0.563, 0.256, -0.228, 0.249),
        (0.701, 0.307, -0.281, 0.265),
        (0.844, 0.295, -0.254, 0.25),
        (0.976, 0.298, -0.233, 0.274),
        (1.123, 0.329, -0.25, 0.322),
        (1.251, 0.349, -0.27, 0.341),
        (1.398, 0.308, -0.267, 0.29),
        (1.523, 0.252, -0.206, 0.27),
        (1.672, 0.196, -0.118, 0.248),
    ],
}


def barrel(clay, name, coat):
    # Level rings avoid pinching the neck where its centre moves forward.
    stations = [(0.402, 0.065, -0.065, 0.065), *barrels[name]]
    rows = []
    for z, width, back, chest in stations:
        row = []
        for i in range(40):
            a = 2 * pi * i / 40
            y = mix(back, chest, (sin(a) + 1) / 2)
            row.append((Vector((width * cos(a), y, z)), coat))
        rows.append(row)
    clay.surface('Chest', rows)
    if name == 'guile':
        return
    # The flanks hang in uneven waves, distinct from the moving thighs.
    for _, s in sides:
        for i in (3, 4, 5):
            z, width, back, chest = stations[i]
            for j in range(3):
                a = -0.74 + 0.73 * j
                y = mix(back, chest, (sin(a) + 1) / 2)
                x = s * width * cos(a)
                fall = 0.178 + 0.027 * sin(4 * i + j * 2)
                extra = 0.037 if name == 'hearth' else 0.035
                lock(
                    clay,
                    'Chest',
                    coat,
                    (0.774 * x, 0.753 * y, z + 0.032),
                    (x + s * extra, 1.12 * y, z - 0.052),
                    (0.92 * x, y - 0.024, z - fall),
                    0.101,
                    0.072,
                    axis=(0, 1, 0),
                )
    if name == 'gravel':
        # The hump is a rounded shelf over the scapulae, tapering into
        # the waist. Let just the trailing hairs break the line of the back.
        clay.form('Chest', coat, (0, -0.272, 1.193), (0.354, 0.226, 0.318), (-12, 0, 0), sides=28)
        for i in (-2, -1, 0, 1, 2):
            a = 0.36 * i
            lock(
                clay,
                'Chest',
                coat,
                (0.32 * sin(a), -0.366 * cos(a), 1.299),
                (0.454 * sin(a), -0.512 * cos(a), 1.172),
                (0.428 * sin(a), -0.413 * cos(a), 1.013 + 0.041 * sin(i * 4.1)),
                0.089,
                0.066,
            )


def trunk(body, name):
    _, girth, coat, mantle, honey, _, suit, trim, leather = profiles[name]
    body.bone('Seat', Vector((0, 0, 0.72)))
    body.bone('Chest', Vector((0, 0, 0.72)), 'Seat')
    body.bone('Tail', Vector((0, -0.275, 0.676)), 'Seat')
    tail = {'north': 0.079, 'gravel': 0.074, 'hearth': 0.071, 'guile': 0.049}[name]
    body.form(
        'Tail',
        coat,
        (0, -0.356 if name == 'hearth' else -0.283, 0.65),
        (tail, tail * 1.12, tail * 1.18),
        (-18, 0, 0),
    )
    clay = Skin()
    barrel(clay, name, coat)

    def paint(p):
        x, y, z = p
        u = 0.13 + 0.21 * (z - 0.6) + 0.084 * sin(53 * x + 27 * y + 1.6 * sin(z * 22))
        bib = (
            ease((y - 0.18) * 8)
            * ease((z - 0.96) * 10)
            * ease((0.235 - abs(x) + 0.035 * sin(z * 23)) * 10)
        )
        if name == 'guile':
            # Sun bears have a pale crescent between the forelimbs.
            bib = (
                ease((y - 0.145) * 10)
                * ease((0.229 - abs(x)) * 22)
                * ease((0.064 - abs(z - 0.939 - 3.42 * x * x)) * 20)
            )
            return dye(dye(coat, mantle, u), 'ffba58', bib)
        return dye(dye(coat, mantle, u), honey, (0.06 if name == 'hearth' else 0.29) * bib)

    body.sculpt(clay, 0.012, 4800, paint)
    # Curved rescue cowl, ice collar and tow harness. Keep piping in the
    # actual band so there are no floating trim strips around the neck.
    rings = [
        (1.212, 0.358, 0.316, leather),
        (1.223, 0.392, 0.351, leather),
        (1.24, 0.4, 0.357, leather),
        (1.255, 0.4, 0.357, suit),
        (1.316, 0.39, 0.353, suit),
        (1.401, 0.358, 0.322, suit),
        (1.45, 0.335, 0.302, suit),
        (1.455, 0.341, 0.308, leather),
        (1.473, 0.342, 0.305, leather),
        (1.488, 0.341, 0.304, trim),
        (1.505, 0.341, 0.304, trim),
        (1.516, 0.337, 0.301, leather),
        (1.54, 0.326, 0.293, leather),
        (1.553, 0.311, 0.278, trim),
        (1.553, 0.288, 0.256, trim),
        (1.52, 0.243, 0.22, leather),
    ]
    rows = []
    for z, w, d, color in rings:
        row = []
        for j in range(48):
            a = 2 * pi * j / 48
            x, y = cos(a), sin(a)
            fall = max(0, y) ** 5
            back = 0
            if name == 'gravel':
                # Nest the hem of the tow harness under the high withers.
                back = (0.092 - 0.076 * ease((z - 1.31) * 4)) * max(0, -y) ** 2
            hem = ease((1.42 - z) * 5)
            spread = {'hearth': 0.034, 'gravel': 0.031, 'north': 0.012, 'guile': 0.01}[name]
            # Turned-up collar points taper down behind each ear.
            peak = {'guile': 1.18, 'gravel': 0.68, 'hearth': 0.51, 'north': 0}[name]
            flare = ease((z - 1.42) * 9) * (1 - fall) * peak * (0.62 + 0.55 * abs(x) ** 6)
            if name == 'hearth' and z >= 1.488:
                color = 'ffdb9c' if z >= 1.52 else '922d19'
            if name == 'gravel' and z >= 1.45:
                color = 'b2663c' if z > 1.49 else '512c2c'
            if name == 'guile' and z >= 1.45:
                color = 'eeb56a' if 1.505 < z < 1.54 else '6b202c'
            if name == 'north' and z >= 1.45:
                color = '495875' if z < 1.54 else '263142'
            row.append(
                (
                    Vector(
                        (
                            x * (w * girth + 0.092 * flare + spread * hem),
                            0.017
                            + y * (d + 0.086 * flare + spread * hem * (1 - fall))
                            - back
                            + 0.025 * fall,
                            z + 0.139 * flare - fall * (0.085 if name != 'north' else 0.045),
                        )
                    ),
                    color,
                )
            )
        rows.append(row)
    body.surface('Chest', rows)

    # Panel and hardware follow the front curve.
    def panel(color, x, y, z, w, d, h, angle=0):
        body.form('Chest', color, (x, y, z), (w, d, h), (12, 0, angle), 0.34, 0, 12)

    z = 1.332 if name != 'north' else 1.37
    panel(ink, 0, 0.36, z, 0.088, 0.028, 0.074)
    panel(trim, 0, 0.38, z + 0.003, 0.078, 0.018, 0.064)
    panel(leather, 0, 0.394, z + 0.006, 0.061, 0.012, 0.048)
    if name == 'hearth':
        panel('ffeacb', 0, 0.409, z + 0.009, 0.04, 0.005, 0.013)
        panel('ffeacb', 0, 0.41, z + 0.009, 0.014, 0.005, 0.038)
        panel('393840', -0.202, 0.324, 1.344, 0.062, 0.032, 0.082, 28)
        for i in range(4):
            panel('9d9c88', -0.221, 0.363 - i * 0.004, 1.315 + i * 0.021, 0.043, 0.005, 0.004, 28)
    elif name == 'north':
        for s in [-1, 1]:
            for i in range(3):
                panel(
                    trim,
                    s * (0.184 + 0.027 * i),
                    0.327 - 0.018 * i,
                    1.331,
                    0.009,
                    0.012,
                    0.048,
                    -s * 36,
                )
        panel('b09879', 0, 0.367, 1.454, 0.065, 0.012, 0.042)
        panel('283347', 0, 0.378, 1.454, 0.045, 0.009, 0.027)
    elif name == 'guile':
        for s in [-1, 1]:
            panel(leather, s * 0.36, 0.073, 1.468, 0.14, 0.114, 0.026)
            panel(trim, s * 0.36, 0.073, 1.484, 0.135, 0.109, 0.017)
            panel(suit, s * 0.36, 0.073, 1.498, 0.122, 0.095, 0.012)
            body.form(
                'Chest',
                trim,
                (s * 0.186, 0.336, 1.321),
                (0.043, 0.023, 0.043),
                (0, 0, -s * 31),
                sides=16,
            )
            panel(leather, s * 0.195, 0.351, 1.328, 0.018, 0.01, 0.018, -s * 31)
        panel(trim, 0, 0.409, z + 0.009, 0.032, 0.006, 0.029)
        panel('b32a42', 0, 0.417, z + 0.009, 0.021, 0.005, 0.021)
    else:
        for s in [-1, 1]:
            panel(leather, s * 0.211, 0.317, 1.334, 0.071, 0.022, 0.13, -s * 32)
            panel(trim, s * 0.219, 0.339, 1.325, 0.079, 0.014, 0.043, -s * 32)
            panel(ink, s * 0.226, 0.349, 1.326, 0.056, 0.01, 0.025, -s * 32)
        panel('cab178', 0, 0.409, z + 0.008, 0.035, 0.005, 0.009)


def limbs(body, name):
    for front, chain, labels in [
        (True, fore, ['Shoulder', 'Elbow', 'ForePaw']),
        (False, hind, ['Hip', 'Stifle', 'HindPaw']),
    ]:
        for side, s in sides:
            limb(body, name, front, chain, labels, side, s)


def limb_coat(clay, name, x, s, upper, lower, front):
    if name == 'guile':
        return
    coat = profiles[name][2]
    shag = {'hearth': 0.037, 'gravel': 0.061, 'north': 0.034}[name]
    if front:
        # Rounded shoulder mantle, swept back from the moving elbow.
        radius = {'hearth': 0.168, 'gravel': 0.211, 'north': 0.161}[name]
        for j in range(6):
            a = -1.86 + 0.59 * j
            dx, dy = s * cos(a), sin(a)
            length = radius + shag * (0.57 + 0.39 * sin(j * 4))
            lock(
                clay,
                upper,
                coat,
                (x + dx * radius * 0.52, 0.015 + dy * radius * 0.54, 1.361),
                (x + dx * length, dy * length, 1.263),
                (
                    x + dx * (radius - 0.028),
                    dy * (radius - 0.01) - 0.034,
                    1.08 + 0.031 * sin(j * 4.3),
                ),
                0.091,
                0.073,
            )
    else:
        for j in range(4):
            a = -1.52 + 0.54 * j
            dx, dy = s * cos(a), sin(a)
            lock(
                clay,
                upper,
                coat,
                (x + 0.124 * dx, 0.052 + 0.147 * dy, 0.736),
                (x + dx * (0.172 + shag), 0.056 + 0.244 * dy, 0.607),
                (x + 0.171 * dx, 0.053 + 0.183 * dy, 0.471 + 0.031 * sin(j * 4)),
                0.086,
                0.072,
            )
    # Short feathering above the wrist and ankle. Stay above the foot joint
    # so the rolling pads remain the contact surface.
    z = fore[-1][1] if front else hind[-1][1]
    for j in range(5):
        a = -1.64 + 0.72 * j
        dx, dy = s * cos(a), sin(a)
        r = 0.124 + shag * 0.52 + (0.015 if name == 'north' else 0)
        lock(
            clay,
            lower,
            coat,
            (x + 0.077 * dx, 0.027 + 0.068 * dy, z + 0.241),
            (x + dx * r, 0.044 + dy * r * 0.82, z + 0.16),
            (x + dx * r, 0.042 + dy * r * 0.82, z + 0.077 + 0.02 * sin(j * 3.7)),
            0.07,
            0.057,
        )


def limb(body, name, front, chain, labels, side, s):
    _, girth, coat, mantle, _, dark, *_ = profiles[name]
    a, b, c = [label + side for label in labels]
    x = s * (0.33 if front else 0.197) * girth
    for (y, z), joint, parent in zip(chain, [a, b, c], ['Chest' if front else 'Seat', a, b]):
        body.bone(joint, Vector((x, y, z)), parent)
    clay = Skin()
    for y, z, r, d, h, bone, pitch in (
        [
            (0.02, 1.288, 0.177, 0.196, 0.222, -1, 0),
            (0.015, 1.164, 0.164, 0.175, 0.24, 0, -11),
            (-0.005, 0.98, 0.14, 0.155, 0.177, 1, 0),
            (0.025, 0.85, 0.132, 0.138, 0.216, 1, 11),
            (0.051, 0.703, 0.119, 0.122, 0.113, 2, 0),
        ]
        if front
        else [
            (0.022, 0.647, 0.213, 0.25, 0.257, 0, 0),
            (0.079, 0.511, 0.188, 0.223, 0.223, 0, 22),
            (0.116, 0.405, 0.165, 0.183, 0.182, 1, 0),
            (0.066, 0.287, 0.141, 0.15, 0.204, 1, -17),
            (0.012, 0.166, 0.126, 0.124, 0.114, 2, 0),
        ]
    ):
        bulk = {'north': 1.06, 'hearth': 1.05, 'gravel': 1.01, 'guile': 0.902}[name]
        if front:
            shoulder = ease((z - 0.8) * 2.8)
            bulk += (
                shoulder * {'north': -0.06, 'guile': 0.045, 'gravel': 0.205, 'hearth': -0.09}[name]
            )
        clay.form(
            a if bone <= 0 else b if bone == 1 else c,
            coat,
            (x, y, z),
            (r * girth * bulk, d * bulk, h),
            (pitch, 0, 0),
            sides=18,
        )

    limb_coat(clay, name, x, s, a, b, front)

    def paint(p):
        t = clamp((chain[0][1] - p.z) / 0.61)
        return dye(
            dye(coat, mantle, 0.19 + 0.104 * sin(43 * p.x + 26 * p.y + 1.65 * sin(17 * p.z))),
            dark,
            t * t,
        )

    y, z = chain[-1]
    # Fuse the carpus and the five metacarpals into the coat. Stagger the
    # knuckles across the paw, with a shorter thumb on the inside.
    guga = getattr(body, 'name', None) == 'guga'
    clay.form(c, dark, (x, y + 0.044, z - 0.016), (0.128, 0.118, 0.087), shape=0.82, sides=20)
    toes = []
    for i in range(-2, 3):
        bone = c + 'Toe' + str(i + 2)
        dx = s * i * 0.051
        dy = 0.18 - 0.008 * i * i + i * 0.003
        body.bone(bone, Vector((x + dx * 0.86, y + dy - 0.066, z - 0.041)), c)
        width = 0.0295 - 0.001 * abs(i)
        clay.form(
            bone,
            dark,
            (x + dx, y + dy, z - 0.049),
            (width, 0.073, 0.059 - 0.002 * abs(i)),
            (-9, 0, -s * i * 3),
            sides=16,
        )
        toes.append((bone, dx, dy, width))
    start = len(body.vertices)
    body.sculpt(clay, 0.0105, 3000, paint)
    if guga:
        # Copper guard hairs catch light over the knuckles. Darken the
        # channels and nail beds without drawing hard lines across the wrist.
        for i in range(start, len(body.vertices)):
            p = body.vertices[i]
            reach = p.y - y + 0.008 * ((p.x - x) / 0.051) ** 2
            weight = ease((reach - 0.099) / 0.1) * ease((z + 0.07 - p.z) / 0.055)
            if weight:
                ridge = 0.5 + 0.5 * cos((p.x - x) * 2 * pi / 0.052)
                tone = dye('391922', 'a8542d', ridge * ease((0.26 - reach) / 0.075))
                rgb = tuple(v / 255 for v in bytes.fromhex(tone)) + (1,)
                body.colors[i] = tuple(mix(a, b, weight) for a, b in zip(body.colors[i], rgb))

    # Compressed pad surfaces share the same contact plane in the bind pose.
    pad = '654443' if name == 'north' else '462329' if guga else '341f29'

    def cushion(bone, dx, dy, w, d):
        body.sweep(
            [
                ((x + dx, y + dy, z + dz), w * k, d * k, dye(pad, ink, t), bone)
                for dz, k, t in [
                    (-0.113, 0.69, 0.14),
                    (-0.11, 0.93, 0),
                    (-0.101, 1, 0.17),
                    (-0.087, 0.7, 0.45),
                ]
            ],
            16 if guga else 8,
        )

    cushion(c, 0, 0.051, 0.103, 0.074)
    for bone, dx, dy, width in toes:
        cushion(bone, dx, dy + 0.008, width * 0.86, 0.042)
        # Warm, striated keratin on the grizzlies. The dark sheath grows
        # from inside each toe and the tip curves down clear of the pad.
        horn = 'eebf7e' if guga else 'bc9069' if name == 'gravel' else '695056'
        claw = []
        for reach, drop, r, light in [
            (0.043, 0.045, 0.015, 0.1),
            (0.063, 0.038, 0.016, 0.43),
            (0.074, 0.037, 0.014, 0.73),
            (0.091, 0.042, 0.011, 0.86),
            (0.103, 0.055, 0.007, 0.96),
            (0.111, 0.074, 0.0015, 1),
        ]:
            center = (x + dx * (1 + reach * 0.8), y + dy + reach * (1 if front else 0.88), z - drop)

            def glint(u, v, t=light):
                return dye(ink, horn, t * (0.84 - 0.16 * v))

            claw.append((center, r * 0.87, r, glint, bone))
        body.sweep(claw, 16 if guga else 8)


def rotate(point, a):
    y, z = point
    return Vector((y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)))


def solve(pose, front, side, origin, tilt, target, pitch):
    """Two-link solve in the sagittal plane, with opposite elbow and knee folds."""
    a, b, c = map(Vector, fore if front else hind)
    labels = ('Shoulder', 'Elbow', 'ForePaw') if front else ('Hip', 'Stifle', 'HindPaw')
    root = origin + rotate(a - Vector(hind[0]), tilt)
    delta = Vector(target) - root
    u, v = (b - a).length, (c - b).length
    bend = (1 if front else -1) * acos(
        max(-1, min(1, (delta.length_squared - u * u - v * v) / (2 * u * v)))
    )

    def angle(p):
        return atan2(p.x, -p.y)

    alpha = angle(delta) - atan2(v * sin(bend), u + v * cos(bend))
    first = alpha - angle(b - a)
    second = alpha + bend - angle(c - b)
    for label, q in zip(labels, (first - tilt, second - first, pitch - second)):
        pose[label + side] = (q, 0, 0)


def motion(name, clip, t):
    """A seated rest and two distinct locomotion cycles. Distances are in metres."""
    pose = {}
    f = 2 * pi * t
    phase = {'hearth': 0, 'gravel': 0.9, 'north': 1.72, 'guile': 3.3}[name]
    breath = sin(f * 2 + phase)
    talk = clip in ('Talk', 'Happy', 'Angry', 'Laugh', 'Stressed', 'Serious')
    strength = {
        'Happy': 0.85,
        'Angry': 1,
        'Serious': 0.48,
        'Stressed': 0.78,
        'Talk': 0.58,
        'Laugh': 1,
    }.get(clip, 0)
    pulse = sin(f * 4) ** 2 if clip == 'Laugh' else sin(f * 5 + 0.42 * sin(f * 2)) ** 2
    speak = strength * pulse * (0.66 - 0.34 * cos(f))
    sit = (
        1 if clip == 'Idle' else ease(t) if clip == 'Sit' else 1 - ease(t) if clip == 'Stand' else 0
    )
    run = clip == 'Run'
    walk = clip == 'Walk'
    turning = clip == 'Turn'
    amount = sin(pi * t) ** 2
    height = 0.715 + 0.006 * breath
    shift = -0.018
    tilt = -0.095 + 0.012 * breath
    pitch = 0.018 * breath
    yaw = 0.105 * sin(f + phase)
    roll = 0.035 * cos(f)
    jaw = 0.013 + 0.013 * breath
    if sit or clip in ('Sit', 'Stand'):
        height = mix(height, 0.324 + 0.001 * breath, sit)
        shift = mix(shift, -0.134, sit)
        tilt += 0.079 * sit - 0.24 * 4 * sit * (1 - sit)
        pitch += sit * (0.064 * sin(f + 0.6) + 0.01)
        yaw += sit * 0.21 * sin(f)
        roll += sit * 0.086 * sin(f * 2)
    if walk or turning:
        height = 0.692 - 0.037 * cos(2 * f)
        tilt -= 0.077 + 0.035 * cos(2 * f)
        pitch += 0.04 * cos(2 * f)
        yaw += 0.10 * sin(f) if walk else 0.48 + 0.1 * sin(f)
    if clip == 'Listen':
        pitch += 0.17 * amount
        roll += 0.23 * amount
        yaw += 0.31 * sin(f)
    if talk:
        tilt -= 0.058 * speak
        yaw += 0.12 * sin(f * 2)
        jaw += speak * (0.48 if clip == 'Laugh' else 0.34)
        pitch += 0.084 * speak + (
            0.18 * amount if clip == 'Laugh' else -0.16 * amount if clip == 'Angry' else 0
        )
        roll += 0.13 * amount if clip in ('Talk', 'Happy', 'Stressed') else 0
        if clip == 'Laugh':
            height += 0.026 * speak
            tilt += 0.17 * amount
    if run:
        # Gather, drive with the hind legs, extend, catch on the forelegs.
        shift = -0.336
        height = 0.638 - 0.037 * cos(f - 0.51) + 0.012 * sin(f * 2)
        tilt = radians(-90) + 0.118 * cos(f - 0.51)
        pitch = 0.037 * sin(f) - 0.04
        yaw = 0.022 * sin(f)
        roll = 0.021 * cos(f)
        jaw = 0.13 + 0.035 * sin(f)
    if clip == 'Brace':
        shift, height, tilt, pitch, yaw = -0.31, 0.647, radians(-89), -0.012, 0
    if clip == 'Jump':
        height = 0.689 + 0.42 * amount
        tilt = -0.16 - 0.24 * amount
        pitch = 0.23 * sin(f)
        yaw = 0
    if name == 'hearth':
        jaw += sit * (0.53 + 0.035 * breath)
        pitch += 0.035 * sit
    if name == 'guile':
        pitch -= 0.055 * sit
    if name != 'hearth':
        jaw *= 1 - sit
    pose['root'] = (0, shift, height - 0.72)
    # Transfer weight over the supporting hind leg during upright steps.
    sway = -0.084 * sin(f) if walk or turning else 0
    pose['Chest'] = (tilt, sway, 0)
    pose['Head'] = (pitch - tilt, roll, yaw)
    pose['Jaw'] = (-jaw, 0, 0)
    pose['Tail'] = (0.17 * sin(f * 2), 0, 0.19 * sin(f * 3))
    pose['breath'] = 1 if run else 1 + 0.013 * breath + 0.012 * speak
    blink = max(0, 1 - abs(t - 0.27) / 0.044, 1 - abs(t - 0.783) / 0.038)
    if run or walk or clip in ('Jump', 'Turn'):
        blink = 0
    pose['open'] = max(0.055, 1 - 0.94 * blink - (0.45 * speak if clip == 'Laugh' else 0))
    if name == 'hearth':
        pose['open'] *= 1 - 0.98 * sit
    for side, s in sides:
        beat = sin(f + 0.55 * s)
        pose['Ear' + side] = (
            0.077 * beat + 0.22 * speak,
            s * 0.1 * sin(2 * f),
            s * 0.13 * cos(f * 3 + phase),
        )
        attitude = {'Angry': -0.3, 'Happy': 0.19, 'Stressed': 0.35, 'Serious': -0.12}.get(clip, 0)
        pose['Brow' + side] = (0, s * (attitude * amount + 0.07 * beat), 0)
        for front in (False, True):
            if run:
                # The two paw pairs have separate leads and brief suspension.
                u = (t - (0.5 if front else 0) - s * 0.048) % 1
                stance = 0.275
                swing = clamp((u - stance) / (1 - stance))
                advance = 2.34 * (stance / 2 - u + ease(swing))
                home = 0.315 if front else -0.35
                lift = sin(pi * swing) ** 2
                y = home + advance
                z = 0.113 + (0.245 if front else 0.205) * lift
                foot = -0.69 * sin(2 * pi * swing) * lift
            elif front:
                y = shift + 0.36 + 0.035 * beat
                z = height + 0.177 + 0.033 * breath
                foot = -1.24 + 0.085 * beat
                if sit or clip in ('Stand', 'Sit'):
                    y = mix(y, 0.359 + 0.008 * beat, sit)
                    z = mix(z, 0.519 + 0.008 * breath, sit)
                    foot = mix(foot, -1.03, sit)
                if walk or turning:
                    y = 0.297 + s * 0.132 * cos(f)
                    z = height + 0.115 + 0.046 * s * sin(f)
                    foot = -1.28 + 0.28 * s * cos(f)
                if talk or clip == 'Listen':
                    gesture = amount * (
                        0.95 if s < 0 or clip in ('Happy', 'Laugh', 'Stressed') else 0.24
                    )
                    y += gesture * (0.155 + 0.046 * sin(f * 2))
                    z += gesture * (0.28 + 0.127 * speak + 0.065 * beat)
                    foot += gesture * (1.15 + 0.28 * sin(f * 2))
                if clip == 'Jump':
                    y += 0.235 * amount
                    z += 0.22 * amount
                    foot += 0.98 * amount
            else:
                # Shift one hind paw in ahead of the other. The heel,
                # rather than the toe tips, carries the seated weight.
                fold = clamp(sit + s * 0.12 * sin(pi * sit))
                y = mix(-0.045, 0.472, fold)
                z = 0.113
                foot = 0.46 * fold
                if walk or turning:
                    u = (t + (0.5 if s > 0 else 0)) % 1
                    swing = clamp((u - 0.59) / 0.41)
                    y = -0.052 + (0.72 if walk else 0.16) * (0.295 - u + ease(swing))
                    z += 0.117 * sin(pi * swing) ** 2
                    foot = -0.37 * sin(2 * pi * swing) * sin(pi * swing) ** 2
                if clip == 'Jump':
                    z += 0.42 * amount + 0.12 * amount
                    y += 0.14 * amount
                    foot = -0.64 * amount
            if clip == 'Brace':
                y, z, foot = (0.326 if front else -0.35), 0.113, 0
            pose[('fore' if front else 'hind') + side] = (y, z, foot)
    return pose


def study(name, frame):
    # At 30 Hz, overlap the ends of successive actions. Blend paw goals
    # before solving the joints so supporting heels don't arc through the floor.
    def part(label, start, length, speed=1):
        return motion(name, label, clamp((frame - start) / length) * speed)

    def cross(a, b, start, end):
        t = ease((frame - start) / (end - start))
        return {
            key: tuple(mix(x, y, t) for x, y in zip(v, b[key]))
            if isinstance(v, tuple)
            else mix(v, b[key], t)
            for key, v in a.items()
        }

    resting = part('Idle', 0, 36, 0.33)
    rise = part('Stand', 32, 32)
    if frame < 58:
        return cross(resting, rise, 25, 38)
    walk = part('Walk', 58, 64, 2)
    if frame < 110:
        return cross(rise, walk, 58, 70)
    brace = motion(name, 'Brace', 0)
    if frame < 132:
        return cross(walk, brace, 110, 132)
    gallop = part('Run', 132, 90, 5)
    if frame < 211:
        return cross(brace, gallop, 132, 142)
    if frame < 222:
        return cross(gallop, brace, 211, 222)
    greet = part(
        {'north': 'Serious', 'gravel': 'Talk', 'hearth': 'Happy', 'guile': 'Laugh'}[name], 239, 68
    )
    if frame < 301:
        return cross(brace, greet, 222, 244)
    lower = part('Sit', 306, 36)
    if frame < 338:
        return cross(greet, lower, 301, 312)
    return cross(lower, motion(name, 'Idle', (frame - 360) / 120), 338, 349)


def sample(name, label, i, frames):
    pose = study(name, i) if label == 'Study' else motion(name, label, i / frames)
    _, shift, lift = pose['root']
    origin = Vector((shift, lift + 0.72))
    for side, _ in sides:
        for front in (False, True):
            y, z, foot = pose[('fore' if front else 'hind') + side]
            solve(pose, front, side, origin, pose['Chest'][0] if front else 0, (y, z), foot)
            paw = ('ForePaw' if front else 'HindPaw') + side
            flex = ease((z - 0.12) / 0.12)
            for digit in range(5):
                pose[paw + 'Toe' + str(digit)] = (-flex * (0.15 + 0.026 * digit), 0, 0)
    return pose


def animate(rig, name, scale):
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
            pose = sample(name, label, i, frames)
            for bone in bones:
                bone.rotation_euler = pose.get(bone.name, (0, 0, 0))
                bone.keyframe_insert('rotation_euler', frame=i + 1)
            bones['Seat'].location = Vector(pose['root']) * scale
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
    name = args.id.removeprefix('crew-')
    scale = profiles[name][0]
    body = BearSkin()
    trunk(body, name)
    face(body, name)
    limbs(body, name)
    body.vertices = [p * scale for p in body.vertices]
    body.joints = {k: (p * scale, parent) for k, (p, parent) in body.joints.items()}
    rig = body.bind(empty('LOD0', parent=empty(args.id)))
    animate(rig, name, scale)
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
