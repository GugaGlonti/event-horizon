"""Machined airframe parts, light mounts and folding shoes. Blender +Y forward, +Z up."""

import math
import bpy
from mathutils import Vector, Matrix
from model import box, mesh, slab, strut, tube, socket, loft


def mirrored(points, side):
    outline = [(side * x, y, z) for x, y, z in points]
    return outline if side > 0 else list(reversed(outline))


steel = 'Steel'
black = 'Composite'
white = 'Porcelain'
orange = 'SafetyAmber'
teal = 'MarinePaint'
alloy = 'Aluminum'
red = 'OxideRed'
sides = (-1, 1)

# Dorsal and ventral beacon centres, aft position lamp, wing combination lamp,
# approach cluster. Mirror the outboard pair, except on the offset tractor.
lights = {
    'meridian-peregrine': (
        (0, -0.63, 0.65),
        (0, 0.22, -0.65),
        (0, -3.56, 0.12),
        (3.68, -1.59, -0.14),
        (1.60, 0.44, -0.095),
    ),
    'foundry-mule': (
        (0, -0.33, 1.215),
        (0, -1.15, -0.98),
        (0, -3.69, 0.13),
        (2.93, 1.25, 0.25),
        (2.23, 2.38, -0.045),
    ),
    'cinder-harrow': (
        (0, -1.03, 0.921),
        (0, -0.98, -0.77),
        (0, -3.61, 0.14),
        (3.31, -2.49, -0.78),
        (0.48, 2.36, 0.015),
    ),
    'aster-wayfarer': (
        (0, -0.39, 1.203),
        (0, 0.57, -1.034),
        (0, -3.22, 0.33),
        (3.448, 0.23, 0.55),
        (0.39, 2.964, 0.035),
    ),
    'aster-parallax': (
        (0, -0.66, 0.86),
        (0, -1.2, -0.89),
        (0, -3.51, 0.50),
        (3.59, -0.34, 0.83),
        (0.436, 3.319, -0.041),
    ),
    'aster-finch': (
        (0, -0.845, 1.04),
        (0, -0.65, -0.759),
        (0, -2.974, 0.493),
        (3.154, -0.64, 0.375),
        (0.425, 2.78, 0.113),
    ),
    'meridian-osprey': (
        (0, -0.692, 0.809),
        (0, -0.48, -0.69),
        (0, -3.19, 0.416),
        (3.089, -2.24, 0.343),
        (0.96, 0.107, 0.002),
    ),
    'meridian-swift': (
        (0, -1.572, 0.783),
        (0, -0.899, -0.644),
        (0, -3.665, 0.196),
        (3.525, -1.14, -0.098),
        (0.514, 3.064, 0.047),
    ),
    'foundry-gantry': (
        (0, -0.679, 1.246),
        (0, -0.68, -0.304),
        (0, -2.8, 0.654),
        (3.136, 1.11, 0.029),
        (2.32, 3.185, -0.121),
    ),
    'foundry-nomad': (
        (0.65, -0.592, 1.566),
        (0.34, -1.412, -0.872),
        (0.65, -3.119, 0.681),
        (2.534, -1.476, -0.486),
        (-0.855, 3.553, 0.094),
    ),
    'cinder-bastion': (
        (0, -0.929, 0.939),
        (0, -1.183, -0.833),
        (0, -3.586, 0.097),
        (3.27, 0.484, -0.134),
        (0.361, 3.223, -0.04),
    ),
    'cinder-rampart': (
        (0, -0.318, 1.76),
        (0, -1.139, -1.097),
        (0, -3.89, 0.307),
        (3.191, 0.59, 0.595),
        (0.624, 3.621, -0.035),
    ),
}


def approach(asset, s):
    x, y, z = lights[asset][4]
    if asset == 'foundry-nomad':
        return (x + s * 0.289, y, z)
    return (s * x, y, z)


def coat(name, color, m=0.45, r=0.31):
    if name in bpy.data.materials:
        return
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    for key, v in [('Base Color', (*color, 1)), ('Roughness', r), ('Metallic', m)]:
        shader.inputs[key].default_value = v


def disc(parent, pos, axis, r, depth, finish=steel, n=12, taper=1):
    a = Vector(axis).normalized()
    u = a.orthogonal().normalized()
    v = a.cross(u)
    points = [
        Vector(pos)
        + a * (i - 0.5) * depth
        + (u * math.cos(j * math.tau / n) + v * math.sin(j * math.tau / n))
        * r
        * (taper if i else 1)
        for i in [0, 1]
        for j in range(n)
    ]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces.extend((j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n))
    return mesh('Turned fitting', points, faces, finish, parent)


def line(parent, a, b, width, finish):
    a, b = Vector(a), Vector(b)
    item = box('Extrusion', (a + b) / 2, (width, width, (a - b).length), finish, parent)
    item.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    return item


