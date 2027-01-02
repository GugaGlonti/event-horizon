"""Kulula · Event Horizon survey pilot. MIT. Blender +Y forward, metres."""

import argparse
import json
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.noise import voronoi

sys.path.insert(0, str(Path(__file__).resolve().parent))
import star_dogs as dogs
from star_dogs import crew, mix, origin

# Keep the standard poodle's stance and joint locations under the long coat.
breed = 'corkscrew'
poodle = dogs.cast[breed]._replace(
    muzzle=0.96,
    cheeks=1.02,
    tail='flag',
    coat='f4b77c',
    bib='ffdfae',
    uniform='322835',
    trim='fc3865',
)
auburn, russet, copper = '63131a', 'c5432a', 'ff9438'


def point(x, y, z):
    return origin + Vector((x, y, z)) * poodle.head


def mane(body, ear, s, local):
    # A stable centre part, then two hinges below each ear. Adjacent rows of
    # ringlets share weights at the same height so the ear never splits open.
    side = ear[-1]
    mid, end = 'Curl' + side, 'CurlTip' + side
    body.bone(mid, point(s * 0.24, -0.058, -0.042), ear)
    body.bone(end, point(s * 0.287, -0.078, -0.182), mid)

    def bind(z):
        fall = min(3, max(0, (0.167 - z) / 0.138))
        i = min(2, int(fall))
        t = fall - i
        chain = ['Head', ear, mid, end]
        return [(chain[i], 1 - t), (chain[i + 1], t)]

    # The guides are (outward, forward, height, radius) in thousandths of
    # a head unit. Carry a frame along each spline rather than crossing it
    # with a world axis, which flips the surface inside tight spiral tips.
    def lock(guides, color, light, sides=8, steps=3, flat=0.91):
        knots = [Vector(k) for k in guides]
        samples = []
        for i in range(len(knots) - 1):
            a, b = knots[i], knots[i + 1]
            enter = (b - knots[max(0, i - 1)]) * 0.5
            leave = (knots[min(len(knots) - 1, i + 2)] - a) * 0.5
            for j in range(steps):
                t = j / steps
                samples.append(
                    a.lerp(b, t * t * (3 - 2 * t)) + (enter * (1 - t) - leave * t) * t * (1 - t)
                )
        samples.append(knots[-1])
        path = []
        for x, y, z, width in samples:
            # Small differences between sides, larger lower down the mane.
            x += s * (5 + 6 * sin(y * 0.04 - z * 0.017))
            z += s * (6 * sin(x * 0.038) + 0.045 * (180 - z))
            # Fan out from the temples, with the most spread below the ears.
            # Keep the part and the two fine cheek curls close to the face.
            flare = ramp((x - 165) / 150)
            fall = ramp((155 - z) / 290)
            x += 34 * ramp((x - 130) / 185) + flare * (31 + 42 * fall)
            z += 0.08 * max(0, z - 155)
            z -= 0.21 * max(0, -z) * ramp((x - 165) / 70)
            path.append(
                (local((s * x / 1000, y / 1000, z / 1000)), max(0.5, width) * poodle.head / 1000, z)
            )
        previous = None
        for i, (center, width, z) in enumerate(path):
            tangent = (path[min(len(path) - 1, i + 1)][0] - path[max(0, i - 1)][0]).normalized()
            if previous is None:
                across = tangent.cross(Vector((0, 1, 0))).normalized()
            else:
                across = previous.rotation_difference(tangent) @ across
            normal = tangent.cross(across)
            previous = tangent
            # A dark base, russet middle and a copper ribbon on the light-facing crest.
            ratio = i / (len(path) - 1)
            base = mix(auburn, color, min(1, ratio * 4 + 0.2))
            start = len(body.vertices)
            for k in range(sides):
                angle = 2 * pi * k / sides
                u, v = cos(angle), sin(angle)
                offset = across * u + normal * (flat * v)
                n = (across * (flat * u) + normal * v).normalized()
                crest = max(0, 0.59 * n.z + 0.52 * n.y + 0.63 * n.x * s)
                pigment = mix(base, light, crest**3.4 * (0.80 + 0.20 * cos(12 * ratio)))
                idx = len(body.vertices)
                body.vertices.append(center + offset * width)
                body.normals[idx] = n
                body.colors.append(dogs.tint(pigment))
                body.uv.append((0, 0))
                for joint, weight in bind(z / 1000):
                    if weight:
                        body.groups.setdefault((joint, weight), []).append(idx)
                if i:
                    nxt = start + (k + 1) % sides
                    body.faces.append((idx - sides, nxt - sides, nxt, idx))
            if i == 0 or i == len(path) - 1:
                for k in range(1, sides - 1):
                    face = (start, start + k, start + k + 1)
                    body.faces.append(face if i else face[::-1])

    # A deep underlayer bridges the part, temples and nape as the ears swing.
    body.sweep(
        [
            (local((s * x, -0.092, z)), w * poodle.head, d * poodle.head, '741314', bind(z))
            for x, z, w, d in [
                (0.064, 0.216, 0.073, 0.133),
                (0.12, 0.159, 0.135, 0.179),
                (0.187, 0.069, 0.161, 0.202),
                (0.245, -0.063, 0.16, 0.192),
                (0.277, -0.165, 0.159, 0.181),
                (0.267, -0.245, 0.108, 0.151),
                (0.282, -0.275, 0.018, 0.02),
            ]
        ],
        10,
    )
    # Part, crown, sweeping sides and nape. Stagger crests and split the forelock.
    lock(
        [
            (3, 59, 162, 20),
            (46, 63, 216, 49),
            (111, 45, 240, 62),
            (182, 21, 220, 53),
            (207, 6, 157, 49),
            (262, -5, 124, 44),
            (278, 18, 72, 33),
            (244, 28, 26, 6),
        ],
        'a62418',
        copper,
        7,
        2,
    )
    lock(
        [
            (4, -29, 163, 26),
            (35, -67, 211, 56),
            (113, -119, 236, 63),
            (177, -165, 201, 57),
            (249, -130, 187, 47),
            (272, -128, 134, 41),
            (242, -155, 89, 6),
        ],
        'b33c25',
        'f97426',
        7,
        2,
    )
    lock(
        [
            (0, -111, 138, 39),
            (66, -192, 174, 70),
            (145, -239, 134, 65),
            (189, -216, 57, 58),
            (241, -228, 11, 45),
            (198, -282, -54, 9),
        ],
        '9d2014',
        'ed7229',
        7,
        2,
    )
    lock(
        [
            (6, -148, 120, 31),
            (49, -246, 77, 64),
            (126, -297, 32, 63),
            (142, -264, -56, 63),
            (210, -246, -110, 56),
            (188, -277, -186, 30),
            (137, -240, -202, 1),
        ],
        '8f2018',
        'f77027',
        6,
        2,
    )
    lock(
        [
            (2, 81, 161, 7),
            (39, 101, 197, 28),
            (96, 106, 210, 41),
            (147, 96, 182, 41),
            (149, 91, 131, 33),
            (190, 86, 92, 32),
            (199, 83, 50, 24),
            (177, 73, 9, 3),
        ],
        '991f15',
        'ee722d',
        9,
        3,
    )
    lock(
        [
            (14, 65, 191, 8),
            (62, 82, 237, 19),
            (118, 91, 256, 22),
            (183, 74, 231, 20),
            (222, 60, 234, 12),
            (238, 65, 251, 7),
            (233, 68, 266, 1),
        ],
        russet,
        'ff9d33',
        7,
        2,
    )
    lock(
        [
            (61, -51, 229, 4),
            (92, -58, 282, 13),
            (137, -41, 295, 12),
            (176, -3, 277, 7),
            (204, 31, 266, 1),
        ],
        'da5a21',
        copper,
        6,
        2,
    )
    # Broad locks frame the gold spiral. The narrower cheek curl follows
    # the outside corner of the eye, ending in an open hook beside the jaw.
    lock(
        [
            (166, 30, 181, 14),
            (195, 62, 144, 36),
            (252, 69, 114, 45),
            (253, 67, 56, 46),
            (228, 50, 3, 45),
            (250, 59, -51, 43),
            (275, 93, -101, 47),
            (257, 105, -163, 44),
            (219, 104, -194, 34),
            (210, 121, -236, 21),
            (241, 147, -260, 13),
            (264, 160, -236, 1),
        ],
        'b43921',
        'ff8130',
        8,
        3,
    )
    lock(
        [
            (136, 90, 160, 6),
            (188, 108, 116, 16),
            (181, 119, 76, 18),
            (157, 122, 44, 14),
            (161, 126, 5, 14),
            (191, 126, -24, 13),
            (187, 135, -53, 11),
            (154, 138, -80, 10),
            (154, 140, -106, 8),
            (177, 138, -114, 6),
            (185, 135, -102, 1),
        ],
        'c24629',
        'ff9730',
        7,
        4,
    )
    lock(
        [
            (186, -28, 157, 10),
            (263, 3, 152, 42),
            (302, 44, 83, 55),
            (288, 13, 18, 52),
            (347, -38, -45, 53),
            (324, 3, -117, 54),
            (272, 38, -157, 42),
            (275, 7, -207, 36),
            (319, -46, -261, 20),
            (308, -22, -301, 10),
            (279, 27, -310, 1),
        ],
        'c24428',
        'ff8f2d',
        8,
        3,
    )
    lock(
        [
            (169, -144, 153, 22),
            (252, -193, 108, 59),
            (304, -140, 59, 55),
            (265, -138, -5, 50),
            (279, -200, -58, 49),
            (312, -185, -131, 52),
            (277, -143, -200, 46),
            (229, -178, -245, 33),
            (233, -202, -293, 18),
            (265, -154, -312, 1),
        ],
        'b33222',
        'ff802b',
        7,
        2,
    )
    lock(
        [
            (107, -228, 89, 22),
            (193, -322, 38, 43),
            (229, -321, -16, 48),
            (202, -267, -85, 43),
            (254, -298, -149, 35),
            (235, -321, -201, 21),
            (185, -271, -222, 1),
        ],
        'ac331d',
        'ef732c',
        6,
        2,
    )
    lock(
        [
            (192, 27, 36, 22),
            (215, 52, -32, 46),
            (191, 71, -99, 49),
            (194, 81, -174, 45),
            (210, 73, -223, 35),
            (237, 55, -267, 28),
            (217, 77, -313, 18),
            (180, 102, -325, 8),
            (166, 111, -307, 1),
        ],
        'ab2d1c',
        'ee7429',
        6,
        2,
    )
    # A shorter ringlet turns under each earring, behind the cheek curl.
    lock(
        [
            (192, 77, -32, 7),
            (227, 98, -72, 19),
            (241, 97, -108, 24),
            (214, 108, -139, 20),
            (190, 113, -171, 13),
            (212, 115, -192, 7),
            (229, 111, -182, 1),
        ],
        'bd3720',
        'ff873d',
        6,
        2,
    )
    # Alternate forward and backward bends on the outside of each ear.
    # A curl viewed in profile must still have a crest and a return stroke.
    lock(
        [
            (211, -150, 164, 9),
            (276, -128, 169, 22),
            (324, -88, 143, 27),
            (339, -77, 99, 26),
            (340, -112, 69, 21),
            (360, -155, 81, 13),
            (377, -142, 110, 7),
            (381, -120, 106, 1),
        ],
        'd85b25',
        copper,
        6,
        3,
    )
    lock(
        [
            (296, -22, 123, 12),
            (334, -47, 80, 25),
            (352, -8, 34, 30),
            (365, 45, 2, 33),
            (365, 23, -58, 30),
            (351, -37, -94, 22),
            (368, -61, -146, 11),
            (393, -25, -159, 1),
        ],
        'd25b28',
        copper,
        7,
        3,
    )
    lock(
        [
            (281, -121, 75, 18),
            (330, -180, 42, 37),
            (352, -245, -11, 37),
            (343, -206, -79, 38),
            (355, -120, -120, 28),
            (356, -130, -177, 19),
            (335, -186, -192, 9),
            (329, -232, -166, 1),
        ],
        'd75728',
        copper,
        7,
        3,
    )
    # Floating tips above the crown, and thinner copper locks which curl back
    # inside the silhouette on either side of the ear.
    lock(
        [
            (35, -12, 212, 9),
            (83, 9, 269, 14),
            (143, 47, 306, 9),
            (175, 63, 299, 5),
            (182, 40, 280, 1),
        ],
        'd56027',
        'ffae3f',
        6,
        2,
    )
    lock(
        [
            (59, 61, 206, 7),
            (133, 85, 243, 21),
            (198, 99, 209, 23),
            (247, 108, 195, 18),
            (281, 124, 226, 11),
            (267, 111, 249, 5),
            (248, 92, 242, 1),
        ],
        'b7301c',
        'ff8c36',
        7,
    )
    lock(
        [
            (236, 56, 149, 10),
            (296, 88, 153, 19),
            (314, 94, 105, 19),
            (307, 89, 55, 15),
            (278, 90, 25, 12),
            (301, 101, 2, 7),
            (338, 98, 25, 1),
        ],
        'd85723',
        'ff9a40',
        7,
    )
    lock(
        [
            (263, 64, -15, 8),
            (315, 84, -13, 27),
            (351, 107, -56, 30),
            (347, 97, -108, 30),
            (306, 90, -156, 18),
            (330, 108, -189, 10),
            (362, 111, -180, 1),
        ],
        'b43a20',
        'fd7b24',
        7,
    )
    lock(
        [
            (293, 7, -96, 13),
            (289, -51, -161, 33),
            (315, -7, -211, 32),
            (307, 53, -255, 23),
            (272, 36, -305, 13),
            (287, -15, -335, 7),
            (316, -9, -319, 1),
        ],
        'ca532a',
        'ee822e',
        7,
    )
    lock(
        [
            (204, -232, 122, 14),
            (262, -291, 60, 37),
            (301, -343, 27, 42),
            (314, -349, -30, 42),
            (300, -293, -80, 32),
            (291, -304, -130, 24),
            (319, -367, -141, 11),
            (322, -384, -117, 1),
        ],
        'ce5123',
        'fc9536',
        7,
    )
    lock(
        [
            (105, -122, 206, 8),
            (166, -217, 209, 26),
            (220, -297, 164, 31),
            (271, -277, 107, 28),
            (285, -214, 78, 19),
            (290, -182, 123, 9),
            (271, -213, 143, 1),
        ],
        'c24926',
        'f77724',
        7,
    )
    lock(
        [
            (97, -191, 135, 12),
            (147, -257, 122, 31),
            (200, -296, 68, 31),
            (194, -347, -7, 26),
            (141, -326, -58, 17),
            (151, -279, -97, 11),
            (191, -291, -109, 2),
        ],
        'b93c24',
        'fc942b',
        7,
        2,
    )
    lock(
        [
            (22, -217, 109, 20),
            (26, -266, 41, 46),
            (56, -291, -4, 45),
            (35, -281, -72, 45),
            (59, -302, -119, 30),
            (82, -288, -155, 7),
            (54, -257, -163, 1),
        ],
        '901814',
        'da5f27',
        6,
        2,
    )
    # Layered side spirals and loose tips at the nape.
    lock(
        [
            (234, -120, 180, 12),
            (294, -171, 148, 27),
            (337, -163, 80, 30),
            (341, -116, 45, 33),
            (327, -157, -12, 32),
            (332, -151, -70, 23),
            (357, -97, -78, 13),
            (362, -81, -54, 1),
        ],
        'ad321c',
        'ff8233',
        8,
        3,
    )
    lock(
        [
            (230, -124, 160, 6),
            (275, -215, 192, 15),
            (295, -270, 151, 20),
            (308, -256, 96, 19),
            (338, -215, 57, 14),
            (357, -246, 38, 10),
            (351, -274, 66, 1),
        ],
        'cd4520',
        'ff9438',
        6,
        3,
    )
    lock(
        [
            (351, -82, -36, 7),
            (369, -133, -55, 16),
            (382, -159, -96, 14),
            (385, -125, -138, 15),
            (381, -56, -150, 13),
            (374, -49, -191, 9),
            (366, -89, -207, 5),
            (370, -93, -185, 1),
        ],
        'db5627',
        'ffa043',
        6,
        3,
    )
    lock(
        [
            (164, -240, 117, 6),
            (198, -329, 133, 16),
            (224, -378, 96, 19),
            (233, -367, 41, 12),
            (238, -402, 7, 8),
            (249, -431, 27, 5),
            (255, -421, 51, 1),
        ],
        'c03e21',
        'ff892c',
        6,
        3,
    )
    lock(
        [
            (222, -245, -66, 10),
            (272, -297, -134, 26),
            (265, -260, -198, 27),
            (276, -200, -213, 22),
            (297, -180, -259, 15),
            (294, -228, -293, 10),
            (267, -253, -272, 1),
        ],
        'bd4221',
        'ff9331',
        7,
        3,
    )
    lock(
        [
            (132, -50, 219, 12),
            (186, -72, 226, 28),
            (249, -141, 212, 29),
            (277, -149, 165, 23),
            (281, -98, 140, 16),
            (314, -72, 163, 9),
            (314, -96, 185, 1),
        ],
        'b84123',
        'ff8c35',
        7,
        3,
    )
    lock(
        [
            (274, 44, 154, 6),
            (338, 38, 172, 13),
            (377, 12, 135, 13),
            (373, 13, 87, 9),
            (401, 31, 66, 6),
            (414, 57, 84, 1),
        ],
        'd15227',
        'ff9c3d',
        6,
        3,
    )
    lock(
        [
            (338, 73, -25, 7),
            (378, 64, -54, 16),
            (389, 66, -112, 13),
            (361, 70, -155, 10),
            (382, 89, -192, 7),
            (405, 88, -164, 1),
        ],
        'd15523',
        'ffa345',
        6,
        3,
    )
    gold = 'ffbd50'
    body.form(ear, gold, point(s * 0.241, 0.135, -0.048), Vector((0.007,) * 3))
    spiral = []
    for i in range(24):
        t = i / 23
        a, r = t * 3.25 * pi, 0.028 - 0.024 * t
        spiral.append(
            (
                point(s * (0.241 + r * sin(a)), 0.151, -0.077 + r * cos(a)),
                0.003,
                0.003,
                gold,
                bind(-0.077),
            )
        )
    body.sweep(spiral, 7, (0, 1, 0))


