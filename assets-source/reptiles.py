"""Event Horizon reptile cast, original models and motion. MIT.

The portraits under public/assets/characters/reptiles are the colour and costume
keys. All animals face Blender +Y, with the ground at Z=0. Distances are in
metres at the common study size before each species' final scale is applied.
"""

import argparse
import json
import sys
from math import acos, atan2, cos, degrees, exp, pi, radians, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from crew import Skin, empty, export, preview, reset, signed

# Coat, throat, markings, iris, uniform, piping, head width, snout, brow pitch, scale.
cast = {
    "glint": ("ffb353 ffe3ab 603323 854727 283344 f59532", 1.01, 0.245, 7, 0.66),
    "bastion": ("af9063 e0bb80 775538 543119 822838 e8b75b", 1.01, 0.262, -9, 1.39),
    "skid": ("37364c ffd18e f8bc6f da6324 b24215 ffb438", 0.89, 0.325, -15, 1.02),
    "silt": ("716455 d9b48e 4b4039 ffc45f 193734 d7ae59", 1.09, 0.389, -22, 1.56),
    "plumbline": ("267575 f0be6d f9c25e e89d24 232f37 ff8d1a", 0.94, 0.236, -13, 0.80),
    "keels": ("df9c50 ffcb7c 64332a 5a2a19 18243e ffc467", 0.95, 0.245, -12, 1.06),
    "cowl": ("37303c f4bd7b b85a23 f3a722 811d29 c89a55", 0.91, 0.259, -15, 1.04),
    "knurl": ("b2543c e19560 8e3627 8f4a1f 233653 e9a842", 1.08, 0.231, -18, 0.92),
    "ephemeris": ("818051 dabe7b ffc279 d4662b 47252a dca541", 0.97, 0.281, -13, 0.87),
    "plimsoll": ("52484b 9a8072 b75347 f1b644 d29b29 282830", 1.07, 0.225, -10, 1.16),
    "damson": ("dd8bb0 ffcec0 743454 ff953e 9d1c28 f65040", 1.06, 0.224, 5, 0.61),
    "kiln": ("eea44b ffda92 a4491f 5e2c14 947349 5e572d", 1.03, 0.239, 4, 0.81),
    "shingle": ("7f493b ffd395 4d2826 ec912d 912d2c 482328", 1.05, 0.261, 1, 0.95),
    "brindle": ("904530 f4b96c f7ad54 ed8128 30445b 81abc8", 0.97, 0.273, -15, 0.95),
    "warden": ("5e534a dcbc90 3d3130 d34827 e1c589 194339", 1.09, 0.269, -19, 1.38),
    "torque": ("1e502e f3bb62 fde6b2 f7ca2f 243820 de9e2d", 0.88, 0.295, -17, 1.09),
}

ink, gold, steel = "21131c", "eab456", "647285"
turtles = ("bastion", "keels", "warden")
serpents = ("cowl", "torque")
swimmers = ("silt", "skid", "plimsoll", "keels", "warden")
climbers = ("glint", "plumbline", "brindle", "damson")
sides = [(-1, "L"), (1, "R")]


def tint(a, b, q):
    q = min(1, max(0, q))
    return "".join(
        f"{round(int(a[i : i + 2], 16) * (1 - q) + int(b[i : i + 2], 16) * q):02x}"
        for i in (0, 2, 4)
    )


def ramp(values, t):
    k = min(len(values) - 2, max(0, int(t * (len(values) - 1))))
    return values[k] + (values[k + 1] - values[k]) * (t * (len(values) - 1) - k)


def blend(a, b, q):
    return [(a, 1 - q), (b, q)]


def between(name, t, count):
    k = min(int(t * count), count - 1)
    return blend(name + str(k), name + str(k + 1), t * count - k)


