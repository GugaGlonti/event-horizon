"""Guga, grizzly flight engineer. MIT. Metres, facing Blender +Y, up +Z."""

import argparse
import json
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bear_crew
import bears
from bears import dye, ease, sides
from crew import empty, export, preview, reset

leather, seam, piping = '27212e', '151320', '615463'
coral, gold, blond = 'ff7062', 'ffbd51', 'ffa54c'
bear_crew.cast['guga'] = bear_crew.Cast(
    'gravel',
    1,
    (1.045, 0.267, 0.112, 0.86, 0.05, 0.006, 0.81),
    ('a44422', 'e68136', 'ffcf87', 'c05a28', '733321', '405a77'),
    (leather, piping, coral, 0.52),
)


def color(code):
    return tuple(c / 255 for c in bytes.fromhex(code)) + (1,)


class Guga(bear_crew.CrewBear):
    def sculpt(self, shell, voxel, triangles, pigment, *, face=False):
        # Dye the articulated forelegs themselves so the sleeves bend with
        # the elbow and clear the planted paw on the four-footed run.
        sleeve = any(('Shoulder' + side, 1) in shell.groups for side, _ in sides)
        start = len(self.vertices)
        super().sculpt(shell, voxel, 7440 if face else triangles, pigment, face=face)
        if sleeve:
            sign = 1 if ('ShoulderR', 1) in shell.groups else -1
            for i in range(start, len(self.vertices)):
                p = self.vertices[i]
                # Gather the sleeve inside the turnback above the wrist.
                center = Vector((0.3564 * sign, 0.045 - (p.z - 0.79) * 0.18, p.z))
                p -= (p - center) * (0.18 * ease(1 - abs(p.z - 0.815) / 0.106))
                if p.z > 0.827:
                    self.colors[i] = color(dye(leather, '43394a', 0.32 * ease((p.z - 1.08) * 3)))
                    p.x += (1 if p.x > 0 else -1) * 0.008 * ease((p.z - 0.8) * 10)

    def form(self, joint, tint, *args, **kwargs):
        # The shared head sets up animated eye sockets. Fill them below with
        # a single painted almond-shaped surface per eye.
        if not joint.startswith('Eye'):
            super().form(joint, tint, *args, **kwargs)


def eyes(body):
    for side, s in sides:
        joint = 'Eye' + side
        origin = body.joints[joint][0]
        rows = []
        # The iris and pupil end at the lid margin. A blink collapses the
        # entire eye, including its inked outline and catchlight, together.
        for j in range(31):
            u = j / 15 - 1
            arc = max(0.015, 1 - u * u)
            x = u * 0.058
            y = 0.019 - 0.029 * u * s - 0.014 * u**2
            bottom = -0.013 * arc
            top = 0.024 * arc**0.82
            stripe = []
            for h in range(14):
                f = h / 13
                z = bottom + (top - bottom) * f
                radius = ((x - 0.005 + 0.003 * s) ** 2 + (z - 0.004) ** 2) ** 0.5
                tint = '211722' if h in (0, 12, 13) else 'ffefd3'
                if 0 < h < 12 and radius < 0.024:
                    iris = dye('1b1118', '536988', ease((radius - 0.011) / 0.004))
                    iris = dye(iris, '28344a', ease((radius - 0.016) / 0.003))
                    tint = dye(iris, tint, ease((radius - 0.020) / 0.004))
                stripe.append((origin + Vector((x, y + 0.003 * sin(pi * f) * arc, z)), tint))
            for z in [top, bottom]:
                stripe.append((origin + Vector((x, y - 0.025, z)), '30171a'))
            rows.append(stripe)
        body.surface(joint, rows)
        bear_crew.CrewBear.form(
            body,
            joint,
            'fffcf0',
            origin + Vector((0.010, 0.023 - 0.005 * s, 0.011)),
            (0.003, 0.002, 0.003),
            sides=8,
        )


def cubic(a, b, c, d, t):
    return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t**3