def features(body, face):
    # Round off the underlip and blend the chin into the whisker pad before
    # the shared jaw cut so the smile keeps its shape through a spoken line.
    face.form(
        'Head',
        poodle.bib,
        point(0, 0.219, -0.095),
        Vector((0.083, 0.093, 0.044)) * poodle.head,
        sides=24,
    )
    for s, side in [(-1, 'L'), (1, 'R')]:
        brow = []
        for i in range(12):
            t = i / 11
            x, y = 0.041 + 0.093 * t, 0.149 - 0.041 * t - 0.025 * t**2
            z = 0.085 + 0.023 * sin(pi * t) + s * 0.004 - 0.011 * t
            w = (0.0006 + 0.008 * sin(pi * t) ** 0.85 * (1.2 - t)) * poodle.head
            brow.append((point(s * x, y, z), w, w, '321923', 'Brow' + side))
        body.sweep(brow, 8, (0, 0, 1))
        lash = [
            (point(s * x, y, z), w, w, '221321', 'EyeRim' + side)
            for x, y, z, w in [
                (0.081, 0.154, 0.065, 0.001),
                (0.103, 0.14, 0.066, 0.003),
                (0.122, 0.127, 0.058, 0.004),
                (0.136, 0.119, 0.062, 0.002),
                (0.144, 0.11, 0.071, 0.0004),
            ]
        ]
        body.sweep(lash, 7, (0, 1, 0))