def patch(parent, points, material, thickness=0.012):
    return slab('Inlaid panel', points, thickness, material, parent, 0)


def plate(parent, x, y, z, w, h, mat, detail=True, tilt=0):
    c = min(w, h) * 0.15
    for inset, height, finish in [(0, 0, black), (0.023, 0.011, mat)]:
        a, b = w / 2 - inset, h / 2 - inset
        poly = [
            (-a, -b + c),
            (-a + c, -b),
            (a - c, -b),
            (a, -b + c),
            (a, b - c),
            (a - c, b),
            (-a + c, b),
            (-a, b - c),
        ]
        patch(parent, [(x + i, y + j, z + height + tilt * j) for i, j in poly], finish, 0.02)
    if detail:
        for i in sides:
            for j in sides:
                d = (h / 2 - 0.078) * j
                disc(
                    parent,
                    (x + (w / 2 - 0.07) * i, y + d, z + 0.025 + d * tilt),
                    (0, 0, 1),
                    0.023,
                    0.014,
                    alloy,
                    6,
                )


def fins(p, x, y, z, w, h, num, tilt=0):
    plate(p, x, y, z, w, h, steel, False, tilt)
    for k in range(num):
        d = (k - (num - 1) / 2) * (h - 0.11) / num
        box(
            'Recessed slot',
            (x, y + d, z + 0.028 + tilt * d),
            (w * 0.83, (h - 0.11) / num * 0.64, 0.025),
            black,
            p,
        )
        box(
            'Blade lip',
            (x, y + d + 0.024, z + 0.043 + tilt * d),
            (w * 0.81, 0.017, 0.012),
            alloy,
            p,
        )


def glazing(name, sections, material, p, edge):
    loft(name, sections, material, p, edge)
    if not edge:
        return
    trim = (
        orange
        if name in ('Bridge glazing', 'Offset wheelhouse glazing', 'Slanted working cab')
        else steel
    )
    # Match the actual crown and chines of each existing faceted windshield.
    last = None
    for i, (y, cx, lo, hi, w) in enumerate(sections):
        ring = [
            (cx + s * (w * abs(f) + 0.012), y, lo + t * (hi - lo) + 0.012)
            for s, f, t in [
                (-1, 1, 0.20),
                (-1, 1, 0.67),
                (-1, 0.69, 1),
                (1, 0.69, 1),
                (1, 1, 0.67),
                (1, 1, 0.20),
            ]
        ]
        for j in range(5):
            line(p, ring[j], ring[j + 1], 0.049 if i != 1 else 0.078, trim)
        if last:
            for j in [0, 2, 3, 5]:
                line(p, last[j], ring[j], 0.047 if j in (2, 3) else 0.079, trim)
        last = ring
    y, cx, lo, hi, w = sections[-1]
    line(p, (cx, y + 0.016, lo), (cx, y + 0.016, hi), 0.038, trim)
    a = sections[-2]
    line(p, (cx, y, hi + 0.012), (a[1], a[0], a[3] + 0.012), 0.027, trim)


def motor(p, x, y, z, r, detail):
    coat('Burnished', (0.25, 0.125, 0.061), 0.81, 0.27)
    # Fixed expansion petals with independent seams and a recessed hot throat.
    tube(
        'Thermal break',
        (x, y + 0.05, z),
        (x, y - 0.08, z),
        r * 1.14,
        r * 0.89,
        'Burnished',
        p,
        24,
        0.94,
    )
    tube('Nozzle throat', (x, y - 0.067, z), (x, y - 0.11, z), r * 0.92, r * 0.76, steel, p, 24)
    tube('Plasma annulus', (x, y - 0.112, z), (x, y - 0.12, z), r * 0.79, r * 0.708, 'Ion', p, 24)
    if not detail:
        return
    for k in range(16):
        t = k * math.tau / 16
        a, b = math.cos(t), math.sin(t)
        flap = box(
            'Exhaust petal',
            (x + a * r * 1.082, y - 0.058, z + b * r * 1.082),
            (0.042, 0.23, 0.369 * r),
            alloy if k % 4 == 0 else steel,
            p,
            0.006,
        )
        flap.rotation_euler[1] = -t
        disc(
            p,
            (x + a * r * 0.993, y - 0.175, z + b * r * 0.993),
            (0, -1, 0),
            0.021,
            0.02,
            'Burnished',
            6,
        )
        line(
            p,
            (x + a * r * 0.42, y + 0.085, z + b * r * 0.42),
            (x + b * 0.035 + a * r * 0.71, y - 0.055, z - a * 0.035 + b * r * 0.71),
            0.029,
            steel,
        )