class Reptile(Skin):
    def __init__(self, name):
        super().__init__()
        self.id = name
        colors, self.width, self.length, self.slant, self.scale = cast[name]
        self.coat, self.pale, self.mark, self.iris, self.suit, self.trim = (
            colors.split()
        )
        self.head = Vector((0, 0.34, 0.475))
        if name in serpents:
            self.head = Vector((0, 0.155, 0.561))
        elif name in turtles:
            self.head = Vector((0, 0.37, 0.426 if name != "keels" else 0.336))
        elif name in ("silt", "plimsoll", "shingle"):
            self.head.z = 0.345
        elif name == "plumbline":
            self.head.z = 0.525
        self.legs = []

    def bone(self, name, xyz, parent=None):
        super().bone(name, Vector(xyz), parent)

    def line(self, joint, color, points, radius, sides=8):
        if isinstance(radius, (int, float)):
            radius = [radius] * len(points)
        v = (Vector(points[-1]) - Vector(points[0])).normalized()
        axis = min(range(3), key=lambda k: abs(v[k]))
        self.sweep(
            [(p, r, r, color, joint) for p, r in zip(points, radius)],
            sides,
            tuple(int(i == axis) for i in range(3)),
        )

    def spike(self, joint, origin, delta, radius, color, tip=None):
        o, d = Vector(origin), Vector(delta)
        ref = (1, 0, 0) if abs(d.normalized().x) < 0.75 else (0, 1, 0)
        self.sweep(
            [
                (
                    o + d * t + Vector((0, 0.012 * sin(pi * t), 0)),
                    radius * w,
                    radius * w * 0.85,
                    color if t < 0.55 else tip or color,
                    joint,
                )
                for w, t in [(1, 0), (0.82, 0.33), (0.5, 0.62), (0.035, 1)]
            ],
            9,
            ref,
        )

    def face_color(self, x, y, z):
        x = abs(x)
        n = self.id
        # The stripes and scales wrap around the brow and continue up to the crown.
        if n == "torque" and (
            -0.016 < y - 0.76 * z < 0.011 or -0.134 < y - 0.61 * z < -0.11
        ):
            return self.mark
        if n == "skid" and z < 0.022 and x > 0.04:
            return self.pale
        if n == "brindle":
            if abs(z - (0.045 - 0.22 * (y - 0.055))) < 0.015 + 0.045 * (0.13 - y):
                return self.pale
            if abs(z - 0.075) < 0.021 and y < 0.15:
                return "5d2524"
        if n == "plimsoll" and y < 0.04 and abs(sin(y * 59 + z * 28)) > 0.8:
            return self.mark
        if n in ("bastion", "shingle", "knurl"):
            spacing = 0.052
            u, v = (y - 0.32 * x) / spacing, (z + 0.7 * (0.143 - x)) / spacing
            d = (u - round(u)) ** 2 + (
                v - 0.5 * (round(u) % 2) - round(v - 0.5 * (round(u) % 2))
            ) ** 2
            if 0.121 < d < 0.185 and y < 0.146:
                return self.mark
        if n in turtles and y > 0.16 - 0.454 * (z - 0.064):
            return self.pale
        if n == "cowl" and z < 0.022 and y < 0.19:
            return self.pale
        if n == "plumbline" and z < 0.023 and y > 0.04:
            return self.pale
        if n == "damson" and z < 0.035:
            return tint(self.pale, self.coat, z / 0.04)
        return self.coat

    def skull(self):
        n = self.id
        w, length = self.width, self.length
        self.bone("Head", self.head, "Neck")
        self.bone("Jaw", self.head + Vector((0, 0.04, 0.008)), "Head")
        self.bone(
            "Gaze",
            self.head
            + Vector((0, 0.093, 0.067 if n in serpents + ("skid", "silt") else 0.076)),
            "Head",
        )
        # Paired half-oval lofts share a curved lip seam. The upper beak overhangs
        # the jaw on the turtles, while the crocodile's tooth line undulates.
        rows = [[], []]
        cheek = []
        roof = 0.164 if n not in serpents + ("silt", "skid") else 0.136

        def at(t):
            y = -0.129 + (length + 0.129) * t
            a = (y + 0.129) / 0.205
            b = (y - 0.076) / (length - 0.076)
            if b < 0:
                x = 0.151 * w * ramp([0.08, 0.67, 0.91, 1, 1.005, 0.93], a)
                z = roof * ramp([0.09, 0.67, 0.91, 1, 0.995, 0.91], a)
            else:
                x = 0.151 * w * ramp([0.93, 0.83, 0.74, 0.62, 0.44, 0.026], b)
                z = roof * ramp([0.91, 0.817, 0.583, 0.475, 0.358, 0.043], b)
                if n == "silt":
                    x = (
                        0.151
                        * w
                        * ramp([0.93, 0.73, 0.695, 0.68, 0.635, 0.53, 0.025], b)
                    )
                    z = roof * ramp([0.91, 0.57, 0.45, 0.43, 0.55, 0.42, 0.032], b)
                if n in turtles:
                    x = 0.151 * w * ramp([0.93, 0.84, 0.74, 0.57, 0.34, 0.02], b)
                    z = roof * ramp([0.91, 0.69, 0.50, 0.445, 0.40, 0.035], b)
            lip = 0.003
            if n in turtles:
                lip += 0.030 * sin(pi * max(b, 0)) - 0.048 * max(b, 0) ** 6
            elif n in ("knurl", "ephemeris"):
                lip += 0.025 * sin(pi * max(b, 0) * 0.81)
            elif n == "silt":
                lip += 0.004 * cos(63 * y)
            elif n in ("damson", "kiln", "glint", "shingle", "torque"):
                lip += 0.039 * exp(-(((y - 0.045) / 0.055) ** 2)) + 0.008 * max(b, 0)
            else:
                lip += 0.006 * sin(19 * y)
            return x, y, z, lip

        for lower in (False, True):
            count = 56 if lower else 82
            for i in range(count + 1):
                t = i / count
                x, y, z, lip = at(
                    t * (0.908 if lower and n in turtles else 0.985 if lower else 1)
                )
                if not lower:
                    cheek.append((x, y, z, lip))
                row = []
                div = 29 if lower else 45
                for j in range(div + 1):
                    angle = pi * j / div
                    px = x * signed(cos(angle), 0.84) * (0.986 if lower else -1)
                    if lower:
                        pz = (
                            lip - 0.003 - 0.068 * min(x / 0.106, 1) * sin(angle) ** 0.81
                        )
                        col = (
                            self.pale
                            if y > 0.045
                            else tint(self.pale, self.coat, (0.045 - y) * 9)
                        )
                        if n in turtles and y < 0.078:
                            col = tint(self.pale, self.coat, (0.078 - y) * 6)
                    else:
                        pz = lip + z * sin(angle) ** 0.82
                        col = self.face_color(px, y, pz)
                    row.append((self.head + Vector((px, y, pz)), col))
                for u in (-0.99, -0.67, 0, 0.67, 0.99):
                    px = x * u * (0.984 if lower else -1)
                    pz = lip + (-0.004 if lower else 0)
                    row.append(
                        (
                            self.head + Vector((px, y, pz)),
                            "592730" if abs(u) < 0.9 or y < 0.047 else ink,
                        )
                    )
                rows[lower].append(row)
        self.surface("Head", rows[0])
        # Blend the back of the mandible into the skull and bridge the hinge
        # with an inset lining. The gape closes to a single dark contour.
        first = len(self.vertices)
        self.surface("Jaw", rows[1])
        jaw_group = self.groups[("Jaw", 1)]
        jaw_group.clear()
        for i in range(first, len(self.vertices)):
            y = self.vertices[i].y - self.head.y
            q = min(1, max(0, (y - 0.011) / 0.079))
            if q > 0:
                self.groups.setdefault(("Jaw", q), []).append(i)
            if q < 1:
                self.groups.setdefault(("Head", 1 - q), []).append(i)
        # A soft palate hides the roots of the neck while the jaw is moving.
        self.sweep(
            [
                (
                    self.head + Vector((0, 0.062, 0.010 - 0.035 * t)),
                    0.077,
                    0.020,
                    "5a2231",
                    blend("Head", "Jaw", t),
                )
                for t in (0, 0.5, 1)
            ],
            12,
        )
        self.form(
            "Jaw",
            "ce505d",
            self.head + Vector((0, length * 0.637, 0.029 if n in turtles else 0.011)),
            (0.045, length * 0.223, 0.011),
            sides=16,
        )
        for s, suffix in sides:
            # Rim follows the curved lip through the corners of the mouth.
            self.line(
                "Head",
                ink,
                [
                    self.head + Vector((s * x, y, lip - 0.0015))
                    for x, y, z, lip in cheek
                    if y > 0.025
                ],
                0.0025,
                6,
            )
            x, y, z, lip = at(0.877)
            self.form(
                "Head",
                ink,
                self.head + Vector((s * x * 0.615, y, lip + z * 0.824)),
                (0.0065, 0.012, 0.0045),
                (0, s * 21, s * 21),
                sides=10,
            )
            if n == "silt":
                for i in (34, 43, 53, 62, 70):
                    x, y, _, lip = cheek[i]
                    self.spike(
                        "Head",
                        self.head + Vector((s * x, y, lip + 0.007)),
                        (0, 0.002, -0.027),
                        0.009,
                        "fff1cb",
                    )
            self.eye(s, suffix)

            # Pigment patches hug the curved skull in surface coordinates.
            # Parameter angle is measured from the outside edge toward the crown.
            def patch(y0, a0, lengthwise, arc, color, shape=1, s=s):
                rings = []
                for radius in (1, 0.76, 0.44, 0.03):
                    row = []
                    for j in range(14):
                        u = tau * j / 14
                        y = y0 + lengthwise * radius * signed(cos(u), shape)
                        a = a0 + arc * radius * signed(sin(u), shape) * s
                        x, _, z, lip = at((y + 0.129) / (length + 0.129))
                        v = Vector(
                            (
                                s * (x + 0.0024) * signed(cos(a), 0.84),
                                y,
                                lip + (z + 0.0025) * sin(a) ** 0.82,
                            )
                        )
                        row.append((self.head + v, color))
                    rings.append(row)
                self.surface("Head", rings, caps=False)

            if n in (
                "glint",
                "damson",
                "skid",
                "ephemeris",
                "plumbline",
                "kiln",
                "bastion",
            ):
                for j, (y, a) in enumerate(
                    [
                        (-0.082, 0.27),
                        (-0.035, 0.13),
                        (0.006, 0.26),
                        (0.043, 0.11),
                        (0.092, 0.18),
                        (0.13, 0.12),
                        (0.153, 0.215),
                        (-0.063, 0.59),
                        (-0.012, 0.62),
                        (-0.015, 0.935),
                        (0.042, 1.278),
                        (0.084, 1.334),
                        (0.116, 1.413),
                        (0.155, 1.382),
                    ]
                ):
                    size = (1 + 0.23 * sin(j * 4)) * (
                        0.015 if n in ("glint", "damson") else 0.011
                    )
                    if n in ("skid", "ephemeris", "kiln", "plumbline") and a > 1:
                        continue
                    if a < 0.25 or y > 0.065:
                        size *= 0.68
                    patch(y, a, size, size * 6.6, self.mark)
            if n == "keels":
                for j in range(5):
                    a = 0.17 + j * 0.328
                    for i in range(4):
                        y = -0.069 + i * 0.062 - 0.029 * (j % 2)
                        if y < -0.094 or (a < 0.87 and y > 0.034):
                            continue
                        patch(y, a, 0.027, 0.145, self.mark, 0.68)
            if n == "cowl":
                patch(0.034, 1.13, 0.061, 0.084, self.mark)
            if n == "torque":
                patch(0.073, 1.087, 0.049, 0.069, self.mark)
            if n in ("glint", "damson", "plumbline"):
                for j, (y, a) in enumerate(
                    [
                        (-0.065, 0.97),
                        (-0.036, 0.44),
                        (0.009, 0.96),
                        (0.038, 1.163),
                        (0.122, 0.95),
                    ]
                ):
                    if n != "plumbline" or j < 3:
                        patch(y, a, 0.012 + j * 0.0006, 0.070, self.mark)
        self.crest()

    def eye(self, s, suffix):
        n = self.id
        eye, brow = "Eye" + suffix, "Brow" + suffix
        friendly = n in ("glint", "damson", "kiln", "shingle")
        size = 1.24 if n == "damson" else 1.08 if friendly else 0.98
        z = 0.076 if n not in serpents + ("skid", "silt") else 0.067
        center = self.head + Vector((s * 0.110 * self.width, 0.086, z))
        theta = radians(29)
        outside = Vector((s * cos(theta), sin(theta), 0))
        forward = Vector((-s * sin(theta), cos(theta), 0))

        def point(d, u, v):
            return center + outside * d + forward * u + Vector((0, 0, v))

        rot = (self.slant, 0, s * 33)
        self.bone(eye, center, "Head")
        self.bone(brow, point(0, 0, 0.034), "Head")
        tall = (0.044 if friendly else 0.032) * size
        self.form(eye, ink, center, (0.030, 0.061 * size, tall), rot, sides=20)
        self.form(
            eye,
            "ffc982" if n not in turtles else "ffe5af",
            point(0.004, 0, -0.001),
            (0.029, 0.055 * size, tall - 0.004),
            rot,
            sides=20,
        )
        self.form(
            eye,
            self.iris,
            point(0.020, 0.013, 0),
            (0.016, 0.03 * size, tall - 0.007),
            (0, 0, s * 42),
            sides=18,
        )
        slit = n in ("damson", "torque", "cowl", "silt", "brindle")
        self.form(
            eye,
            ink,
            point(0.028, 0.020, 0),
            (0.009, 0.006 if slit else 0.014 * size, tall - 0.01),
            (0, 0, s * 48),
            sides=16,
        )
        self.form(
            eye,
            "fffcf0",
            point(0.035, 0.015, tall * 0.335),
            (0.004, 0.0045, 0.0048),
            sides=10,
        )
        if n != "damson":
            slope = self.slant * (1.45 if n in ("glint", "kiln") else 1.09)
            ridge = [
                (
                    u,
                    (0.022 if friendly else 0.011) * (1 - (u / 0.061) ** 2)
                    + tall * (0.63 if friendly else 0.57)
                    + radians(slope) * u,
                )
                for u in (-0.076, -0.049, -0.024, 0, 0.024, 0.049, 0.063)
            ]
            self.line(
                brow,
                ink,
                [
                    point(0.024 - 0.009 * (u / 0.06) ** 2, u, v - 0.005)
                    for u, v in ridge
                ],
                [0.003, 0.009, 0.012, 0.012, 0.011, 0.008, 0.003],
            )
            if not friendly:
                self.line(
                    brow,
                    "f3ae5a" if n == "knurl" else tint(self.coat, "ffddb0", 0.095),
                    [
                        point(0.011 - 0.014 * (u / 0.06) ** 2, u, v + 0.009)
                        for u, v in ridge
                    ],
                    [0.01, 0.021, 0.027, 0.027, 0.027, 0.023, 0.016],
                    12,
                )
                self.form(
                    "Head",
                    self.coat,
                    point(-0.010, -0.004, 0.016),
                    (0.035, 0.080, 0.045),
                    rot,
                    sides=16,
                )
        else:
            for j in range(5):
                self.spike(
                    brow,
                    point(0.012, -0.056 + j * 0.019, 0.035 + 0.019 * sin(j * 0.7)),
                    (s * 0.014, -0.021, 0.025),
                    0.010,
                    ink,
                )

    def crest(self):
        n = self.id

        def p(x, y, z):
            return self.head + Vector((x, y, z))

        if n == "plumbline":
            for x in (-0.06, 0.06):
                self.spike(
                    "Head",
                    p(x, 0.111, 0.113),
                    (x * 0.42, 0.095, 0.113),
                    0.027,
                    "c49d6e",
                    "fff0c1",
                )
            self.spike(
                "Head", p(0, 0.202, 0.064), (0, 0.050, 0.073), 0.020, "d4b37a", "ffebc5"
            )
            self.form(
                "Head",
                self.coat,
                p(0, -0.055, 0.129),
                (0.105, 0.093, 0.106),
                (-29, 0, 0),
                0.82,
                0.38,
                sides=22,
            )
            for s, _ in sides:
                # The yellow inlays follow the tilted casque.
                for k in range(6):
                    a = 0.12 + 0.21 * k
                    self.form(
                        "Head",
                        self.mark,
                        p(
                            s * (0.102 - 0.038 * sin(a)) * cos(a),
                            -0.055 + 0.047 * sin(a),
                            0.128 + 0.098 * sin(a),
                        ),
                        (0.007, 0.011, 0.007),
                        sides=8,
                    )
        if n in ("silt", "plimsoll", "ephemeris", "warden"):
            for j in range(6):
                a = j * 0.284
                self.spike(
                    "Head",
                    p(0, -0.015 - 0.074 * sin(a) - 0.038 * a, 0.127 - 0.061 * a * a),
                    (0, -0.05 - 0.026 * a, 0.054 - 0.025 * a),
                    0.035,
                    self.mark if n == "ephemeris" else tint(self.coat, ink, 0.18),
                    self.pale if n == "ephemeris" else self.coat,
                )
        for s, _ in sides:
            if n in ("knurl", "damson", "kiln", "silt", "warden", "shingle"):
                for j in range(7):
                    a = j * pi / 8
                    o = p(
                        s * (0.129 + 0.009 * cos(a)),
                        0.013 - 0.048 * sin(a),
                        0.067 + 0.077 * cos(a),
                    )
                    color = {
                        "knurl": "edac5b",
                        "damson": "ff9c83",
                        "kiln": "f8ca77",
                    }.get(n, self.coat)
                    if n == "shingle":
                        self.form(
                            "Head",
                            self.coat,
                            o,
                            (0.039, 0.042, 0.022),
                            (-25, 0, s * 12),
                            0.76,
                            sides=10,
                        )
                    else:
                        self.spike(
                            "Head",
                            o,
                            (s * 0.047, -0.064, 0.052 * cos(a)),
                            0.024,
                            color,
                            "ffdf8a" if n in ("knurl", "kiln") else color,
                        )
            if n == "knurl":
                for j in range(4):
                    self.spike(
                        "Head",
                        p(s * (0.024 + 0.027 * j), -0.015, 0.123 - 0.004 * j),
                        (s * 0.035, 0.015, 0.069),
                        0.023,
                        "c4783e",
                        "ffd278",
                    )
            if n == "kiln":
                for k in range(8):
                    self.spike(
                        "Jaw",
                        p(s * (0.112 - 0.010 * k), 0.044 + 0.022 * k, -0.039),
                        (s * 0.025, -0.03, -0.078 + 0.003 * k),
                        0.025,
                        "d59343",
                        "fae19c",
                    )

    def body(self):
        n = self.id
        self.bone("Seat", (0, -0.17, 0.191))
        self.bone("Chest", (0, 0.124, 0.209), "Seat")
        self.bone("Neck", self.head.lerp(Vector((0, 0.18, 0.20)), 0.60), "Chest")
        if n in serpents:
            self.snake()
            return
        scale = 1.24 if n in turtles else 1.13 if n in ("silt", "shingle") else 1
        # The lower chest clears the ground while the feet plant outside the ribs.
        stations = []
        for j in range(31):
            t = j / 30
            y = -0.285 + t * 0.59
            radius = ramp(
                [0.01, 0.102, 0.136, 0.146, 0.143, 0.134, 0.139, 0.117, 0.012], t
            )
            col = self.mark if n == "silt" else self.coat

            def color(x, a, j=j, col=col):
                if a > 0.57:
                    return self.pale
                if (
                    n in ("glint", "skid", "ephemeris")
                    and sin(j * 1.45 + x * 6) > 0.58
                    and a > -0.68
                ):
                    return self.mark
                return col

            stations.append(
                (
                    (0, y, 0.178 + t * 0.023),
                    radius * scale,
                    radius * 0.906,
                    color,
                    blend("Seat", "Chest", min(1, max(0, (t - 0.36) * 3))),
                )
            )
        self.sweep(stations, 26)
        if n in turtles:
            self.shell()
        self.tail()
        for front in (False, True):
            for s, suffix in sides:
                if n == "keels":
                    self.flipper(front, s, suffix)
                else:
                    self.leg(front, s, suffix)
        self.neck()
        if n in ("knurl", "silt", "shingle", "plimsoll", "ephemeris"):
            for j in range(9):
                y = 0.125 - 0.044 * j
                parent = "Chest" if y > 0.045 else "Seat"
                for s in (-1, 0, 1):
                    o = (
                        s * 0.075,
                        y,
                        (0.30 if not s else 0.283) - 0.035 * (j / 8) ** 5,
                    )
                    if n == "shingle":
                        self.form(
                            parent,
                            self.coat,
                            o,
                            (0.048, 0.052, 0.025),
                            (12, 0, s * 27),
                            0.72,
                            sides=8,
                        )
                    elif n == "knurl" or not s:
                        self.spike(
                            parent,
                            o,
                            (s * 0.025, -0.054, 0.052 if n != "plimsoll" else 0.089),
                            0.022,
                            self.coat,
                            self.mark
                            if n == "ephemeris"
                            else self.trim
                            if n == "knurl"
                            else self.coat,
                        )

    def shell(self):
        # Arched carapace with individually vaulted, staggered scutes and a raised rim.
        n = self.id
        radius, height, base = {
            "bastion": (0.241, 0.302, "79503b"),
            "keels": (0.245, 0.123, "793f2a"),
            "warden": (0.258, 0.188, "493e34"),
        }[n]
        center = Vector((0, -0.024, 0.20))
        self.form(
            "Seat",
            ink,
            center,
            (radius, 0.348, min(0.116, height)),
            shape=0.90,
            sides=20,
        )

        def dome(t, a, margin=0):
            return center + Vector(
                (
                    (radius + margin) * cos(a) * signed(sin(t), 0.90),
                    (0.348 + margin) * sin(a) * signed(sin(t), 0.90),
                    (height + margin) * signed(cos(t), 0.90),
                )
            )

        self.surface(
            "Seat",
            [
                [(dome(t, j * tau / 32), ink) for j in range(32)]
                for t in (1.62 - j * 0.113 for j in range(15))
            ],
        )
        for j, (count, upper, lower) in enumerate(
            [(1, 0, 0.39), (8, 0.391, 0.82), (13, 0.821, 1.31), (20, 1.311, 1.68)]
        ):
            for i in range(count):
                a = tau * (i + 0.5 * (j % 2)) / count
                rings = []
                for f, h in [
                    (1.025, -0.008),
                    (0.981, 0.010),
                    (0.81, 0.021),
                    (0.58, 0.026),
                    (0.25, 0.029),
                    (0.05, 0.03),
                ]:
                    row = []
                    for k in range(14):
                        u = tau * k / 14
                        t = (upper + lower) * 0.5 + (lower - upper) * 0.5 * f * signed(
                            cos(u), 0.69
                        )
                        theta = a + pi / count * f * signed(sin(u), 0.69)
                        if count == 1:
                            t, theta = lower * f, u
                        pigment = tint(
                            base,
                            self.pale,
                            (0.19 if f > 0.77 else 0.055) + 0.055 * cos(i * 3),
                        )
                        row.append((dome(t, theta, h), pigment))
                    rings.append(row)
                self.surface("Seat", rings)
                if n == "warden" and j == 2:
                    self.spike(
                        "Seat",
                        dome(0.99, a, 0.016),
                        (0.06 * cos(a), 0.068 * sin(a), 0.064),
                        0.039,
                        base,
                        "b39375",
                    )
        self.form(
            "Seat",
            tint(self.pale, base, 0.27),
            center - Vector((0, 0, 0.045)),
            (radius, 0.338, 0.090),
            shape=0.77,
            sides=22,
        )

    def tail(self):
        n = self.id
        if n in turtles and n != "warden":
            return
        length = {
            "shingle": 0.19,
            "skid": 0.84,
            "silt": 0.772,
            "glint": 0.376,
            "plumbline": 0.48,
        }.get(n, 0.556)
        curl = n == "plumbline"

        def center(t):
            if curl:
                a = t * 6.43
                r = 0.157 - 0.10 * t
                return Vector(
                    (
                        0,
                        -0.229 - sin(a) * r - 0.175 * sin(t * pi / 2),
                        0.34 - cos(a) * r,
                    )
                )
            return Vector(
                (
                    0.082 * sin(t * pi * 1.25) * t,
                    -0.211 - length * t,
                    (0.039 if n in ("shingle", "glint") else 0.027)
                    + 0.152 * (1 - t) ** 2
                    + 0.035 * max(0, t - 0.65),
                )
            )

        for i in range(7):
            self.bone(f"Tail{i}", center(i / 6), "Seat" if i == 0 else f"Tail{i - 1}")
        rings = []
        for i in range(43):
            t = i / 42
            r = 0.093 * (1 - t) ** 1.11 + 0.002
            if n in ("glint", "shingle"):
                r = 0.077 * ramp([1, 0.96, 0.96, 0.85, 0.66, 0.08], t)
            elif curl:
                r *= 0.68
            elif n == "silt":
                r *= 1.28
            pigment = (
                self.mark
                if n in ("glint", "skid", "brindle", "damson") and i % 8 < 3
                else self.coat
            )
            rings.append(
                (
                    center(t),
                    r,
                    r * (1.08 if n == "silt" else 0.88),
                    pigment,
                    between("Tail", t, 6),
                )
            )
        self.sweep(rings, 18)
        if n in ("silt", "plimsoll", "warden", "ephemeris"):
            for j in range(14):
                t = (j + 1) / 17
                r = 0.092 * (1 - t) ** 1.14
                self.spike(
                    f"Tail{round(t * 6)}",
                    center(t) + Vector((0, 0, r * 0.78)),
                    (0, -0.034, 0.058 * (1 - t)),
                    0.021 * (1 - t),
                    self.coat,
                    self.mark if n == "ephemeris" else self.coat,
                )

    def neck(self):
        n = self.id
        base = Vector((0, 0.15, 0.207))
        target = self.head + Vector((0, -0.025, 0.028))

        def center(t):
            return base.lerp(target, t) + Vector((0, 0.037 * sin(t * pi), 0))

        def col(x, v):
            if v < -0.52 or n in turtles:
                return self.pale
            return self.coat

        self.sweep(
            [
                (
                    center(t),
                    0.114 - 0.038 * sin(t * pi),
                    0.108 - 0.025 * sin(t * pi),
                    col,
                    blend("Chest", "Neck", min(t * 2, 1))
                    if t <= 0.51
                    else blend("Neck", "Head", max(0, 2 * t - 1)),
                )
                for t in (j / 18 for j in range(19))
            ],
            24,
        )
        if n in ("plimsoll", "ephemeris", "silt"):
            for j in range(6):
                t = j / 6
                self.spike(
                    "Chest" if j < 2 else "Neck",
                    center(t) + Vector((0, -0.062, 0.056)),
                    (0, -0.051, 0.059),
                    0.021,
                    self.coat,
                    self.mark if n == "ephemeris" else self.coat,
                )
        if n == "brindle":
            # Fan pleats radiate from the neck, between darker radial folds.
            self.bone("Frill", center(0.78), "Neck")
            rows = []
            for t in (0, 0.26, 0.68, 1, 0.993, 0.65, 0.25, 0):
                row = []
                for j in range(80):
                    a = j * tau / 80
                    wave = (cos(a * 16) + 1) / 2
                    r = 0.06 + t * (0.185 + 0.032 * wave)
                    q = Vector(
                        (
                            r * cos(a),
                            -t * (0.078 + 0.034 * wave)
                            - (0.012 if len(rows) < 4 else 0),
                            r * sin(a) * 0.808,
                        )
                    )
                    row.append(
                        (
                            center(0.78) + q,
                            self.mark
                            if j % 5 == 0 or t == 1
                            else tint(self.coat, ink, wave * 0.45),
                        )
                    )
                rows.append(row)
            self.surface("Frill", rows, caps=False)
        if n == "plumbline":
            for s, _ in sides:
                for j in range(5):
                    t = 0.55 + 0.066 * j
                    spot = center(t) + Vector(
                        (s * (0.110 - 0.038 * sin(t * pi)), 0.017 * sin(j * 4), 0)
                    )
                    self.form("Neck", self.mark, spot, (0.007, 0.010, 0.009), sides=8)
        self.jacket(center(0.359), 0.12 if n not in turtles else 0.129)

    def jacket(self, center, width):
        n = self.id
        color, trim = self.suit, self.trim
        pivot = "Neck"
        high = 0.067 if n in ("silt", "brindle", "warden", "keels") else 0.058
        if n in serpents:
            high = 0.038

        def at(z):
            return center + Vector(
                (0, (0.002 if n in serpents else 0.022) * z / high, z)
            )

        # Fold the top edge back inside the collar so the lining reads in close-up.
        rings = [
            (-high, 1.07, ink),
            (-high * 0.87, 1.16, trim),
            (-high * 0.78, 1.17, color),
            (0, 1, color),
            (0.42 * high, 1.01, color),
            (0.87 * high, 1.076, color),
            (high, 1.08, trim),
            (high * 1.02, 0.985, trim),
            (0.93 * high, 0.98, ink),
            (-high * 0.22, 0.924, ink),
        ]
        self.sweep([(at(z), r * width, r * width, c, pivot) for z, r, c in rings], 32)
        if n not in turtles + serpents:
            self.form(
                "Chest",
                color,
                (0, 0.139, 0.220),
                (0.163, 0.151, 0.142),
                (-14, 0, 0),
                0.81,
                sides=22,
            )
            for s, _ in sides:
                straps = [
                    (s * 0.069, 0.116, 0.359),
                    (s * 0.107, 0.126, 0.343),
                    (s * 0.16, 0.131, 0.29),
                    (s * 0.162, 0.14, 0.212),
                ]
                self.line("Chest", ink, straps, 0.021)
                self.line(
                    "Chest",
                    trim,
                    [Vector(p) + Vector((s * 0.006, 0, 0.007)) for p in straps],
                    0.015,
                )
                self.form(
                    "Chest",
                    steel,
                    (s * 0.172, 0.137, 0.302),
                    (0.012, 0.029, 0.022),
                    (0, -s * 39, 0),
                    0.52,
                    sides=10,
                )
        rim = center + Vector((0, width + 0.011, 0))
        if n == "warden":
            for j in range(13):
                a = (j - 6) * 0.221
                q = center + Vector(
                    (0.135 * sin(a), 0.132 * cos(a), -0.021 - 0.027 * cos(a))
                )
                self.form(
                    pivot,
                    gold,
                    q,
                    (0.022, 0.009, 0.012),
                    (j % 2 * 60, 0, -degrees(a)),
                    0.63,
                    sides=10,
                )
        elif n in ("ephemeris", "torque", "bastion", "keels"):
            for r, d, c in [
                (0.034, 0, ink),
                (0.029, 0.006, gold),
                (0.022, 0.012, "8c132b" if n == "torque" else color),
            ]:
                self.form(pivot, c, rim + Vector((0, d, 0)), (r, 0.011, r), sides=14)
            if n == "ephemeris":
                for i in range(8):
                    a = i * tau / 8
                    self.spike(
                        pivot,
                        rim + Vector((0, 0.023, 0)),
                        (0.022 * cos(a), 0, 0.022 * sin(a)),
                        0.004,
                        gold,
                    )
            if n == "keels":
                self.form(
                    pivot, gold, rim + Vector((0, 0.025, 0)), (0.015, 0.002, 0.015)
                )
                self.form(
                    pivot,
                    color,
                    rim + Vector((0.006, 0.026, 0.004)),
                    (0.013, 0.003, 0.013),
                )
        else:
            metal = "b7afa2" if n in ("plimsoll", "cowl") else gold
            self.form(pivot, ink, rim, (0.037, 0.014, 0.032), shape=0.56, sides=12)
            self.form(
                pivot,
                metal,
                rim + Vector((0, 0.011, 0)),
                (0.032, 0.009, 0.028),
                shape=0.58,
                sides=12,
            )
            self.form(
                pivot,
                trim,
                rim + Vector((0, 0.017, 0)),
                (0.022, 0.005, 0.017),
                shape=0.6,
                sides=10,
            )
            if n == "cowl":
                self.spike(
                    pivot,
                    center + Vector((0.078, 0.01, -0.025)),
                    (0.055, -0.05, -0.147),
                    0.039,
                    color,
                )
        if n == "skid":
            self.goggles(center + Vector((0, width + 0.028, 0.024)), 0.91, pivot)

    def leg(self, front, s, suffix):
        n = self.id
        heavy = n in ("bastion", "warden", "silt")
        base = 0.123 if heavy else 0.106
        spread = 0.255 if heavy else 0.232
        stride = 1 if front else -1
        root = Vector((s * base, stride * 0.165, 0.188 if heavy else 0.198))
        mid = Vector((s * spread, stride * 0.087, 0.124))
        ankle = Vector((s * (spread - 0.021), stride * 0.207, 0.028))
        prefix = "Fore" if front else "Hind"
        bones = [prefix + k + suffix for k in ("Upper", "Lower", "Paw")]
        for joint, p, parent in zip(
            bones, [root, mid, ankle], ["Chest" if front else "Seat", *bones]
        ):
            self.bone(joint, p, parent)
        self.legs.append((root, mid, ankle, bones, s, front))
        upper, lower, paw = bones
        r = 0.067 if heavy else 0.049
        if n == "bastion":
            r = 0.076
        # Rigid anchor cuffs, graded elbow weighting and a flexing wrist.
        rings = [
            (root, r * 1.06, upper),
            (root.lerp(mid, 0.26), r * 1.17, upper),
            (root.lerp(mid, 0.63), r * 0.99, upper),
            (root.lerp(mid, 0.88), r * 0.83, blend(upper, lower, 0.21)),
            (mid, r * 0.82, blend(upper, lower, 0.5)),
            (mid.lerp(ankle, 0.18), r * 0.79, blend(upper, lower, 0.83)),
            (mid.lerp(ankle, 0.4), r * 0.79, lower),
            (mid.lerp(ankle, 0.72), r * 0.64, lower),
            (mid.lerp(ankle, 0.89), r * 0.52, blend(lower, paw, 0.26)),
            (ankle, r * 0.42, paw),
        ]
        self.sweep([(v, a, a * 0.87, self.coat, b) for v, a, b in rings], 14, (0, 0, 1))
        self.form(
            paw, self.coat, ankle, (r * 0.69, r * 0.78, 0.028), shape=0.86, sides=12
        )
        gecko = n in ("glint", "damson")
        for i in range(-2, 3):
            # Two opposing groups on the chameleon, a radiating fan elsewhere.
            turn = i * (25 if heavy else 23) + (9 if front else 50)
            if n == "plumbline":
                turn = (i - 1) * 22 + 179 if i > 0 else (i + 1) * 21 - 12
                if not front:
                    turn += 180
            angle = radians(turn)
            ray = Vector((s * sin(angle), cos(angle), 0))
            reach = (0.117 - 0.014 * abs(i)) * (0.76 if heavy else 1)
            width = 0.017 if heavy else 0.011
            joint = paw + "Toe" + str(i + 2)
            self.bone(joint, ankle + ray * 0.03 - Vector((0, 0, 0.011)), paw)
            shade = tint(self.coat, self.mark, 0.37)
            crest = tint(self.coat, self.pale, 0.34)
            rings = []
            for t, w, height, paint in [
                (0.16, 1.24, 0.024, self.coat), (0.33, 1.18, 0.02, crest),
                (0.43, 0.97, 0.016, shade), (0.56, 1.04, 0.014, self.coat),
                (0.68, 0.86, 0.013, shade), (0.81, 0.97, 0.012, crest),
                (0.96, 0.68, 0.011, self.coat),
            ]:
                center = ankle + ray * (t * reach)
                center.z = height
                radius = width * w
                bind = blend(paw, joint, min(1, max(0, (t * reach - 0.016) / 0.03)))
                rings.append((center, min(height, radius), radius, paint, bind))
            self.sweep(rings, 8, (0, 0, 1))
            end = rings[-1][0]
            if gecko:
                # Broad adhesive discs with transverse lamellae under the edge.
                self.sweep([
                    (end + ray * y + Vector((0, 0, -0.003)), h, w, col, joint)
                    for y, h, w, col in [
                        (-0.014, 0.005, 0.007, self.coat), (-0.004, 0.008, 0.014, crest),
                        (0.004, 0.008, 0.016, self.pale), (0.007, 0.007, 0.015, crest),
                        (0.011, 0.008, 0.014, self.pale), (0.016, 0.006, 0.009, crest),
                        (0.018, 0.003, 0.003, self.pale),
                    ]
                ], 12, (0, 0, 1))
            else:
                self.sweep([
                    (end + ray * y + Vector((0, 0, z)), w, w * 0.84, col, joint)
                    for y, z, w, col in [
                        (-0.007, 0.001, 0.009, shade), (0.004, 0.004, 0.008, crest),
                        (0.016, 0.001, 0.005, self.pale), (0.024, -0.009, 0.001, self.pale),
                    ]
                ], 8, (0, 0, 1))
        for i in range(3):
            p = mid.lerp(ankle, 0.23 + 0.18 * i) + Vector(
                (s * r * (0.702 - 0.077 * i), 0, 0.00)
            )
            self.form(lower, self.mark, p, (0.006, 0.012, 0.014), (32, 0, 0), sides=8)

    def flipper(self, front, s, suffix):
        joint = ("Fore" if front else "Hind") + "Flipper" + suffix
        base = Vector((s * 0.128, 0.162 if front else -0.201, 0.157))
        self.bone(joint, base, "Chest" if front else "Seat")
        def at(t):
            return base + Vector((
                s * t * (0.365 if front else 0.187),
                t * (0.124 - 0.184 * t if front else -0.195),
                -0.148 * t**0.68,
            ))

        self.bone(joint + "Mid", at(0.39), joint)
        self.bone(joint + "Tip", at(0.74), joint + "Mid")
        rings = []
        for i in range(25):
            t = i / 24
            bone = joint + "Mid"
            weight = (blend(joint, bone, min(1, max(0, (t - 0.22) / 0.34)))
                      if t < 0.56 else blend(bone, joint + "Tip", min(1, (t - 0.56) / 0.33)))
            def paint(x, v, i=i):
                if x < -0.84:
                    return self.pale
                return tint(self.coat, self.mark, 0.67 if (i + round(2 * x)) % 5 < 2 else 0.06)
            rings.append((at(t), 0.008 + 0.1 * sin(pi * (0.01 + 0.985 * t)) ** 0.61,
                          0.009 + 0.028 * (1 - t), paint, weight))
        self.sweep(rings, 18, (0, 1, 0))

    def snake(self):
        # Flat coil rising into a load-bearing neck. Separate radial bones let
        # travelling curves tighten the coil without driving the chin into it.
        n = self.id

        def center(t):
            a = t * 9.88
            r = 0.226 + 0.083 * t
            return Vector(
                (
                    -sin(a) * r,
                    cos(a) * r - 0.174,
                    0.075 + 0.113 * max(0, 1 - t * 1.68) - 0.061 * t**5,
                )
            )

        for i in range(17):
            self.bone("Coil" + str(i), center(i / 16), "Seat")
        rings = []
        for i in range(135):
            t = i / 134
            r = 0.088 - 0.022 * t - 0.060 * t**5

            def paint(x, v, i=i):
                if x < -0.67:
                    return tint(self.pale, self.coat, 0.17 if i % 2 else 0.04)
                if n == "torque":
                    return self.mark if (i - 2 * x) % 14 < 2 else self.coat
                return self.mark if i % 15 < 5 else self.coat

            rings.append((center(t), r, r * 0.83, paint, between("Coil", t, 16)))
        # A broad ventral contact strip follows the traveling coil.
        start = len(self.vertices)
        self.sweep(rings, 24, (0, 0, 1))
        for p in self.vertices[start:]:
            p.z = max(0, p.z - 0.006 * max(0, 1 - p.z / 0.035))
        # Neck flow from the forward coil up to the skull.
        neck = []
        for i in range(29):
            t = i / 28
            c = Vector(
                (
                    -0.081 * sin(pi * t),
                    0.052 + 0.051 * t + 0.024 * sin(t * tau),
                    0.175 + 0.408 * t,
                )
            )
            r = 0.083 - 0.013 * sin(t * pi) + 0.013 * t * t

            def stripe(x, v, i=i):
                if v > 0.461:
                    return self.pale if i % 4 else tint(self.pale, ink, 0.31)
                if n == "torque" and (i + 3 * x) % 10 < 2:
                    return self.mark
                return self.coat

            b = (
                blend("Chest", "Neck", min(t * 2, 1))
                if t <= 0.5
                else blend("Neck", "Head", 2 * t - 1)
            )
            neck.append((c, r, 0.081, stripe, b))
        self.sweep(neck, 28)
        if n == "cowl":
            self.bone("Hood", neck[19][0], "Neck")
            self.sweep(
                [
                    (
                        Vector(c) - Vector((0, 0.046, 0)),
                        0.054 + 0.196 * sin(pi * (i + 0.4) / (len(neck) - 4.2)) ** 0.70,
                        0.041,
                        self.mark if i % 8 < 3 else self.coat,
                        "Hood",
                    )
                    for i, (c, *_) in enumerate(neck[5:])
                ],
                32,
            )
        self.jacket(Vector(neck[7][0]), 0.100)

    def goggles(self, center, k, joint):
        for s, _ in sides:
            for d, c, r in [
                (0, ink, 1),
                (0.009, "bd946c", 0.925),
                (0.018, "405563", 0.777),
            ]:
                self.form(
                    joint,
                    c,
                    center + Vector((s * 0.072, d, 0)) * k,
                    Vector((0.073, 0.016, 0.038)) * k * r,
                    (0, 0, -s * 21),
                    0.55,
                    sides=14,
                )
            self.form(
                joint,
                "c0e0df",
                center + Vector((s * 0.076, 0.032, 0.011)) * k,
                Vector((0.023, 0.003, 0.004)) * k,
                (0, -s * 12, -s * 23),
                sides=8,
            )
        self.form(joint, steel, center, (0.016, 0.009, 0.011), shape=0.6)

    def equipment(self):
        n = self.id

        def p(x, y, z):
            return self.head + Vector((x, y, z))

        if n in ("knurl", "damson", "brindle", "plumbline", "glint", "shingle"):
            band = "ffe4b2" if n == "damson" else "37303a"
            for s, _ in sides:
                if n not in ("glint", "shingle"):
                    radius = 0.061 if n in ("knurl", "damson") else 0.036
                    x = self.width * 0.153
                    for i, col in enumerate(
                        (ink, band, self.trim if n == "knurl" else band)
                    ):
                        self.form(
                            "Head",
                            col,
                            p(s * (x + 0.015 * i), -0.03, 0.063),
                            (0.022, radius - i * 0.003, radius - i * 0.003),
                            shape=0.79,
                            sides=16,
                        )
                    self.form(
                        "Head",
                        gold if n == "plumbline" else ink,
                        p(s * (x + 0.052), -0.025, 0.065),
                        (0.005, 0.014, 0.007),
                        shape=0.55,
                        sides=10,
                    )
                    if s == 1 and n in ("brindle", "damson"):
                        mic = p(s * 0.148, 0.184, 0.010)
                        self.line(
                            "Head",
                            band,
                            [
                                p(s * (x + 0.04), -0.02, 0.063),
                                p(s * (x + 0.043), 0.02, 0.012),
                                p(s * 0.178, 0.127, 0.002),
                                mic,
                            ],
                            0.006,
                        )
                        self.form("Head", ink, mic, (0.012, 0.025, 0.014), sides=12)
                    if n == "plumbline":
                        self.line(
                            "Head",
                            ink,
                            [
                                p(s * (x + 0.014), -0.038, 0.067),
                                p(s * 0.171, -0.104, 0.198),
                            ],
                            0.004,
                        )
                else:
                    self.line(
                        "Head",
                        band,
                        [
                            p(s * 0.109, -0.067, 0.07),
                            p(s * 0.135, -0.034, 0.107),
                            p(s * 0.104, 0.027, 0.136),
                            p(s * 0.062, 0.078, 0.147),
                        ],
                        0.015,
                    )
                    self.form(
                        "Head",
                        gold,
                        p(s * 0.13, -0.034, 0.12),
                        (0.01, 0.021, 0.022),
                        shape=0.52,
                        sides=10,
                    )
            if n in ("knurl", "damson"):
                self.line(
                    "Head",
                    band,
                    [
                        p(0.166 * cos(a), -0.042, 0.068 + 0.137 * sin(a))
                        for a in (pi * j / 16 for j in range(17))
                    ],
                    0.012,
                )
            if n == "glint":
                for s, _ in sides:
                    strap = [
                        p(
                            0.146 * s * cos(a),
                            0.089 * sin(a) - 0.016,
                            0.091 + 0.061 * sin(a),
                        )
                        for a in (-1.1, -0.59, -0.19, 0.25, 0.58, 0.86, 1.27, 1.57)
                    ]
                    self.line("Head", ink, strap, 0.021)
                    self.line(
                        "Head",
                        self.trim,
                        [v + Vector((0.008 * s, 0, 0.009)) for v in strap],
                        0.014,
                    )
                    self.form(
                        "Head",
                        steel,
                        p(s * 0.16, -0.024, 0.091),
                        (0.013, 0.026, 0.023),
                        shape=0.48,
                    )
                self.form(
                    "Head",
                    ink,
                    p(0, 0.071, 0.168),
                    (0.067, 0.029, 0.041),
                    shape=0.54,
                    sides=14,
                )
                self.form(
                    "Head",
                    "f88729",
                    p(0, 0.092, 0.17),
                    (0.055, 0.016, 0.032),
                    shape=0.54,
                    sides=14,
                )
                self.form(
                    "Head", "fff1ab", p(0, 0.109, 0.17), (0.027, 0.009, 0.027), sides=16
                )
            if n == "shingle":
                self.goggles(p(0, 0.065, 0.181), 0.898, "Head")
        if n == "kiln":
            self.form(
                "Head",
                "f5d69c",
                p(0, -0.017, 0.157),
                (0.128, 0.105, 0.052),
                shape=0.61,
                sides=18,
            )
            for j in range(8):
                a = tau * j / 8
                self.form(
                    "Head",
                    "fff2cb",
                    p(0.096 * cos(a), -0.024 + 0.072 * sin(a), 0.208),
                    (0.072, 0.075, 0.066),
                    (0, 0, degrees(a)),
                    sides=14,
                )
            self.form(
                "Head", "fff2cb", p(0, -0.028, 0.228), (0.108, 0.106, 0.064), sides=16
            )