def full_coat(shell, path):
    # Carry the fleece over the rump, down the back of each thigh and
    # over the toes. Remesh it into the legs before diffusing skin weights.
    shell.form('Seat', poodle.coat, (0, -0.213, 0.433), (0.15, 0.154, 0.139))
    for s, side in [(-1, 'L'), (1, 'R')]:
        shell.form(
            'Hip' + side,
            poodle.coat,
            (-s * 0.091, -0.232, 0.384),
            (0.085, 0.12, 0.143),
            (-16, 0, 0),
        )
        for points, labels, spread in crew.legs:
            y, z = points[-1]
            shell.form(
                labels[-1] + side,
                poodle.bib,
                (s * spread, y + 0.004, z + 0.025),
                (0.057, 0.057, 0.044),
                (-9, 0, 0),
            )

            # Overlapping tufts break up the silhouette along each moving
            # segment. Stop at the elbow to leave the jacket smooth.
            for j in (1, 2):
                start, end = Vector(points[j]), Vector(points[j + 1])
                count = 4 if j == 1 else 2
                for k in range(count):
                    t = (k + 0.33) / count
                    depth, high = start.lerp(end, t)
                    for a in range(5):
                        angle = 2 * pi * a / 5 + k * 0.53
                        x = spread + 0.043 * cos(angle)
                        y = depth + 0.05 * sin(angle)
                        z = high + 0.011 * cos(angle + k)
                        radius = 0.032 + 0.005 * sin(angle * 2 + k)
                        shell.form(
                            labels[j] + side,
                            poodle.coat,
                            (s * x, y, z),
                            (radius, radius, 0.034),
                            sides=10,
                        )

        for j in range(9):
            a = (j - 3) * 0.49
            shell.form(
                'Hip' + side,
                poodle.coat,
                (-s * (0.118 + 0.010 * sin(j * 3)), -0.23 + 0.098 * sin(a), 0.391 + 0.124 * cos(a)),
                (0.056, 0.05, 0.05),
            )
    # Scallop both edges of the plume along the same wagging tail.
    for j in range(1, 3):
        start, end = path[j], path[j + 1]
        tangent = (end - start).normalized()
        across = Vector((1, 0, 0)).cross(tangent)
        for k in range(4):
            t = k / 4
            r = 0.048 - 0.035 * t * (j - 1)
            for a in range(5):
                angle = a * 2 * pi / 5 + 0.28 * k
                center = start.lerp(end, t) + across * (1.22 * r * cos(angle))
                center.x += r * sin(angle)
                width = 0.034 - 0.009 * t * (j - 1)
                shell.form(
                    'Tail' + str(j), poodle.bib, center, (width, 1.15 * width, width), sides=10
                )