def fixtures(p, asset, lod):
    coat('Optic', (0.63, 0.78, 0.85), 0.33, 0.16)
    coat('Ruby', (0.59, 0.005, 0.009), 0.22, 0.18)
    coat('Emerald', (0.004, 0.50, 0.1), 0.19, 0.18)
    top, bottom, tail, wing, _ = lights[asset]
    for (x, y, z), s in [(top, 1), (bottom, -1)]:
        disc(p, (x, y, z - 0.079 * s), (0, 0, s), 0.18, 0.118, steel, 16, 0.78)
        disc(p, (x, y, z - 0.008 * s), (0, 0, s), 0.114, 0.07, 'Ruby', 16, 0.87)
        if lod == 0:
            disc(p, (x, y, z + 0.035 * s), (0, 0, s), 0.085, 0.016, alloy, 16, 0.8)
    x, y, z = tail
    disc(p, (x, y + 0.045, z), (0, -1, 0), 0.135, 0.12, steel, 12, 0.87)
    disc(p, (x, y - 0.026, z), (0, -1, 0), 0.089, 0.046, 'Optic')
    for s in sides:
        x, y, z = wing
        box(
            'Combined tip housing',
            (s * (x - 0.091), y, z - 0.009),
            (0.3, 0.57, 0.181),
            steel,
            p,
            0.038 if lod < 2 else 0,
        )
        box(
            'Position lens',
            (s * x, y + 0.105, z + 0.026),
            (0.167, 0.276, 0.163),
            'Ruby' if s < 0 else 'Emerald',
            p,
            0.036 if lod < 2 else 0,
        )
        box(
            'Pulse lens',
            (s * x, y - 0.178, z + 0.026),
            (0.164, 0.121, 0.156),
            'Optic',
            p,
            0.022 if lod < 2 else 0,
        )
        x, y, z = approach(asset, s)
        disc(p, (x, y - 0.127, z), (0, 1, 0), 0.199, 0.285, black, 16, 0.93)
        disc(p, (x, y, z), (0, 1, 0), 0.176, 0.063, alloy, 16, 0.9)
        disc(p, (x, y + 0.034, z), (0, 1, 0), 0.14, 0.033, steel, 16)
        disc(p, (x, y + 0.055, z), (0, 1, 0), 0.112, 0.024, 'Optic', 16)
        if lod == 0:
            for dx in [-0.05, 0, 0.05]:
                line(p, (x + dx, y + 0.068, z - 0.08), (x + dx, y + 0.068, z + 0.08), 0.009, alloy)


def peregrine(p, lod):
    fixtures(p, 'meridian-peregrine', lod)
    if lod == 2:
        return
    lower_fairings(p, 'meridian-peregrine', lod)
    detail = lod == 0
    plate(p, 0, -2.36, 0.53, 1.03, 1.05, teal, detail, -0.005)
    plate(p, 0, -0.074, 0.566, 0.8, 0.71, white, detail, 0.066)
    if detail:
        fins(p, 0, -2.47, 0.56, 0.67, 0.585, 5)
        for i in sides:
            for j in range(5):
                box(
                    'Power access',
                    (i * 0.418, -1.92 - 0.21 * j, 0.56),
                    (0.035, 0.086, 0.02),
                    white,
                    p,
                )
    for s in sides:

        def mirror(pts):
            return mirrored(pts, s)

        # Ocean-blue identification band, swept flaperons and exposed actuator caps.
        patch(
            p,
            mirror(
                [
                    (0.067, 2.54, 0.451),
                    (0.186, 2.54, 0.451),
                    (0.083, 3.54, 0.267),
                    (0.04, 3.54, 0.267),
                ]
            ),
            teal,
            0.021,
        )
        patch(
            p,
            mirror(
                [
                    (0.1, 3.18, 0.335),
                    (0.189, 3.18, 0.335),
                    (0.129, 3.29, 0.315),
                    (0.08, 3.29, 0.315),
                ]
            ),
            orange,
        )
        patch(
            p,
            mirror(
                [(1.3, 0.565, 0.078), (1.59, 0.188, 0.18), (1.93, -0.88, 0.41), (1.51, -0.89, 0.41)]
            ),
            teal,
            0.028,
        )
        patch(
            p,
            mirror(
                [
                    (1.56, -0.92, 0.427),
                    (2.015, -0.92, 0.427),
                    (2.15, -1.48, 0.46),
                    (1.49, -1.48, 0.46),
                ]
            ),
            white,
            0.026,
        )
        patch(
            p,
            mirror(
                [
                    (2.56, -1.53, 0.033),
                    (2.68, -1.44, 0.034),
                    (3.44, -1.86, -0.088),
                    (3.38, -2.01, -0.085),
                ]
            ),
            steel,
            0.033,
        )
        patch(
            p,
            mirror(
                [
                    (2.39, -2.21, 0.055),
                    (3.29, -2.31, -0.044),
                    (3.27, -2.55, -0.043),
                    (2.38, -2.68, 0.04),
                ]
            ),
            black,
            0.03,
        )
        patch(
            p,
            mirror(
                [
                    (2.44, -2.24, 0.072),
                    (3.23, -2.34, -0.024),
                    (3.22, -2.52, -0.023),
                    (2.43, -2.64, 0.06),
                ]
            ),
            white,
            0.026,
        )
        # Two swept flashes on the inside and outside of the canted tail.
        for h in [0.66, 0.77]:
            a = 1.69 + 0.35 * h
            b = 2.04 + 0.36 * h
            line(
                p,
                (s * a, -0.94 - 0.98 * h, 0.36 + 1.01 * h),
                (s * b, -3.24 + 0.49 * h, 0.4 + 0.82 * h),
                0.057,
                white if h < 0.7 else orange,
            )
        line(p, (s * 2.04, -1.92, 1.38), (s * 2.40, -2.75, 1.238), 0.069, steel)
        if detail:
            plate(p, s * 1.76, -0.62, 0.36, 0.49, 0.5, steel, True, -0.18)
            for i in range(4):
                line(
                    p,
                    (s * 1.597, -0.46 - i * 0.084, 0.379 + i * 0.015),
                    (s * 1.92, -0.46 - i * 0.084, 0.379 + i * 0.015),
                    0.031,
                    black,
                )
            for j in range(6):
                x = 2.46 + j * 0.134
                disc(p, (s * x, -2.4, 0.083 - j * 0.017), (0, 0, 1), 0.019, 0.016, steel, 6)
            line(p, (s * 0.59, 0.42, 0.33), (s * 0.75, -0.53, 0.207), 0.043, teal)
            line(p, (s * 0.74, -0.6, 0.189), (s * 0.85, -2.65, 0.255), 0.042, teal)
            for i in range(9):
                box(
                    'Cabin ventilation',
                    (s * 0.501, -0.98 - i * 0.089, 0.506),
                    (0.13, 0.042, 0.022),
                    steel,
                    p,
                )