def plant(rot, leg, advance, lift, roll=0):
    """Solve the planted foot in the sagittal plane, preserving lateral sprawl."""
    root, mid, foot, (a, b, c), _, front = leg
    thigh, shin = mid - root, foot - mid
    upper, lower = Vector(thigh.yz).length, Vector(shin.yz).length
    target = foot - root + Vector((0, advance, lift))
    reach = min(
        upper + lower - 0.0001,
        max(abs(upper - lower) + 0.0001, Vector(target.yz).length),
    )
    aim = atan2(target.z, target.y)
    bend = -1 if front else 1
    hip = aim + bend * acos((upper**2 + reach**2 - lower**2) / (2 * upper * reach))
    knee = aim - bend * acos((lower**2 + reach**2 - upper**2) / (2 * lower * reach))
    u = degrees(hip - atan2(thigh.z, thigh.y))
    v = degrees(knee - atan2(shin.z, shin.y))
    rot[a], rot[b], rot[c] = (u, 0, 0), (v - u, 0, 0), (roll - v, 0, 0)


# Jaw pulses are intentionally asymmetric. The eyelids and head anticipate the
# next stressed syllable, settling back to the neutral pose for every loop.
dialogue = {
    "Talk": (0, 0, [0, 0.64, 0.16, 0.9, 0.42, 0.13, 0.8, 0.24, 0.09, 0.78, 0.26, 0, 0]),
    "Happy": (
        6,
        13,
        [0, 0.85, 0.58, 0.94, 0.52, 0.86, 0.31, 0.89, 0.41, 0.8, 0.25, 0.5, 0],
    ),
    "Angry": (
        -9,
        -24,
        [0, 0.95, 0.32, 0.11, 0.06, 1, 0.54, 0.29, 0.88, 0.96, 0.04, 0.16, 0],
    ),
    "Serious": (
        -4,
        -11,
        [0, 0.42, 0.1, 0.15, 0.61, 0.09, 0.16, 0.51, 0.21, 0.11, 0.04, 0, 0],
    ),
    "Stressed": (
        3,
        17,
        [0, 0.8, 0.33, 0.13, 0.84, 0.21, 0.65, 0.16, 0.11, 0.9, 0.35, 0.3, 0],
    ),
    "Laugh": (11, 8, [0, 1, 0.38, 0.96, 0.43, 1, 0.48, 0.96, 0.36, 0.91, 0.2, 0.4, 0]),
}