def jacket_panels(body):
    # Tailor the two fronts around the rib cage. Each row runs from the
    # turned inner edge of the lapel, over the shoulder, into the waist.
    # Height, half-width, front, gap angle, lapel width and leather shade.
    rows = [
        (0.287, 0.151, 0.315, 0, 0.065, '14121d'),
        (0.281, 0.190, 0.354, 0, 0.068, '1b1520'),
        (0.285, 0.201, 0.364, 0, 0.068, '221926'),
        (0.294, 0.204, 0.368, 0, 0.068, '372435'),
        (0.295, 0.204, 0.368, 0, 0.068, poodle.trim),
        (0.301, 0.204, 0.368, 0, 0.068, poodle.trim),
        (0.302, 0.204, 0.368, 0, 0.068, '281d2a'),
        (0.314, 0.203, 0.367, 0, 0.068, '372a36'),
        (0.319, 0.199, 0.364, 0, 0.068, '18151e'),
        (0.325, 0.201, 0.366, 0, 0.068, '322634'),
        (0.366, 0.211, 0.369, 0, 0.078, '332735'),
        (0.383, 0.213, 0.370, 0.011, 0.096, '382938'),
        (0.433, 0.216, 0.371, 0.101, 0.177, '352836'),
        (0.487, 0.207, 0.367, 0.218, 0.267, '352836'),
        (0.546, 0.187, 0.361, 0.344, 0.345, '392b39'),
        (0.578, 0.164, 0.356, 0.459, 0.448, '3d303f'),
        (0.586, 0.160, 0.354, 0.512, 0.292, '332633'),
        (0.612, 0.149, 0.352, 0.646, 0.412, '3b2937'),
        (0.650, 0.131, 0.348, 0.954, 0.321, '342431'),
        (0.673, 0.140, 0.341, 1.105, 0.245, '453240'),
        (0.675, 0.141, 0.341, 1.108, 0.245, poodle.trim),
        (0.683, 0.144, 0.341, 1.126, 0.242, poodle.trim),
        (0.685, 0.144, 0.341, 1.134, 0.241, '453240'),
        (0.691, 0.144, 0.338, 1.146, 0.236, '34222e'),
        (0.689, 0.127, 0.324, 1.146, 0.236, '201923'),
    ]
    for s in (-1, 1):
        panel = []
        for z, width, front, angle, lapel, leather in rows:
            row = []

            def stitch(a, lift, color):
                # Let the hem rise at the front legs and roll underneath.
                back = max(0, -cos(a))
                rise = (0.012 * sin(a) ** 2 + 0.051 * back**2) * ramp((0.42 - z) / 0.104)
                x = (width + lift) * sin(a)
                y = 0.177 + (front - 0.177 + lift) * cos(a)
                # Pull the collar against the nape, flare over the ribs.
                y += back * (0.068 * ramp((z - 0.53) / 0.105) - 0.028 * ramp((z - 0.30) / 0.10))
                row.append((Vector((s * x, y, z + rise)), color))

            fold = ramp((z - 0.356) / 0.122)
            lip = 0.004 + fold * 0.016
            stitch(angle, -0.035, '17131e')
            stitch(angle, lip, '221421')
            stitch(angle + lapel * 0.12, lip, poodle.trim if fold else 'b78f71')
            stitch(angle + lapel * 0.27, lip, poodle.trim if fold else 'b78f71')
            stitch(angle + lapel * 0.31, lip, '412938')
            stitch(angle + lapel, lip * 0.86, '53404c')
            stitch(angle + lapel, 0, '1b141e')
            edge = angle + lapel
            for i in range(1, 6):
                stitch(edge + (1.51 - edge) * i / 6, 0, leather)
            # Shoulder piping is sewn into the panel and ends at the welt.
            trim = poodle.trim if z >= 0.325 else leather
            stitch(1.51, 0, leather)
            stitch(1.54, 0.001, trim)
            stitch(1.58, 0.001, trim)
            stitch(1.61, 0, leather)
            for a in (1.82, 2.03, 2.24, 2.45, 2.66, 2.89, pi):
                stitch(a, 0, leather)
            panel.append(row if s < 0 else row[::-1])
        body.surface('Chest', panel, caps=False)