def mule(p, lod):
    fixtures(p, 'foundry-mule', lod)
    if lod == 2:
        return
    lower_fairings(p, 'foundry-mule', lod)
    detail = lod == 0
    plate(p, 0, -1.99, 1.136, 1.25, 0.84, steel, detail)
    plate(p, 0, -0.86, 1.136, 1.18, 0.54, orange, detail)
    for h in range(5):
        box('Cargo hatch rib', (-0.4 + h * 0.2, -1.99, 1.17), (0.069, 0.576, 0.035), black, p)
    for s in sides:
        # Pod hoops lock the four independent removable armored covers.
        for y in [-2.43, -1.28, 0.19, 1.33]:
            pts = [
                (s * x, y, z)
                for x, z in [
                    (1.52, -0.54),
                    (1.52, 0.26),
                    (1.74, 0.787),
                    (2.72, 0.787),
                    (2.953, 0.26),
                    (2.953, -0.55),
                ]
            ]
            for a, b in zip(pts, pts[1:]):
                line(p, a, b, 0.112, steel)
            box('Edge clamp', (s * 2.96, y, 0.142), (0.071, 0.231, 0.254), black, p)
            if detail:
                for z in [0.061, 0.222]:
                    disc(p, (s * 3.00, y, z), (s, 0, 0), 0.044, 0.034, alloy, 8)
                for x in [1.84, 2.64]:
                    disc(p, (s * x, y, 0.851), (0, 0, 1), 0.043, 0.037, alloy, 6)
        for y in [-1.87, -0.53, 0.75]:
            box(
                'Pod service shutter',
                (s * 2.932, y, -0.041),
                (0.062, 0.813, 0.317),
                black,
                p,
                0.025,
            )
            for j in range(5):
                line(
                    p,
                    (s * 2.971, y - 0.32 + j * 0.145, -0.143),
                    (s * 2.971, y - 0.238 + j * 0.145, 0.072),
                    0.049,
                    alloy,
                )
        plate(p, s * 2.23, 1.78, 0.681, 0.695, 0.564, steel, detail, -0.35)
        for j in range(4):
            line(
                p,
                (s * (1.964 + j * 0.124), 1.665, 0.759),
                (s * (2.062 + j * 0.124), 1.887, 0.681),
                0.066,
                orange,
            )
        for x in [1.09, 1.35]:
            line(p, (s * x, -2.76, 0.52), (s * x, 0.88, 0.52), 0.073, alloy)
            for y in [-2.6, -1.7, -0.8, 0.10, 0.80]:
                disc(p, (s * x, y, 0.52), (0, 1, 0), 0.092, 0.106, steel, 8)
        line(p, (s * 0.546, 1.69, 0.11), (s * 0.531, 3.26, 0.073), 0.099, orange)
        box('Cab window', (s * 0.69, 2.4, 0.258), (0.144, 1.12, 0.148), steel, p, 0.017)
        if detail:
            plate(p, s * 2.22, -2.109, 0.792, 0.69, 0.36, orange, True)
            for k in range(4):
                box(
                    'Load indicator',
                    (s * 0.787, -1.58 - k * 0.17, 1.153),
                    (0.111, 0.068, 0.023),
                    white,
                    p,
                )
            line(p, (s * 0.48, -3.62, -0.3), (s * 0.48, -3.62, 0.39), 0.104, orange)
    if detail:
        fins(p, 0, 0.616, 0.735, 0.91, 0.669, 6)