def pose(body, clip, t):
    n = body.id
    rot, move, resize = {}, {}, {}
    phase = tau * t
    accent = sin(pi * t) ** 2
    blink = max(0, 1 - abs(t - 0.736) * 21)
    opened = 1 - 0.95 * blink
    pitch = 2 * sin(2 * phase)
    tilt = 1.4 * sin(phase)
    yaw = 6 * sin(phase) * accent
    brow = 0
    pulse = 0
    breath = 0.024 * sin(2 * phase)
    if clip in dialogue:
        attitude, expression, beats = dialogue[clip]
        pulse = ramp(beats, t)
        pitch = attitude * accent + (8 if clip == "Laugh" else 4) * pulse
        brow = accent * (expression + 4 * ramp(beats, min(1, t + 0.04)))
        tilt = 6 * sin(phase) * accent
        yaw *= 1.54
        opened *= (
            1 - (0.82 if clip == "Laugh" else 0.24 if clip == "Angry" else 0.12) * pulse
        )
        rot["Jaw"] = (-(26 if clip == "Laugh" else 18) * pulse, 0, 0)
        breath = 0.025 * accent - 0.019 * pulse
    elif clip == "Listen":
        yaw = 27 * accent
        tilt = 13 * accent
        pitch = 7 * accent
        brow = 15 * accent
    elif clip == "Turn":
        yaw = 40 * sin(phase) * accent**0.35
        rot["Neck"] = (0, 0, yaw * 0.58)
    elif clip == "Retract":
        # The hinged neck draws the skull back into the shell opening.
        move["Neck"] = (0, -0.153 * accent, -0.121 * accent)
        pitch = -18 * accent
        opened = 1 - 0.94 * accent
    elif clip in ("Walk", "Swim", "Climb"):
        pitch = 2.3 * sin(phase * 2)
        yaw = 6 * sin(phase)
        for leg in body.legs:
            *_, side, front = leg
            u = (t + (0.5 if (side == 1) == front else 0)) % 1
            if clip == "Swim":
                a = sin(tau * u)
                plant(rot, leg, 0.073 * a, 0.063 + 0.045 * cos(tau * u), -26 + 15 * a)
                upper = leg[3][0]
                rot[upper] = (
                    rot[upper][0],
                    -side * 13,
                    side * (15 + 21 * cos(tau * u)),
                )
            else:
                lift = max(0, sin(u * tau)) ** 2
                stride = 0.085 if clip == "Climb" else 0.063
                advance = -stride * cos(tau * u) if u < 0.5 else stride * (3 - 4 * u)
                plant(
                    rot,
                    leg,
                    advance,
                    lift * (0.076 if clip == "Climb" else 0.043),
                    lift * 13,
                )
            flex = 0.56 + 0.36 * cos(tau * u) if clip == "Swim" else lift
            for i in range(5):
                rot[leg[3][2] + "Toe" + str(i)] = (-flex * 12, 0, side * (i - 2) * 4 * flex)
        if clip == "Climb":
            # Raise forequarters to reach the next ledge while the hind feet brace.
            rot["Chest"] = (15 * accent, 0, 0)
            pitch += 8 * accent
        if n == "keels":
            for index in ("Fore", "Hind"):
                for s, suffix in sides:
                    limb = index + "Flipper" + suffix
                    if clip == "Swim":
                        f = phase if index == "Fore" else phase - 1.04
                        rot[limb] = (
                            17 * sin(f),
                            -s * 28.5 * (1 - cos(f)),
                            s * 30 * sin(f),
                        )
                    else:
                        # Alternate diagonal supports on land. Only the returning
                        # flippers rise. The other pair sweeps flat along the deck.
                        f = phase + (pi if (s == 1) == (index == "Fore") else 0)
                        lift = max(0, sin(f)) ** 2
                        rot[limb] = (0, -s * 14 * lift, -s * 15 * cos(f))
                    curl = 12 * sin(f - 0.6) if clip == "Swim" else 7 * lift
                    rot[limb + "Mid"] = (0, s * curl, 0)
                    rot[limb + "Tip"] = (0, s * curl * 0.78, 0)
    if n in serpents:
        bend = (1 - cos(phase)) * 0.5
        for i in range(17):
            joint = "Coil" + str(i)
            p = body.joints[joint][0]
            if clip == "Slither":
                move[joint] = (
                    0.071 * sin(phase - 0.33 * i),
                    0.048 * cos(phase - 0.33 * i),
                    0,
                )
            elif clip == "Coil":
                move[joint] = (
                    -p.x * 0.21 * bend,
                    (-0.17 - p.y) * 0.21 * bend,
                    0.025 * bend * max(0, 1 - i / 9),
                )
            else:
                move[joint] = (
                    0.009 * sin(phase - 0.3 * i),
                    0.005 * cos(phase - 0.23 * i),
                    0,
                )
        if clip == "Slither":
            move["Chest"] = (0.058 * sin(phase), 0.034 * cos(phase), 0)
            yaw = 12 * sin(phase)
        if clip == "Coil":
            move["Chest"] = (0, -0.071 * bend, -0.101 * bend)
            pitch = 9 * bend
        if clip == "Climb":
            move["Neck"] = (0, 0.06 * accent, 0.122 * accent)
            pitch = 37 * accent
        if n == "cowl":
            arc = 0.29 + 0.83 * accent if clip == "Hood" else 1 + 0.067 * accent
            resize["Hood"] = (arc, 1, 1)
            if clip == "Hood":
                pitch = 7 * accent
                rot["Jaw"] = (-12 * accent, 0, 0)
    elif "Tail0" in body.joints:
        for i in range(7):
            swing = 15 if clip == "Swim" else 8 if clip == "Walk" else 4
            if n == "plumbline":
                swing *= 0.39
            rot["Tail" + str(i)] = (0, 0, swing * sin(phase - i * 0.64))
    if n == "brindle":
        flare = (
            1 - 0.09 * (1 - accent)
            if clip in ("Angry", "Stressed", "Laugh")
            else 0.79 + 0.06 * sin(phase)
        )
        resize["Frill"] = (flare, 1, flare)
    resize["Chest"] = (1 + breath, 1, 1)
    rot["Head"] = (pitch, tilt, yaw)
    for s, suffix in sides:
        resize["Eye" + suffix] = (1, 1, opened)
        rot["Brow" + suffix] = (brow, s * brow * 0.36, 0)
    return rot, move, resize