def jacket(body, shell, path):
    # Keep the poodle's remeshed trunk. Replace the racing buckle with a lined,
    # open collar, raised lapels and an enamel heart on the exposed bib.
    dogs.torso(crew.Skin(), shell, breed, poodle, None)
    full_coat(shell, path)
    # A ribbed hem at the waist, and stitched shoulder piping.
    body.sweep(
        [
            ((0, y, 0.462), w, d, shade, 'Spine')
            for y, w, d, shade in [
                (-0.086, 0.085, 0.078, '19151f'),
                (-0.081, 0.102, 0.096, '241f29'),
                (-0.068, 0.104, 0.1, '312432'),
                (-0.066, 0.106, 0.102, poodle.trim),
                (-0.057, 0.11, 0.106, poodle.trim),
                (-0.055, 0.111, 0.108, '211822'),
                (-0.018, 0.128, 0.122, '302334'),
                (0.03, 0.139, 0.14, '342836'),
            ]
        ],
        20,
    )
    jacket_panels(body)
    for s in (-1, 1):
        body.form('Chest', '231b24', (s * 0.220, 0.18, 0.445), (0.009, 0.051, 0.053), sides=10)
        body.form('Chest', 'd59f73', (s * 0.226, 0.18, 0.445), (0.008, 0.043, 0.045), sides=10)
        body.form('Chest', '591b35', (s * 0.230, 0.18, 0.445), (0.007, 0.039, 0.041), sides=10)
        body.form('Chest', 'ffcc8a', (s * 0.237, 0.18, 0.445), (0.004, 0.015, 0.015), sides=8)
        body.sweep(
            [
                (
                    (
                        s * 0.238,
                        0.18 + 0.036 * cos(i * pi / 10),
                        0.445 + 0.017 * cos(i * pi / 10) + 0.01 * sin(i * pi / 10),
                    ),
                    0.003,
                    0.003,
                    'ffcc8a',
                    'Chest',
                )
                for i in range(21)
            ],
            6,
        )
    for s in (-1, 1):
        body.form('Chest', 'efc697', (s * 0.096, 0.361, 0.543), (0.013, 0.006, 0.013), sides=8)
        body.sweep(
            [
                ((s * x, y, z), 0.003, 0.003, '38202a', 'Chest')
                for x, y, z in [
                    (0.093, 0.326, 0.611),
                    (0.062, 0.357, 0.565),
                    (0.036, 0.372, 0.538),
                    (0, 0.379, 0.517),
                ]
            ],
            7,
        )
    for depth, radius, color in [(0.38, 0.002, '461629'), (0.387, 0.0018, 'ff393c')]:
        rings = []
        for k in (0.35, 1, 0.84, 0.18):
            row = []
            for i in range(24):
                a = i * pi / 12
                x = 16 * sin(a) ** 3
                z = 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)
                row.append((Vector((k * radius * x, depth, 0.502 + k * radius * z)), color))
            rings.append(row)
            depth += 0.003
        body.surface('Chest', rings)