def harrow(p, lod):
    fixtures(p, 'cinder-harrow', lod)
    if lod == 2:
        return
    lower_fairings(p, 'cinder-harrow', lod)
    detail = lod == 0
    plate(p, 0, -2.14, 0.757, 1.08, 0.72, red, detail, 0.078)
    if detail:
        fins(p, 0, -2.14, 0.784, 0.765, 0.559, 4, 0.078)
    for s in sides:
        for i in range(4):
            y = 0.89 + 0.46 * i
            x = 1.90 - 0.157 * (y - 0.72)
            z = 0.647 - 0.117 * (y - 0.72)
            w = 0.385 - i * 0.017
            for b, d, mat in [(0, 0, black), (0.04, 0.021, red if i != 2 else steel)]:
                patch(
                    p,
                    mirrored(
                        [
                            (x + u, y + v, z - 0.117 * v + d)
                            for u, v in [
                                (-w + b, -0.196 + b),
                                (w - b, -0.196 + b),
                                (w - 0.072 - b, 0.132 - b),
                                (0.032, 0.216 - b),
                                (-w + 0.028 + b, 0.105 - b),
                            ]
                        ],
                        s,
                    ),
                    mat,
                    0.036,
                )
            if detail:
                for dx in [-0.206, 0.206]:
                    disc(p, (s * (x + dx), y - 0.098, z + 0.058), (0, 0, 1), 0.031, 0.02, alloy, 6)
        for j in range(3):
            y = 2.655 + 0.254 * j
            x = 1.625 - 0.242 * (y - 2.6)
            z = 0.434 - 0.282 * (y - 2.6)
            line(
                p,
                (s * (x - 0.18), y - 0.045, z),
                (s * (x + 0.18), y + 0.041, z - 0.024),
                0.069,
                white,
            )
        line(p, (s * 2.382, -1.75, 0.118), (s * 2.381, 0.59, 0.056), 0.078, steel)
        line(p, (s * 2.389, -1.76, 0.239), (s * 2.385, 0.615, 0.178), 0.048, alloy)
        patch(
            p,
            mirrored(
                [
                    (2.23, -1.653, -0.34),
                    (3.17, -2.473, -0.688),
                    (2.851, -2.908, -0.591),
                    (2.11, -2.66, -0.315),
                ],
                s,
            ),
            red,
            0.062,
        )
        line(p, (s * 2.72, -2.13, -0.494), (s * 2.57, -2.856, -0.449), 0.067, white)
        plate(p, s * 0.922, -0.87, 0.849, 0.472, 1.17, steel, detail, -0.045)
        if detail:
            for k in range(6):
                box(
                    'Feed hatch',
                    (s * 0.919, -0.479 - k * 0.165, 0.87 + k * 0.008),
                    (0.28, 0.071, 0.036),
                    black,
                    p,
                )
            for k in range(3):
                y = 1.01 - 0.44 * k
                plate(p, s * 0.937, y, 0.781 - 0.064 * y, 0.412, 0.398, red, False, -0.064)
            x = 1.7 * s
            line(p, (x - 0.33, -2.24, 0.76), (x + 0.33, -2.24, 0.76), 0.081, white)
            tube(
                'Machined muzzle',
                (s * 1.413, 3.484, -0.16),
                (s * 1.36, 3.808, -0.16),
                0.14,
                0.082,
                steel,
                p,
                16,
                0.91,
            )


def lamp_sockets(asset_id, root):
    a, b, t, w, _ = lights[asset_id]
    for label, pos in [('dorsal', a), ('ventral', b), ('tail', (t[0], t[1] - 0.06, t[2]))]:
        socket(root, 'light', label, pos)
    for s, label in [(-1, 'port'), (1, 'starboard')]:
        socket(root, 'light', label, (s * (w[0] + 0.082), w[1] + 0.105, w[2] + 0.082))
        socket(root, 'light', 'pulse-' + label, (s * (w[0] + 0.077), w[1] - 0.178, w[2] + 0.086))
        x, y, z = approach(asset_id, s)
        socket(root, 'light', 'approach-' + label, (x, y + 0.082, z))