def glasses(body):
    # Wrap the two squared rims around the stop. Use the same skull joint
    # for the hinges, temples and double bridge, clear of the eyelids.
    def at(x, y, z):
        return body.center + Vector((x, y, z))

    def wire(points, radius):
        body.sweep([(v, radius, radius, gold, 'Head') for v in points], 8, (0, 1, 0))

    # The inside corner slopes up along the muzzle, so a complete rim is
    # visible even from the front. Guides in millimetres, starting at the hinge.
    rim = [
        (240, 198, 78),
        (238, 202, 122),
        (225, 210, 126),
        (178, 223, 126),
        (120, 240, 126),
        (49, 265, 131),
        (46, 266, 96),
        (43, 268, 67),
        (81, 271, 65),
        (106, 266, 17),
        (126, 262, -20),
        (143, 242, -19),
        (185, 224, -18),
        (239, 203, -16),
        (243, 198, 4),
        (240, 198, 78),
    ]
    for _, s in sides:
        ring = []
        points = [at(s * x * 0.001, y * 0.001, z * 0.001) for x, y, z in rim]
        for k in range(0, len(points) - 1, 3):
            a, b, c, d = points[k : k + 4]
            for i in range(8):
                t = i / 8
                ring.append(cubic(a, b, c, d, t))
        ring.append(ring[0])
        wire(ring, 0.0045)
        hinge = at(s * 0.24, 0.198, 0.078)
        body.form('Head', 'ffd278', hinge, (0.013, 0.011, 0.010), shape=0.44, sides=10)
        body.sweep(
            [
                (hinge, 0.006, 0.007, gold, 'Head'),
                (at(s * 0.278, 0.135, 0.079), 0.005, 0.006, gold, 'Head'),
                (at(s * 0.286, 0.04, 0.086), 0.005, 0.006, gold, 'Head'),
                (at(s * 0.248, -0.062, 0.05), 0.006, 0.007, '8b4d2e', 'Head'),
            ],
            8,
            (0, 0, 1),
        )
    wire(
        [at(x, 0.27 - 2.4 * x * x, 0.129 - 0.65 * x * x) for x in (-0.08, -0.047, 0, 0.047, 0.08)],
        0.0038,
    )
    wire(
        [at(x, 0.27 - 1.8 * x * x, 0.096 - 4 * x * x) for x in (-0.046, -0.024, 0, 0.024, 0.046)],
        0.006,
    )


def waves(body):
    # Cubic locks with a warm highlight on the crest and a darker underside.
    # Guide points are in millimetres from the same origin as the muzzle.
    def lock(points, width, depth, shade=blond, axis=(0, 1, 0)):
        a, b, c, d = [body.center + Vector(p) * 0.001 for p in points]
        rows = []
        for j in range(13):
            t = j / 12
            p = cubic(a, b, c, d, t)
            r = (0.39 + 0.55 * sin(t * pi) ** 0.78) * (1 - t**3) + 0.012
            tint = dye('b65b24', shade, ease(t * 3.3))
            rows.append((p, depth * r * 0.001, width * r * 0.001, tint, 'Head'))
        body.sweep(rows, 10, axis)

    # A swept quiff, a low curled forelock and two split tips over the part.
    lock([(118, 66, 156), (160, 138, 267), (36, 168, 264), (-67, 143, 272)], 52, 65)
    lock([(-125, 81, 151), (-130, 160, 262), (-32, 156, 246), (-68, 109, 309)], 52, 65)
    lock([(115, 113, 179), (99, 226, 257), (-61, 233, 212), (30, 222, 141)], 39, 45, 'ffb355')
    lock([(69, 143, 200), (-39, 200, 262), (-100, 190, 126), (-179, 148, 232)], 46, 46)
    lock([(18, 120, 200), (-81, 146, 224), (-136, 217, 198), (-172, 150, 152)], 32, 34, 'e88035')
    lock([(128, 91, 157), (100, 142, 250), (-9, 100, 239), (-87, 118, 306)], 32, 35, 'ffc361')
    lock([(56, 40, 205), (41, 47, 298), (-33, 0, 302), (-148, -18, 290)], 34, 40)
    lock([(40, 81, 192), (63, 124, 297), (-110, 119, 330), (-151, 92, 293)], 25, 24, 'ffc772')
    lock([(118, 104, 181), (170, 169, 276), (61, 177, 278), (-24, 166, 283)], 26, 20, 'ffc269')
    lock([(-43, 115, 208), (-111, 166, 227), (-168, 168, 139), (-203, 132, 205)], 26, 23, 'ffc16b')
    for _, s in sides:
        lock(
            [(s * 57, 48, 195), (s * 109, 128, 237), (s * 211, 145, 192), (s * 245, 77, 97)], 42, 47
        )
        lock(
            [(s * 125, 90, 178), (s * 214, 161, 188), (s * 229, 73, 137), (s * 294, 66, 139)],
            27,
            32,
            'eb8738',
        )
        lock(
            [(s * 163, 111, 135), (s * 250, 121, 176), (s * 275, 65, 56), (s * 272, -11, 52)],
            32,
            27,
            'd5762d',
            (1, 0, 0),
        )
        lock(
            [(s * 71, 85, 181), (s * 102, 2, 286), (s * 86, -167, 248), (s * 147, -218, 130)],
            53,
            64,
            'd1742c',
            (1, 0, 0),
        )
    lock([(0, 62, 185), (0, -74, 297), (0, -177, 237), (0, -241, 116)], 87, 54, 'df7932', (1, 0, 0))