def ramp(t):
    return min(1, max(0, t))


def fleece(p):
    # The collar and hem compress the coat. Keep the paw pads on the ground.
    _, y, z = p
    loose = ramp((-y - 0.072) / 0.058) if y < -0.05 else ramp((0.307 - z) / 0.05)
    return loose * ramp((z - 0.022) / 0.04)


def coat(p):
    x, y, z = p
    if -0.05 < y < 0.128 and 0.366 < z < 0.615:
        return poodle.uniform
    if y > 0.24 and z > 0.5:
        return mix(poodle.coat, poodle.bib, 0.45 + ramp((z - 0.5) / 0.18) * 0.34)
    light = ramp((0.31 - z) / 0.24) if z < 0.31 else ramp((z - 0.44) / 0.22)
    return mix('efae73', 'ffe4b9', 0.24 + 0.62 * light + 0.05 * dogs.mottling(p, 43))


def woolly_legs(fore, z):
    # Fill the narrow wrists between the elbow and paw without expanding
    # the sole or pushing the shoulder through the fitted jacket.
    upper = 1.53 if fore else 1.14
    width = 1.83 - (1.83 - upper) * ramp((z - 0.165) / 0.102)
    width += (1.06 - upper) * ramp((z - 0.267) / 0.071)
    return 1 + (width - 1) * ramp((z - 0.04) / 0.036)


def bounce(rig):
    # Bake follow-through into the same 48-interval stride as the paws. The
    # phase offsets keep the tips trailing the ears, including across the seam.
    data = rig.animation_data
    for strip in data.nla_tracks:
        if strip.name not in ('Walk', 'Run', 'Climb'):
            continue
        data.action = strip.strips[0].action
        run = strip.name == 'Run'
        for i in range(49):
            wave = i * pi / 24
            for side, sign in [('L', 1), ('R', -1)]:
                for joint, lag, gain in [('Curl', 1.9, 0.74), ('CurlTip', 2.72, 1)]:
                    a = 2 * wave - lag + sign * 0.21
                    strength = radians(13 if run else 6) * gain
                    bone = rig.pose.bones[joint + side]
                    bone.rotation_euler = (
                        strength * (sin(a) - (0.5 if run else 0)),
                        strength * (0.46 * sign * cos(a) + 0.3 * sin(wave - lag)),
                        strength * 0.25 * cos(wave - lag),
                    )
                    bone.keyframe_insert('rotation_euler', frame=1 + i)
        data.action = None