def shoe(g, sign, length, angle, boot):
    # Inverse of the existing 82-degree leg at full extension. The pad
    # and ankle share its pivot, so the shoe rotates into the folded bay.
    cant = Matrix.Rotation(-sign * angle, 3, 'X')
    depth = 1.4 + g.location.z
    center = sign * 0.064
    for lift, w, h, d, mat in [
        (0.041, 2 * boot + 0.064, 0.32, 0.082, 'Rubber'),
        (0.099, 2 * boot, 0.292, 0.039, steel),
        (0.14, 0.192, 0.191, 0.062, alloy),
    ]:
        foot = box(
            'Landing pad', cant @ Vector((0, center, -depth + lift)), (w, h, d), mat, g, 0.012
        )
        foot.rotation_euler = cant.to_euler()
    disc(g, cant @ Vector((0, center, -depth + 0.181)), (1, 0, 0), 0.071, 0.243, steel, 12)
    for side in sides:
        disc(
            g,
            cant @ Vector((side * 0.127, center, -depth + 0.181)),
            (1, 0, 0),
            0.041,
            0.025,
            orange,
            8,
        )
    strut(
        'Lower oleo',
        (0, -sign * length * 0.77, -0.13),
        cant @ Vector((0, center, -depth + 0.18)),
        0.105,
        alloy,
        g,
    )
    for s in sides:
        # Fold with the original oleo and stay above its pad at full deployment.
        line(g, (s * 0.066, 0, -0.018), (s * 0.116, -sign * length * 0.53, -0.196), 0.046, steel)
        line(
            g,
            (s * 0.116, -sign * length * 0.53, -0.196),
            (s * 0.062, -sign * length * 0.881, -0.118),
            0.035,
            alloy,
        )
        disc(g, (s * 0.116, -sign * length * 0.53, -0.196), (s, 0, 0), 0.052, 0.051, orange, 8)
    for f in [0.29, 0.56, 0.72]:
        disc(g, (0, -sign * length * f, -0.158 * f), (0, sign, 0.143), 0.087, 0.047, alloy, 10)


def lower_fairings(p, asset, lod):
    if lod == 2:
        return
    # Service openings follow the ventral chines. Each pairs a seal and raised door.
    for s in sides:
        if asset == 'meridian-peregrine':
            x, y, z = s * 1.93, -2.14, -0.558
            w, h = 0.57, 1.77
        elif asset == 'foundry-mule':
            x, y, z = s * 2.23, -0.88, -0.843
            w, h = 0.875, 3.54
        else:
            x, y, z = s * 1.755, -1.23, -0.78
            w, h = 0.74, 1.99
        for offset, mat, pad in [(0, black, 0), (0.025, steel, 0.052)]:
            box('Belly hatch', (x, y, z - offset), (w - pad, h - pad, 0.057), mat, p, 0.018)
        if lod == 0:
            for j in range(3):
                local = y - 0.278 * h + j * 0.259 * h
                box(
                    'Underwing access', (x, local, z - 0.059), (w * 0.84, 0.23 * h, 0.021), black, p
                )
                box(
                    'Shock shield',
                    (x, local, z - 0.073),
                    (w * 0.78, 0.204 * h, 0.022),
                    alloy if j == 2 else steel,
                    p,
                )
                for k in sides:
                    disc(
                        p, (x + k * w * 0.31, local, z - 0.089), (0, 0, -1), 0.023, 0.017, black, 6
                    )
            for k in range(3):
                box(
                    'Service ticks',
                    (x - 0.147 + k * 0.148, y + h * 0.415, z - 0.068),
                    (0.085, 0.096, 0.026),
                    orange,
                    p,
                )
        if asset == 'meridian-peregrine':
            # Cover stowed main legs with a shallow, open-sided bay.
            for k in sides:
                box(
                    'Leg pocket',
                    (s * 1.88 + k * 0.208, -0.25, -0.495),
                    (0.058, 1.04, 0.271),
                    steel,
                    p,
                    0.016,
                )
            box('Leg pocket sill', (s * 1.88, -0.25, -0.369), (0.462, 1.05, 0.072), steel, p, 0.015)
        if asset == 'foundry-mule':
            box('Pod fore rail', (s * 2.236, 2.351, 0.313), (0.55, 0.093, 0.074), steel, p, 0.018)
            for j in range(3):
                box(
                    'Reflective tile',
                    (s * 2.236 - 0.166 + j * 0.166, 2.399, 0.316),
                    (0.112, 0.029, 0.041),
                    white,
                    p,
                )
        if asset == 'cinder-harrow':
            # A buried hardpoint fairing beneath the anhedral vanes.
            line(p, (s * 2.22, -1.689, -0.61), (s * 3.182, -2.485, -0.942), 0.089, steel)
    if lod == 0:
        tail = lights[asset][2]
        for s in sides:
            for k in range(4):
                box(
                    'Avionics vent',
                    (s * 0.343, tail[1] + 0.06, tail[2] - 0.113 + k * 0.053),
                    (0.181, 0.032, 0.031),
                    steel,
                    p,
                )
        box('Service label', (0, tail[1] + 0.058, tail[2] - 0.291), (0.511, 0.034, 0.1), black, p)
        for k in range(5):
            box(
                'Cabin status',
                (-0.167 + k * 0.084, tail[1] + 0.037, tail[2] - 0.291),
                (0.054, 0.019, 0.036),
                orange if k < 2 else alloy,
                p,
            )