def jacket(body):
    body.bone('Seat', Vector((0, 0, 0.72)))
    body.bone('Chest', Vector((0, 0, 0.72)), 'Seat')
    body.bone('Tail', Vector((0, -0.275, 0.676)), 'Seat')
    coat = body.spec.coat[0]
    body.form('Tail', coat, (0, -0.305, 0.65), (0.081, 0.084, 0.08))
    # North's long, tapering back with a trim waist. Keep the grizzly's
    # width across the chest so the sleeves meet the shoulder caps.
    rows = []
    for z, w, back, front, tint in [
        (0.413, 0.096, -0.064, 0.084, coat),
        (0.48, 0.235, -0.214, 0.213, coat),
        (0.59, 0.35, -0.286, 0.315, coat),
        (0.728, 0.385, -0.326, 0.366, coat),
        (0.761, 0.386, -0.327, 0.368, coat),
        (0.767, 0.395, -0.336, 0.379, '992f39'),
        (0.788, 0.396, -0.336, 0.379, coral),
        (0.849, 0.391, -0.333, 0.375, coral),
        (1.0, 0.395, -0.306, 0.379, coral),
        (1.173, 0.426, -0.281, 0.396, coral),
        (1.30, 0.429, -0.261, 0.362, coral),
        (1.36, 0.402, -0.252, 0.343, coral),
        (1.374, 0.398, -0.25, 0.345, 'a43635'),
        (1.39, 0.394, -0.248, 0.342, coral),
        (1.403, 0.384, -0.246, 0.332, 'a43635'),
        (1.411, 0.344, -0.24, 0.317, coat),
        (1.52, 0.269, -0.196, 0.274, 'bb5827'),
        (1.62, 0.231, -0.164, 0.265, 'c7662e'),
        (1.725, 0.206, -0.117, 0.237, coat),
        (1.81, 0.174, -0.075, 0.222, coat),
    ]:
        ring = []
        for i in range(48):
            a = 2 * pi * i / 48
            ring.append(
                (
                    Vector(
                        (
                            -w * sin(a),
                            back + (front - back) * (1 + cos(a)) / 2,
                            z
                            + 0.074
                            * ease((z - 1.24) / 0.123)
                            * ease((1.57 - z) / 0.14)
                            * max(0, cos(a)) ** 2,
                        )
                    ),
                    tint,
                )
            )
        rows.append(ring)
    # Blend the throat into the skull above the collar. The head turns
    # almost 90 degrees relative to the chest in the four-paw gallop.
    body.surface('Chest', rows)
    chest = body.groups['Chest', 1]
    for ring, weight in zip(reversed(rows), (1, 0.78, 0.24)):
        indices = chest[-len(ring) :]
        del chest[-len(ring) :]
        body.groups.setdefault(('Head', weight), []).extend(indices)
        if weight < 1:
            body.groups.setdefault(('Chest', 1 - weight), []).extend(indices)

    # Leather panels sweep from a folded zipper tape around to the back.
    # Each row carries the opening angle and lip overhang at the collar.
    for s in (-1, 1):
        panel = []
        zipline = []
        for z, w, back, front, gap, fold, tint in [
            (0.81, 0.389, -0.34, 0.389, 0.11, 0, seam),
            (0.815, 0.415, -0.364, 0.403, 0.11, 0, seam),
            (0.83, 0.416, -0.365, 0.405, 0.11, 0, '413644'),
            (0.88, 0.415, -0.36, 0.405, 0.12, 0, leather),
            (0.896, 0.416, -0.358, 0.406, 0.12, 0, seam),
            (0.918, 0.426, -0.364, 0.418, 0.12, 0, leather),
            (1.02, 0.433, -0.349, 0.423, 0.15, 0, leather),
            (1.17, 0.463, -0.326, 0.428, 0.22, 0, leather),
            (1.263, 0.465, -0.311, 0.404, 0.30, 0, leather),
            (1.316, 0.449, -0.301, 0.391, 0.374, 0.012, leather),
            (1.332, 0.442, -0.298, 0.388, 0.394, 0.035, seam),
            (1.344, 0.435, -0.296, 0.385, 0.41, 0.07, piping),
            (1.384, 0.42, -0.289, 0.376, 0.47, 0.063, '383142'),
            (1.471, 0.378, -0.269, 0.347, 0.596, 0.051, '342c39'),
            (1.538, 0.335, -0.241, 0.316, 0.714, 0.03, piping),
            (1.548, 0.326, -0.235, 0.303, 0.726, 0.024, seam),
            (1.527, 0.272, -0.187, 0.228, 0.785, 0.004, leather),
            (1.453, 0.246, -0.174, 0.22, 0.72, 0, seam),
        ]:

            def station(a, offset=0):
                lift = fold * ease((1.53 - a) * 2)
                drop = lift * 1.53 * ease((a - gap) * 4) - 0.03 * ease((z - 1.4) * 9) * sin(a) ** 2
                return Vector(
                    (
                        s * (w + lift) * sin(a),
                        (front + back) / 2 + ((front - back) / 2 + lift + offset) * cos(a),
                        z - drop,
                    )
                )

            row = [
                (station(gap, -0.054 + 0.043 * ease((z - 1.48) / 0.06)), seam),
                (station(gap, -0.004), seam),
                (station(gap, 0.004), piping),
                (station(gap + 0.046, 0.005), piping),
                (station(gap + 0.057), seam),
            ]
            if 0.815 <= z <= 1.316:
                zipline.append(station(gap + 0.028, 0.009))
            row.extend(
                (station(a), tint)
                for a in [gap + 0.075 + (pi - gap - 0.075) * j / 24 for j in range(25)]
            )
            panel.append(row if s < 0 else row[::-1])
        body.surface('Chest', panel, caps=False)
        for a, b in zip(zipline, zipline[1:]):
            n = round((b - a).length / 0.024)
            for i in range(n):
                body.form(
                    'Chest',
                    'cdafa0',
                    a.lerp(b, (i + 0.5) / n),
                    (0.009, 0.005, 0.004),
                    shape=0.35,
                    sides=6,
                )

    # Mandarin enamel pin on the left breast, on the same joint as its backing.
    pin = Vector((-0.251, 0.381, 1.369))
    for k, tint in [(0, 'ffcc61'), (1, 'ff7715')]:
        body.form(
            'Chest',
            tint,
            pin + Vector((-k * 0.005, k * 0.008, 0)),
            (0.056 - 0.005 * k, 0.014, 0.047 - 0.005 * k),
            (14, 0, 36),
            sides=18,
        )
    body.form(
        'Chest',
        '679637',
        pin + Vector((-0.026, -0.014, 0.049)),
        (0.038, 0.012, 0.016),
        (0, 23, 27),
        sides=12,
    )
    body.sweep(
        [
            (pin + Vector((0, 0.003, 0.041)), 0.004, 0.004, '65321f', 'Chest'),
            (pin + Vector((0.002, 0, 0.064)), 0.003, 0.003, '8f5425', 'Chest'),
        ],
        6,
    )