class Skin(crew.Skin):
    def join_throat(self):
        """Bridge the fitted skull and clipped coat, leaving the moving jaw clear."""
        import bmesh

        # Open the overlapping caps. The nape rises higher than the throat.
        cut = set()
        for i in self.trunk:
            _, y, z = self.vertices[i]
            if y > 0.1 and z > 0.667 - 0.27 * (y - 0.26):
                cut.add(i)
        for i in self.skull:
            x, y, z = self.vertices[i]
            if z < 0.766 and (x / 0.082) ** 2 + ((y - 0.28) / 0.087) ** 2 < 1:
                cut.add(i)

        rims = set()
        keep = []
        for face in self.faces:
            if cut.isdisjoint(face):
                keep.append(face)
            else:
                rims.update(i for i in face if i not in cut)

        # Include the adjacent triangles in the relaxation so the new rows
        # follow the slope of the cheeks and the front of the neck.
        def neighbors(region):
            return {i for f in keep if not region.isdisjoint(f) for i in f}

        inner = neighbors(rims)
        anchors = neighbors(inner)
        patch = [f for f in keep if not anchors.isdisjoint(f)]
        mesh = bmesh.new()
        verts = {i: mesh.verts.new(self.vertices[i]) for i in sorted({i for f in patch for i in f})}
        for face in patch:
            mesh.faces.new([verts[i] for i in face])
        border = {verts[i] for i in rims}
        edges = [e for e in mesh.edges if e.is_boundary and all(v in border for v in e.verts)]
        assert len(edges) == len(rims)
        bridge = bmesh.ops.bridge_loops(mesh, edges=edges)
        bmesh.ops.subdivide_edges(mesh, edges=bridge['edges'], cuts=2, use_grid_fill=True)

        # Subdivision invalidates Blender's vertex handles. Original vertices
        # precede the new ones, which all belong to the bridge.
        ids = list(verts)
        band = []
        for j, v in enumerate(mesh.verts):
            if j >= len(verts):
                ids.append(len(self.vertices))
                self.vertices.append(v.co.copy())
                self.colors.append(dogs.tint(poodle.bib))
                self.uv.append((0, 0))
            else:
                assert v.co == self.vertices[ids[j]]
                if ids[j] not in anchors:
                    continue
            band.append(v)
        mesh.verts.index_update()
        core = [v for v in band if ids[v.index] not in anchors or ids[v.index] in rims]
        for region, factor in [(band, 0.28)] * 4 + [(core, 0.52)] * 5:
            bmesh.ops.smooth_vert(
                mesh, verts=region, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True
            )
        for v in band:
            # Tuck the throat back slightly below the chin.
            tuck = ramp(1 - ((v.co.z - 0.678) / 0.052) ** 2)
            if ids[v.index] in anchors and ids[v.index] not in inner:
                tuck *= 0.4
            v.co.y -= 0.009 * tuck * ramp((v.co.y - 0.27) / 0.06)
            v.co.x *= 1 - 0.044 * tuck
        mesh.normal_update()
        assert all(v.is_manifold for v in band)
        for f in mesh.faces:
            if any(v.index >= len(verts) for v in f.verts):
                keep.append(tuple(ids[v.index] for v in f.verts))

        # Carry head motion down the throat gradually, keeping the jaw
        # weights and the fitted chest outside the join intact.
        for key, indices in self.groups.items():
            self.groups[key] = [i for i in indices if i not in rims]
        for v in band:
            i = ids[v.index]
            self.vertices[i] = v.co.copy()
            normal = sum((e.other_vert(v).normal for e in v.link_edges), Vector())
            self.normals[i] = (v.normal + normal / len(v.link_edges)).normalized()
            if i in anchors and i not in rims:
                continue
            t = ramp((v.co.z + 0.24 * (v.co.y - 0.26) - 0.611) / 0.12)
            w = t * t * (3 - 2 * t)
            for joint, weight in [('Chest', 1 - w), ('Head', w)]:
                self.groups.setdefault((joint, weight), []).append(i)
            self.colors[i] = dogs.tint(mix(poodle.coat, poodle.bib, 0.8 - 0.48 * w))
        mesh.free()

        # Compact the skin before baking ambient occlusion and binding the rig.
        remap = {i: j for j, i in enumerate(i for i in range(len(self.vertices)) if i not in cut)}
        self.faces = [tuple(remap[i] for i in face) for face in keep]
        self.vertices = [self.vertices[i] for i in remap]
        self.colors = [self.colors[i] for i in remap]
        self.uv = [self.uv[i] for i in remap]
        self.normals = {remap[i]: n for i, n in self.normals.items() if i in remap}
        self.groups = {
            k: [remap[i] for i in indices if i in remap] for k, indices in self.groups.items()
        }

    def sculpt(self, shell, voxel, triangles, pigment, face_scale=None, *, refine=None):
        start = len(self.vertices)
        super().sculpt(
            shell, voxel, 5200 if face_scale else 6110, pigment, face_scale, refine=refine
        )
        # Keep the close-clipped muzzle and neck smooth. Bake the highlights and the
        # direction of each body tuft into the vertices, so they follow the gait.
        if face_scale:
            self.skull = range(start, len(self.vertices))
            return
        self.trunk = range(start, len(self.vertices))
        for i in range(start, len(self.vertices)):
            p, normal = self.vertices[i], self.normals[i]
            # Compress the chest wool inside the leather. Keep the exposed
            # bib, neck and forelegs outside this band in their natural shape.
            if p.y > 0 and 0.236 < p.z < 0.66:
                fit = ramp((p.z - 0.236) / 0.06) * ramp((0.66 - p.z) / 0.08)
                fit *= ramp(p.y / 0.052) * ramp((abs(p.x) - 0.034) / 0.052)
                p.x *= 1 - 0.27 * fit
                p.y -= (p.y - 0.177) * 0.14 * fit
            amount = fleece(p)
            if amount <= 0:
                continue
            q = p / 0.055
            distances, centers = voronoi(q)
            radius = distances[0]
            crown = ramp(1 - radius * radius)
            outward = q - centers[0]
            tangent = outward - normal * normal.dot(outward)
            p += normal * (amount * 0.011 * (crown - 0.27))
            self.normals[i] = (normal + tangent * (amount * 0.49)).normalized()
            color = self.colors[i]
            shade = amount * (crown - 0.64)
            self.colors[i] = tuple(
                ramp(c + shade * w) for c, w in zip(color, (0.09, 0.17, 0.2))
            ) + (1,)