def animate(rig, body):
    data = rig.animation_data_create()
    bones = rig.pose.bones
    for bone in bones:
        bone.rotation_mode = "XYZ"
    n = body.id
    clips = {"Idle": 108, "Turn": 55, "Listen": 50, **{name: 48 for name in dialogue}}
    if n in serpents:
        clips.update(Slither=42, Coil=63)
    else:
        clips["Walk"] = 52 if n in turtles else 32
    if n in climbers or n == "torque":
        clips["Climb"] = 54
    if n in swimmers:
        clips["Swim"] = 42
    if n == "bastion":
        clips["Retract"] = 65
    if n == "cowl":
        clips["Hood"] = 49
    for label, frames in clips.items():
        action = bpy.data.actions.new(label)
        data.action = action
        for frame in sorted(set(range(0, frames, 2)) | {frames}):
            rot, move, resize = pose(body, label, frame / frames)
            for bone in bones:
                name = bone.name
                bone.rotation_euler = tuple(map(radians, rot.get(name, (0, 0, 0))))
                bone.location = Vector(move.get(name, (0, 0, 0))) * body.scale
                bone.scale = resize.get(name, (1, 1, 1))
                if name in rot:
                    bone.keyframe_insert("rotation_euler", frame=1 + frame)
                if name in move:
                    bone.keyframe_insert("location", frame=1 + frame)
                if name in resize:
                    bone.keyframe_insert("scale", frame=1 + frame)
        track = data.nla_tracks.new()
        track.name = label
        track.strips.new(label, 0, action)
        track.mute = True
        data.action = None
    for bone in bones:
        bone.rotation_euler = (0, 0, 0)
        bone.location = (0, 0, 0)
        bone.scale = (1, 1, 1)


def build(args):
    reset()
    args.output.mkdir(parents=True, exist_ok=True)
    body = Reptile(args.id.removeprefix("crew-"))
    body.body()
    body.skull()
    body.equipment()
    body.vertices = [v * body.scale for v in body.vertices]
    body.joints = {
        k: (p * body.scale, parent) for k, (p, parent) in body.joints.items()
    }
    rig = body.bind(empty("LOD0", parent=empty(args.id)))
    animate(rig, body)
    axes = list(zip(*body.vertices))
    center = [(min(a) + max(a)) / 2 for a in axes]
    extents = [(max(a) - min(a)) / 2 for a in axes]
    bpy.data.texts.new("event-horizon.collision.json").write(
        json.dumps([{"shape": "box", "center": center, "halfExtents": extents}])
    )
    export(args.output)
    if args.source_copy:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(
            filepath=str(args.output / f"{args.id}.blend"), compress=True
        )
    if args.preview:
        preview(args.output / "preview.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--id", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--source-copy", action="store_true")
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--seed", type=int)
    build(parser.parse_args(sys.argv[sys.argv.index("--") + 1 :]))