def wayfarer(p, lod):
    fixtures(p, 'aster-wayfarer', lod)
    if lod == 2:
        return
    # Matched instrument windows live between the forward-sweep sensors.
    plate(p, 0, -1.91, 1.027, 1.24, 1.01, teal, lod == 0, 0.057)
    for s in sides:
        x = 3.09 * s
        disc(p, (x, 1.904, 0.5), (0, 1, 0), 0.151, 0.022, 'Glass', 16)
        for y in [-0.27, 0.55]:
            box('Array band', (x, y, 0.747 + 0.052 * y), (0.547, 0.087, 0.089), alloy, p, 0.015)
        line(p, (1.18 * s, -1.51, 0.128), (2.93 * s, -0.263, 0.567), 0.085, teal)
        if lod == 0:
            fins(p, x, 0.15, 0.752, 0.417, 0.542, 4, 0.058)
            for i in range(4):
                box(
                    'Calibration tick',
                    (s * 0.373, -1.571 - i * 0.172, 1.093 - 0.01 * i),
                    (0.189, 0.056, 0.034),
                    white,
                    p,
                )


def parallax(p, lod):
    fixtures(p, 'aster-parallax', lod)
    if lod == 2:
        return
    # Preserve the open instrument frame. Run signal conduits along the spars.
    for s in sides:
        for a, b in [
            ((0.78, -1.92, 0.687), (2.26, -1.67, 0.863)),
            ((2.26, -1.67, 0.863), (3.28, -0.66, 0.936)),
        ]:
            line(p, (s * a[0], *a[1:]), (s * b[0], *b[1:]), 0.074, teal)
        disc(p, (2.26 * s, -1.67, 0.864), (0, 0, 1), 0.213, 0.138, steel, 10)
        disc(p, (2.26 * s, -1.67, 0.947), (0, 0, 1), 0.125, 0.046, orange, 10)
        disc(p, (s * 2.96, 1.738, 0.56), (0, 1, 0), 0.147, 0.029, 'Glass', 16)
        if lod == 0:
            for i in range(4):
                box(
                    'Spectrometer vane',
                    (s * (3.25 - 0.011 * i), -0.385 + i * 0.103, 1.125 - i * 0.009),
                    (0.466, 0.043, 0.049),
                    alloy,
                    p,
                )
    fins(p, 0, -2.14, 0.783, 0.81, 0.918, 7, 0.01)


def finch(p, lod):
    fixtures(p, 'aster-finch', lod)
    if lod == 2:
        return
    for s in sides:
        x = s * 2.15
        tube('Fan lip', (x, -0.65, 0.447), (x, -0.65, 0.492), 0.995, 0.899, steel, p, 24)
        disc(p, (x, -0.64, 0.183), (0, 0, 1), 0.179, 0.197, teal, 14, 0.725)
        for j in range(8):
            a = math.pi * j / 4
            disc(
                p,
                (x + 0.948 * math.cos(a), -0.65 + 0.948 * math.sin(a), 0.502),
                (0, 0, 1),
                0.04,
                0.034,
                orange if j % 2 == 0 else alloy,
                6,
            )
    if lod == 0:
        fins(p, 0, -1.59, 0.912, 0.744, 0.668, 5, 0.11)


def osprey(p, lod):
    fixtures(p, 'meridian-osprey', lod)
    if lod == 2:
        return
    plate(p, 0, -1.965, 0.685, 0.844, 0.722, white, lod == 0, 0.04)
    for s in sides:
        # Split control links stop short of the upturned wingtips.
        line(p, (s * 1.25, -2.49, 0.348), (s * 2.11, -2.639, 0.439), 0.071, steel)
        line(p, (s * 2.23, -2.36, 1.162), (s * 2.59, -2.925, 1.356), 0.084, orange)
        plate(p, s * 1.179, -1.045, 0.279, 0.39, 0.61, teal, lod == 0)
        if lod == 0:
            for j in range(4):
                box(
                    'Intake louver',
                    (s * 1.17, -0.87 - j * 0.117, 0.324),
                    (0.247, 0.049, 0.034),
                    black,
                    p,
                )