def smile(x, y):
    t = min(1, max(0, (y - 0.15) / 0.18))
    # Compensate for the lifted cheek on the fitted skull. Keep the line
    # low at the incisors so that it rises only at the corner of the smile.
    return -0.042 - 0.059 * sin(2.18 * t) - 0.006 * t + 0.006 * (x / 0.09) ** 2


def build(args):
    crew.reset()
    args.output.mkdir(parents=True, exist_ok=True)
    body = Skin()
    # A softly tapered, upswept plume on the three existing tail joints.
    path, _ = dogs.tail(poodle.tail)
    path[2] = Vector((0, -0.519, 0.636))
    path[-1] = Vector((0, -0.418, 0.799))
    widths = [0.048, 0.051, 0.055, 0.061, 0.064, 0.065, 0.06, 0.05, 0.03, 0.005]
    crew.dog(
        body,
        1,
        poodle.uniform,
        poodle.trim,
        False,
        False,
        paint=coat,
        tail=(path, widths),
        tail_curve='curl',
        torso=lambda body, shell: jacket(body, shell, path),
        limb_scale=woolly_legs,
    )
    start = len(body.vertices)
    crew.portrait(
        body,
        1,
        poodle.head,
        False,
        False,
        paint=lambda p: dogs.pigment(breed, poodle, (p - origin) / poodle.head, True),
        pinna=mane,
        chin=poodle.bib,
        groom=lambda face: features(body, face),
        slant=0.009,
        lip=smile,
    )
    # Soften the stop and lift the nose, carrying both lips and nostrils with it.
    for i in range(start, len(body.vertices)):
        v = body.vertices[i]
        t = min(1, max(0, ((v.y - origin.y) / poodle.head - 0.17) / 0.15))
        # Slim the jawline below the lip and keep the eyes above the bridge.
        z = (v.z - origin.z) / poodle.head
        v.z += (max(0, -z - 0.105) * 0.17 + 0.007 * t * t) * poodle.head
        v.z += 0.021 * min(1, max(0, (z + 0.02) * 20)) * (1 - t) * poodle.head
        if body.colors[i] == dogs.tint('563133'):
            v.y -= 0.025 * poodle.head
        if body.colors[i] == dogs.tint('33252d'):
            body.colors[i] = dogs.tint('26181d')
    # A sidelong glance. Only the inner iris rings and catchlights move,
    # leaving the lid margins fitted to the socket throughout a blink.
    for side, s in [('R', 1), ('L', -1)]:
        for i in body.groups['Eye' + side, 1]:
            v = body.vertices[i]
            offset = (v - origin) / poodle.head
            u = (s * offset.x - 0.089) * 0.84 - (offset.y - 0.139) * 0.54
            f = max(0, 1 - (u / 0.056) ** 2 - ((offset.z - 0.055) / 0.037) ** 2)
            v.x += 0.008 * f * poodle.head
            v.y -= s * 0.004 * f * poodle.head
    dogs.fit(body, breed, poodle, start)
    # The backs of the hocks and haunches roll onto the deck when sitting.
    # Compress the fleece toward the joint there, fading out above the fold
    # and below the ankle. Leave pad height and the shared pose intact.
    for p in body.vertices[:start]:
        hock = ramp((p.z - 0.025) / 0.035) * ramp((0.245 - p.z) / 0.08)
        hip = ramp((p.z - 0.26) / 0.11) * ramp((0.53 - p.z) / 0.065)
        p.y += hock * 0.59 * max(0, -p.y - 0.278)
        p.y += hip * 0.35 * max(0, -p.y - 0.311)
    body.join_throat()
    rig = body.bind(crew.empty('LOD0', parent=crew.empty(args.id)))
    dogs.animate(rig, breed, poodle, path, (4, 3, 0.00, 0.78, 0.40))
    bounce(rig)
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