def build(args):
    reset()
    args.output.mkdir(parents=True, exist_ok=True)
    body = Guga('guga')
    # Match North's neck length, with the skull set back over the shoulders.
    # All facial joints and accessories share this origin.
    body.center = Vector((0, 0.102, 1.837))
    jacket(body)
    # Use the close-cut cheek ruff with the broader grizzly shoulders.
    spec = body.spec
    body.spec = spec._replace(build='guile')
    bear_crew.head(body)
    body.spec = spec
    for side, _ in sides:
        for i in body.groups['Brow' + side, 1]:
            body.colors[i] = color('ffb24c')
            body.vertices[i].z += 0.007
            body.vertices[i].y += 0.004
    eyes(body)
    glasses(body)
    waves(body)
    bears.limbs(body, body.spec.build)
    for side, sign in sides:
        # Rounded turnback mounted above the wrist.
        body.sweep(
            [
                (
                    Vector((0.3564 * sign, 0.045 - (z - 0.79) * 0.18, z)),
                    r,
                    r * 1.03,
                    tint,
                    [('Elbow' + side, 0.79), ('ForePaw' + side, 0.21)],
                )
                for z, r, tint in [
                    (0.769, 0.115, seam),
                    (0.777, 0.156, seam),
                    (0.792, 0.157, piping),
                    (0.803, 0.156, leather),
                    (0.864, 0.157, leather),
                    (0.871, 0.152, seam),
                    (0.879, 0.126, seam),
                ]
            ],
            20,
        )
    rig = body.bind(empty('LOD0', parent=empty(args.id)))
    bear_crew.animate(body, rig)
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


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--id', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--source-copy', action='store_true')
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--seed', type=int)
    build(parser.parse_args(sys.argv[sys.argv.index('--') + 1 :]))