def swift(p, lod):
    fixtures(p, 'meridian-swift', lod)
    if lod == 2:
        return
    for s in sides:
        patch(
            p,
            mirrored(
                [
                    (0.05, 1.456, 0.559),
                    (0.209, 1.456, 0.559),
                    (0.09, 3.669, 0.351),
                    (0.026, 3.679, 0.351),
                ],
                s,
            ),
            teal,
            0.027,
        )
        line(p, (s * 2.69, -2.264, 1.005), (s * 2.965, -2.775, 1.278), 0.083, orange)
        line(p, (s * 1.075, -2.41, 0.551), (s * 1.09, -1.054, 0.552), 0.077, steel)
        if lod == 0:
            for j in range(3):
                x = 2.39 + 0.135 * j
                line(
                    p,
                    (s * x, -1.333, 0.198 - 0.027 * j),
                    (s * (x + 0.088), -1.024, 0.18 - 0.027 * j),
                    0.052,
                    teal,
                )
    fins(p, 0, -2.328, 0.683, 0.798, 1.017, 7, 0.053)


def gantry(p, lod):
    fixtures(p, 'foundry-gantry', lod)
    if lod == 2:
        return
    # Winch drums and hose reels attach to the twin pontoons.
    for s in sides:
        x = s * 2.442
        disc(p, (x, 1.725, 0.489), (0, 0, 1), 0.357, 0.179, steel, 16)
        disc(p, (x, 1.725, 0.606), (0, 0, 1), 0.249, 0.106, orange, 16)
        for d in sides:
            line(p, (x + d * 0.383, -1.935, 0.537), (x + d * 0.383, 1.154, 0.54), 0.069, alloy)
        if lod == 0:
            plate(p, x, -1.774, 0.472, 0.668, 0.744, orange, True)
            for k in range(4):
                line(
                    p,
                    (x - 0.282 + k * 0.126, -1.909, 0.531),
                    (x - 0.164 + k * 0.126, -1.674, 0.531),
                    0.067,
                    black,
                )
    fins(p, 0, -0.071, 1.172, 1.05, 0.598, 4, -0.019)


def nomad(p, lod):
    fixtures(p, 'foundry-nomad', lod)
    if lod == 2:
        return
    # Three cargo lids with independent latches, offset to clear the tractor cab.
    for x, w, z in [(-1.11, 0.71, 1.19), (0.65, 0.8, 1.47), (2.05, 0.56, 1.17)]:
        for s in sides:
            line(
                p,
                (x + s * w * 0.687, -2.372, z + 0.072),
                (x + s * w * 0.687, -0.31, z + 0.072),
                0.082,
                alloy,
            )
            for y in [-2.397, -0.491]:
                box(
                    'Cam lock',
                    (x + s * w * 0.687, y, z + 0.111),
                    (0.186, 0.177, 0.131),
                    orange,
                    p,
                    0.018,
                )
        plate(p, x, -0.618, z + 0.038, w, 0.371, steel, lod == 0)
    for s in sides:
        line(p, (s * 2.412, -1.592, -0.604), (s * 2.418, -1.481, -0.481), 0.14, steel)


def bastion(p, lod):
    fixtures(p, 'cinder-bastion', lod)
    if lod == 2:
        return
    for s in sides:
        # The port barrel projects farther than its opposite number.
        nose = 3.26 if s < 0 else 2.78
        tube(
            'Barrel collar',
            (s * 2.05, nose, -0.11),
            (s * 2.05, nose + 0.174, -0.11),
            0.253,
            0.201,
            alloy,
            p,
            16,
        )
        for i in range(3):
            y = 0.58 + i * 0.54
            plate(
                p,
                s * 2.126,
                y,
                1.389 - 0.195 * (y - 0.58),
                0.887,
                0.51,
                red if i != 1 else steel,
                lod == 0,
                -0.195,
            )
        line(p, (s * 2.224, -2.17, 1.312), (s * 2.26, -0.461, 1.427), 0.085, steel)
    if lod == 0:
        fins(p, 0, -2.112, 0.825, 1, 0.82, 5, 0.044)


def rampart(p, lod):
    fixtures(p, 'cinder-rampart', lod)
    if lod == 2:
        return
    for s in sides:
        for i in range(3):
            plate(p, s * 1.398, -1.657 + i * 0.661, 0.901, 0.674, 0.623, red, lod == 0)
        tube(
            'Battery muzzle',
            (s * 2.21, 2.52, 0.60),
            (s * 2.21, 2.736, 0.60),
            0.253,
            0.176,
            alloy,
            p,
            16,
        )
        if lod == 0:
            for k in range(4):
                line(
                    p,
                    (s * (1.18 + k * 0.166), 2.352, 0.709),
                    (s * (1.235 + k * 0.166), 2.06, 0.762),
                    0.084,
                    white,
                )
    fins(p, 0, -2.311, 0.838, 1.186, 0.936, 6, 0.084)
