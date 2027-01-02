"""Original Event Horizon pilot, Pip and Socket. MIT. Metres, facing Blender +Y.

Blended legs, trunk and tails share a painted skin with rigid facial and gear details.
All joint axes are parallel at rest. The short +Y tails make contacts easy to
inspect in Blender without changing the hinge axes of the limbs.
"""

import argparse
import json
import sys
from math import acos, atan2, cos, degrees, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools/asset-pipeline/blender'))
from generate import export
from model import activate, empty, preview, reset


def signed(x, p):
    return abs(x) ** p * (-1 if x < 0 else 1)


class Skin:
    def __init__(self):
        self.vertices, self.faces, self.groups, self.colors, self.uv = [], [], {}, [], []
        self.joints = {}
        self.normals = {}

    def bone(self, name, xyz, parent=None):
        self.joints[name] = (xyz, parent)

    def form(self, joint, tint, center, radii, angles=(0, 0, 0), shape=1, taper=0, sides=12):
        """Rounded cross sections. Positive taper narrows the upper end."""
        rot = Euler(tuple(map(radians, angles))).to_matrix()
        color = tuple(int(tint[i : i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)
        rings = sides // 2
        previous = []
        for j in range(rings + 1):
            t = pi * (j / rings - 0.5)
            z = signed(sin(t), shape)
            r = signed(cos(t), shape) * (1 - taper * z)
            row = []
            for i in range(1 if j in (0, rings) else sides):
                a = 2 * pi * i / sides
                x, y = signed(cos(a), shape) * r, signed(sin(a), shape) * r
                v = rot @ Vector((x * radii[0], y * radii[1], z * radii[2])) + Vector(center)
                index = len(self.vertices)
                self.groups.setdefault((joint, 1), []).append(index)
                self.vertices.append(v)
                self.colors.append(color)
                self.uv.append((i / sides, j / rings))
                row.append(index)
            if previous:
                for i in range(sides):
                    a, b = i, (i + 1) % sides
                    if j == 1:
                        face = (previous[0], row[b], row[a])
                    elif j == rings:
                        face = (previous[a], previous[b], row[0])
                    else:
                        face = (previous[a], previous[b], row[b], row[a])
                    self.faces.append(face)
            previous = row

    def sweep(self, path, sides=12, reference=(1, 0, 0)):
        """An elliptical loft. Each station carries radii, pigment and skin weights."""
        centers = [Vector(row[0]) for row in path]
        previous = []
        last = len(path) - 1
        for j, (center, width, depth, tint, binding) in enumerate(path):
            tangent = (centers[min(last, j + 1)] - centers[max(0, j - 1)]).normalized()
            across = tangent.cross(Vector(reference)).normalized()
            along = across.cross(tangent)
            row = []
            for i in range(sides):
                a = 2 * pi * i / sides
                v = centers[j] + along * (width * cos(a)) + across * (depth * sin(a))
                color = tint(cos(a), sin(a)) if callable(tint) else tint
                index = len(self.vertices)
                for joint, weight in [(binding, 1)] if isinstance(binding, str) else binding:
                    self.groups.setdefault((joint, weight), []).append(index)
                self.vertices.append(v)
                self.colors.append(tuple(int(color[k : k + 2], 16) / 255 for k in (0, 2, 4)) + (1,))
                self.uv.append((i / sides, j / last))
                row.append(index)
            if not j:
                self.faces.extend((row[0], row[i + 1], row[i]) for i in range(1, sides - 1))
            else:
                for i in range(sides):
                    k = (i + 1) % sides
                    self.faces.append((previous[i], previous[k], row[k], row[i]))
            previous = row
        self.faces.extend((previous[0], previous[i], previous[i + 1]) for i in range(1, sides - 1))

    def surface(self, joint, rows, *, caps=True):
        """Close a series of painted rings, in winding order, with shared normals."""
        previous = []
        last = len(rows) - 1
        sides = len(rows[0])
        for j, points in enumerate(rows):
            row = []
            bone = joint(j) if callable(joint) else joint
            for i, (v, tint) in enumerate(points):
                row.append(len(self.vertices))
                self.groups.setdefault((bone, 1), []).append(len(self.vertices))
                self.vertices.append(v)
                self.colors.append(tuple(int(tint[k : k + 2], 16) / 255 for k in (0, 2, 4)) + (1,))
                self.uv.append((i / sides, j / last))
            if previous:
                for i in range(sides):
                    k = (i + 1) % sides
                    self.faces.append((previous[i], previous[k], row[k], row[i]))
            elif caps:
                self.faces.extend((row[0], row[i + 1], row[i]) for i in range(1, sides - 1))
            previous = row
        if caps:
            self.faces.extend((previous[0], previous[i], previous[i + 1]) for i in range(1, sides - 1))

    def sculpt(self, shell, voxel, triangles, pigment, face_scale=None, *, refine=None):
        """Fuse intersecting masses before rigging. Resample their paint and
        diffuse joint influence across the new continuous coat in bind space."""
        from mathutils.bvhtree import BVHTree

        body = face_scale is None
        mesh = bpy.data.meshes.new('Clay')
        mesh.from_pydata(shell.vertices, [], shell.faces)
        mesh.update()
        clay = bpy.data.objects.new('Clay', mesh)
        bpy.context.collection.objects.link(clay)
        activate(clay)
        mesh.remesh_voxel_size = voxel
        bpy.ops.object.voxel_remesh()
        smooth = clay.modifiers.new('Blend contours', 'SMOOTH')
        smooth.factor = 0.75
        smooth.iterations = 19 if body else 9
        bpy.ops.object.modifier_apply(modifier=smooth.name)
        # Alternate relaxation and inflation on the dense clay, before
        # reducing it. Keep the rounded mass of the haunches and the hocks.
        laplace = clay.modifiers.new('Smooth muscle', 'LAPLACIANSMOOTH')
        laplace.iterations = 6 if body else 2
        laplace.lambda_factor = 0.62
        laplace.use_volume_preserve = True
        bpy.ops.object.modifier_apply(modifier=laplace.name)
        reduce = clay.modifiers.new('Retopology', 'DECIMATE')
        reduce.ratio = min(1, triangles / (2 * len(clay.data.polygons)))
        reduce.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=reduce.name)
        mesh = clay.data
        if refine:
            refine(mesh)
        start = len(self.vertices)
        surfaces = BVHTree.FromPolygons(shell.vertices, shell.faces)
        source = [{} for _ in shell.vertices]
        for (bone, weight), indices in shell.groups.items():
            for i in indices:
                source[i][bone] = weight
        weights = []
        neighbors = [[] for _ in mesh.vertices]
        for edge in mesh.edges:
            a, b = edge.vertices
            neighbors[a].append(b)
            neighbors[b].append(a)
        for v in mesh.vertices:
            _, _, index, _ = surfaces.find_nearest(v.co)
            nearest = min(
                shell.faces[index], key=lambda k: (v.co - shell.vertices[k]).length_squared
            )
            self.vertices.append(v.co.copy())
            tint = pigment(v.co)
            self.colors.append(tuple(int(tint[k : k + 2], 16) / 255 for k in (0, 2, 4)) + (1,))
            self.uv.append((0, 0))
            influence = source[nearest]
            if not body:
                # The brow moves the actual forehead. Only the terrier has
                # long eyebrow hairs standing proud of that surface.
                x, y, z = (v.co - self.joints['Gaze'][0]) / (face_scale)
                distance = ((abs(x) - 0.087) / 0.067) ** 2 + (z - 0.058) ** 2 / 0.0025
                if distance < 1 and y > -0.078:
                    weight = (1 - distance) ** 2
                    influence = {'BrowL' if x < 0 else 'BrowR': weight, 'Head': 1 - weight}
            weights.append(influence)
        # Average normals over the one-ring neighborhood of the decimated
        # mesh. Leave the hard edges of metal and stitched layers untouched.
        normals = [v.normal.copy() for v in mesh.vertices]
        for _ in range(3 if body else 1):
            normals = [
                (
                    n + sum((normals[j] for j in adjacent), Vector()) / max(1, len(adjacent))
                ).normalized()
                for n, adjacent in zip(normals, neighbors)
            ]
        for i, n in enumerate(normals):
            self.normals[start + i] = n
        # Normalize the four strongest influences after smoothing. Avoid
        # nearest-surface discontinuities where the stifle folds under the flank.
        for _ in range(7):
            result = []
            for i, adjacent in enumerate(neighbors):
                mix = {}
                for j in [i, *adjacent]:
                    for joint, w in weights[j].items():
                        mix[joint] = mix.get(joint, 0) + w
                result.append({k: v / (1 + len(adjacent)) for k, v in mix.items() if v > 0.001})
            weights = result
        for i, influences in enumerate(weights):
            top = sorted(influences.items(), key=lambda item: -item[1])[:4]
            total = sum(w for _, w in top)
            for joint, w in top:
                self.groups.setdefault((joint, w / total), []).append(start + i)
        self.faces.extend(tuple(start + i for i in poly.vertices) for poly in mesh.polygons)
        bpy.data.objects.remove(clay, do_unlink=True)
        bpy.data.meshes.remove(mesh)

    def dye(self, mesh):
        """Bake soft contact shadows and countershading once in the bind pose.
        Reserve UV.x for the fitting palette and UV.y for the linear dye multiplier.
        The baked vertex colour also works unmodified in a plain glTF viewer.
        """
        from mathutils.bvhtree import BVHTree

        surface = BVHTree.FromPolygons(self.vertices, self.faces)
        rays = []
        for i in range(32):
            h = (i + 0.5) / 32
            r = (1 - h) ** 0.5
            rays.append(Vector((cos(2.4 * i) * r, sin(2.4 * i) * r, h**0.5)))
        reach = self.joints['Seat'][0].z * 0.23
        regions = ['303948', '127779', 'ffbd58', 'f2eadc']
        paint = mesh.color_attributes.new(name='Livery', type='BYTE_COLOR', domain='POINT')
        for i, vertex in enumerate(mesh.vertices):
            tint = self.colors[i]
            name = ''.join('%02x' % round(c * 255) for c in tint[:3])
            region = regions.index(name) + 1 if name in regions else 0
            normal = self.normals.get(i, vertex.normal)
            origin = vertex.co + normal * (reach * 0.007)
            basis = normal.to_track_quat('Z', 'Y').to_matrix()
            shade = 0
            for ray in rays:
                distance = surface.ray_cast(origin, basis @ ray, reach)[3]
                if distance is not None:
                    shade += 1 - distance / reach
            gain = (1 - 0.75 * shade / len(rays)) * (0.88 + 0.12 * normal.z)
            if name in ('ffffff', 'dcffff', 'fffcf0'):
                gain = 1
            color = paint.data[i]
            color.color_srgb = tint
            color.color = tuple(c * gain for c in color.color[:3]) + (1,)
            self.uv[i] = (region / 8, 1 - gain)

    def bind(self, parent):
        data = bpy.data.armatures.new('Crew skeleton')
        rig = bpy.data.objects.new('Rig', data)
        bpy.context.collection.objects.link(rig)
        rig.parent = parent
        activate(rig)
        bpy.ops.object.mode_set(mode='EDIT')
        for name, (position, ancestor) in self.joints.items():
            joint = data.edit_bones.new(name)
            joint.head, joint.tail = position, Vector(position) + Vector((0, 0.04, 0))
            if ancestor:
                joint.parent = data.edit_bones[ancestor]
        bpy.ops.object.mode_set(mode='OBJECT')
        mesh = bpy.data.meshes.new('Uniform and coat')
        mesh.from_pydata(self.vertices, [], self.faces)
        # Remeshing can collapse a narrow tuft to a degenerate triangle.
        # Remove it before binding custom normals or exporting vertex colours.
        mesh.validate(verbose=True)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
        mesh.normals_split_custom_set_from_vertices(
            [self.normals.get(v.index, v.normal) for v in mesh.vertices]
        )
        self.dye(mesh)
        uv = mesh.uv_layers.new()
        for loop in mesh.loops:
            uv.data[loop.index].uv = self.uv[loop.vertex_index]

        material = bpy.data.materials.new('Dyed twill')
        material.use_nodes = True
        nodes = material.node_tree.nodes
        dye = nodes.new('ShaderNodeVertexColor')
        dye.layer_name = 'Livery'
        bsdf = nodes.get('Principled BSDF')
        bsdf.inputs['Roughness'].default_value = 0.79
        material.node_tree.links.new(dye.outputs[0], bsdf.inputs['Base Color'])
        mesh.materials.append(material)
        skin = bpy.data.objects.new('Crew', mesh)
        bpy.context.collection.objects.link(skin)
        skin.parent = rig
        for name in self.joints:
            skin.vertex_groups.new(name=name)
        for (name, weight), indices in self.groups.items():
            if weight:
                skin.vertex_groups[name].add(indices, weight, 'REPLACE')
        skin.modifiers.new('Pose', 'ARMATURE').object = rig
        return rig


ink, leather, brass, snow = '201a22', '38313c', 'ffbd58', 'ffefcf'


# Sagittal joint centres (forward, up) in metres. Front elbows bend back,
# stifles forward. Carpi and hocks sit above the paw pads.
hip = (-0.214, 0.409)
front = [(0.19, 0.421), (0.147, 0.272), (0.188, 0.112), (0.209, 0.04)]
rear = [hip, (-0.129, 0.271), (-0.267, 0.147), (-0.249, 0.04)]
legs = [
    (front, ['Shoulder', 'Elbow', 'Carpus', 'ForePaw'], -0.093),
    (rear, ['Hip', 'Stifle', 'Hock', 'HindPaw'], -0.083),
]


def dog(
    body, scale, suit, trim, pip, socket, *, paint=None, tail=None, torso=None,
    limb_scale=None, stance=None, elbow_bow=0, tail_curve=None, refine=None, digits=None,
):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from paws import canine_paw, open_wrists, stitch_wrists

    cuffs = {}

    fur = 'f4aa62' if pip else 'd98a45' if socket else '303948'
    pale = 'ffe0ac' if pip else 'ffdda2' if socket else 'f2eadc'
    coat = pale if socket else fur

    def bone(name, p, parent=None):
        body.bone(name, Vector(p) * scale, parent)

    def form(joint, color, at, size, *args):
        body.form(joint, color, Vector(at) * scale, Vector(size) * scale, *args)

    def sweep(joint, rings, sides=12):
        shell.sweep(
            [
                (Vector((x, y, z)) * scale, w * scale, d * scale, tint, joint)
                for x, y, z, w, d, tint in rings
            ],
            sides,
        )

    bone('Seat', (0, *hip))
    bone('Spine', (0, 0, 0.422), 'Seat')
    bone('Chest', (0, 0.135, 0.405), 'Spine')
    shell = Skin()
    girth = 0.81 if pip else 0.9 if socket else 1
    if torso:
        torso(body,shell)
    else:
        # One continuous abdominal contour. Lift the waist behind the rib cage.
        trunk = [
            (-0.351, 0.419, 0.017, 0.026),
            (-0.345, 0.423, 0.059, 0.061),
            (-0.319, 0.431, 0.104, 0.109),
            (-0.28, 0.437, 0.129, 0.128),
            (-0.226, 0.439, 0.138, 0.135),
            (-0.168, 0.453, 0.127, 0.122),
            (-0.118, 0.458, 0.115, 0.116),
            (-0.060, 0.45, 0.118, 0.13),
            (0.01, 0.43, 0.13, 0.153),
            (0.097, 0.417, 0.146, 0.173),
            (0.165, 0.411, 0.15, 0.181),
            (0.216, 0.424, 0.136, 0.177),
            (0.267, 0.435, 0.118, 0.166),
            (0.300, 0.448, 0.09, 0.135),
            (0.324, 0.457, 0.053, 0.094),
            (0.335, 0.46, 0.023, 0.042),
        ]
        if pip:
            # Fine flank rising to the harness, a short level back and a
            # round breast behind the clasp. Keep the girth strap seated.
            trunk[2:9] = [
                (-0.319, 0.438, 0.088, 0.098),
                (-0.28, 0.454, 0.112, 0.115),
                (-0.226, 0.465, 0.119, 0.116),
                (-0.168, 0.477, 0.106, 0.107),
                (-0.118, 0.477, 0.104, 0.109),
                (-0.060, 0.46, 0.114, 0.133),
                (0.01, 0.434, 0.129, 0.161),
            ]
            trunk[-3:] = [
                (0.301, 0.407, 0.102, 0.143),
                (0.342, 0.392, 0.08, 0.11),
                (0.372, 0.383, 0.029, 0.051),
            ]
        shell.sweep(
            [
                (
                    (0, y * scale, z * scale),
                    w * girth * scale,
                    d * scale * (0.9 if pip else 1),
                    pale if y > 0.095 else coat,
                    'Seat' if i < 5 else [('Seat', 0.5), ('Spine', 0.5)] if i < 7 else 'Chest',
                )
                for i, (y, z, w, d) in enumerate(trunk)
            ],
            20,
        )
        sweep(
            'Chest',
            [
                (0, 0.162, 0.37, 0.114, 0.114, pale),
                (0, 0.205, 0.452, 0.133, 0.135, pale),
                (0, 0.246, 0.534, 0.128, 0.127, pale),
                (0, 0.284, 0.578, 0.112, 0.115, pale),
                (0, 0.304, 0.641, 0.082, 0.074, pale),
            ],
            22,
        )
        # Layered bib and neck guard hairs. Short-haired Pip has a smooth throat.
        if not pip:
            for s in (-1, 1):
                for i in range(3):
                    x = s * (0.086 - 0.033 * i)
                    sweep(
                        'Chest',
                        [
                            (x, 0.248, 0.466, 0.044, 0.042, pale),
                            (x, 0.298, 0.408, 0.05, 0.058, pale),
                            (x, 0.314, 0.37 - i * 0.024, 0.049, 0.049, pale),
                            (x * 1.47, 0.295, 0.302 - i * 0.033, 0.004, 0.004, 'd6b890'),
                        ],
                        9,
                    )
                if not socket:
                    # The mane falls above the collar and sweeps back from the jaw.
                    for i in range(3):
                        sweep(
                            'Chest',
                            [
                                (s * 0.058, 0.265, 0.634 - i * 0.015, 0.046, 0.043, pale),
                                (s * 0.083, 0.224, 0.632 - i * 0.016, 0.047, 0.039, pale),
                                (s * (0.092 + i * 0.008), 0.192, 0.65 - i * 0.013, 0.034, 0.025, pale),
                                (s * (0.097 + i * 0.02), 0.137, 0.648 - i * 0.012, 0.004, 0.004, pale),
                            ],
                            14,
                        )
        # A saddle harness leaves the legs and belly free. Pockets follow the flanks.
        form('Chest', suit, (0, 0.032, 0.448), (0.147 * girth, 0.147, 0.132), (-4, 0, 0), 0.78)
        # Continuous cinch with two tightly rolled edges behind the pockets.
        body.sweep(
            [
                ((0, y * scale, 0.45 * scale), girth * w * scale, d * scale, c, 'Chest')
                for y, w, d, c in [
                    (-0.112, 0.113, 0.12, leather),
                    (-0.106, 0.132, 0.134, leather),
                    (-0.099, 0.137, 0.142, leather),
                    (-0.088, 0.139, 0.144, leather),
                    (-0.085, 0.14, 0.145, trim),
                    (-0.079, 0.14, 0.145, trim),
                    (-0.075, 0.139, 0.144, leather),
                    (-0.057, 0.137, 0.144, leather),
                    (-0.05, 0.13, 0.135, leather),
                    (-0.046, 0.119, 0.129, leather),
                ]
            ],
            22,
        )

        # One rounded band with inset piping. All edges share vertices and follow
        # the chest. The seam lies behind the ruff instead of crossing its tips.
        rows = []
        center = Vector((0, 0.251, 0.523))
        rotation = Euler((radians(-32), 0, 0)).to_matrix()
        for height, radius, tint in [
            (-0.039, 0.098, leather),
            (-0.039, 0.137, leather),
            (-0.036, 0.145, leather),
            (-0.031, 0.149, suit),
            (-0.024, 0.151, suit),
            (0.008, 0.151, suit),
            (0.012, 0.152, trim),
            (0.018, 0.152, trim),
            (0.022, 0.151, suit),
            (0.030, 0.15, suit),
            (0.035, 0.146, suit),
            (0.036, 0.132, leather),
            (0.032, 0.094, leather),
        ]:
            ring = []
            for i in range(32):
                a = pi * i / 16
                p = Vector((cos(a) * radius, sin(a) * radius * 1.04, height))
                ring.append(((center + rotation @ p) * scale, tint))
            rows.append(ring)
        body.surface('Chest', rows)

        for s in (-1, 1):
            # Shaped saddlebags wrap under the rolled top. Integrating the gold
            # edge in the flap keeps it flush from either side and in motion.
            rows = []
            for z, w, d, tint in [
                (0.376, 0.023, 0.064, leather),
                (0.381, 0.032, 0.073, suit),
                (0.395, 0.036, 0.079, suit),
                (0.445, 0.036, 0.079, suit),
                (0.450, 0.036, 0.079, leather),
                (0.453, 0.039, 0.081, leather),
                (0.456, 0.04, 0.082, trim),
                (0.462, 0.04, 0.082, trim),
                (0.466, 0.04, 0.082, suit),
                (0.502, 0.039, 0.079, suit),
                (0.515, 0.035, 0.072, suit),
                (0.519, 0.025, 0.066, suit),
            ]:
                rows.append(
                    [
                        (
                            Vector(
                                (
                                    s * 0.14 + w * signed(cos(i * pi / 8), 0.44),
                                    0.044 + d * signed(sin(i * pi / 8), 0.44),
                                    z,
                                )
                            )
                            * scale,
                            tint,
                        )
                        for i in range(16)
                    ]
                )
            body.surface('Chest', rows)
            body.sweep(
                [
                    (Vector((s * x, y, z)) * scale, w * scale, 0.013 * scale, suit, 'Chest')
                    for x, y, z, w in [
                        (0.11, 0.307, 0.47, 0.021),
                        (0.096, 0.342, 0.441, 0.023),
                        (0.064, 0.364, 0.397, 0.021),
                        (0.01, 0.375, 0.36, 0.023),
                        (0.022, 0.358, 0.332, 0.02),
                        (0.058, 0.326, 0.299, 0.017),
                        (0.069, 0.255, 0.27, 0.017),
                        (0.072, 0.181, 0.257, 0.016),
                    ]
                ],
                10,
            )
        form('Chest', leather, (0, 0.377, 0.358), (0.035, 0.013, 0.024), (-21, 0, 0), 0.5)
        form('Chest', brass, (0, 0.387, 0.362), (0.026, 0.008, 0.017), (-21, 0, 0), 0.48)
        form('Chest', leather, (0, 0.394, 0.365), (0.018, 0.004, 0.009), (-21, 0, 0), 0.45)
        if socket:
            for s in (-1, 1):
                for y, r, color in [
                    (0.363, 0.069, leather),
                    (0.379, 0.06, 'ba936b'),
                    (0.395, 0.048, '36546a'),
                ]:
                    form(
                        'Chest',
                        color,
                        (s * 0.07, y, 0.43),
                        (r, 0.023, r * 0.78),
                        (-12, 0, -s * 14),
                        0.55,
                    )
                form(
                    'Chest',
                    snow,
                    (s * 0.07, 0.416, 0.434),
                    (0.006, 0.004, 0.031),
                    (-12, 32, -s * 14),
                    1,
                    0,
                    8,
                )
        # Brass setting and enamel badge share the tangent frame of the collar.
        if not socket:
            badge = Vector((0, 0.386, 0.432))
            body.sweep(
                [
                    (
                        (badge + rotation @ Vector((0, d, 0))) * scale,
                        r * scale,
                        r * scale,
                        tint,
                        'Chest',
                    )
                    for d, r, tint in [
                        (-0.014, 0.031, leather),
                        (0, 0.038, brass),
                        (0.007, 0.038, brass),
                        (0.011, 0.034, brass),
                        (0.011, 0.031, leather),
                        (0.012, 0.029, leather),
                    ]
                ],
                20,
            )
            form(
                'Chest',
                brass,
                badge + rotation @ Vector((0, 0.013, 0)),
                (0.007, 0.003, 0.021),
                (-32, 0, 0),
                0.48,
                0,
                8,
            )
            for s in (-1, 1):
                for i in range(2):
                    at = badge + rotation @ Vector((s * 0.014, 0.013, 0.006 - i * 0.009))
                    form('Chest', trim, at, (0.01, 0.003, 0.003), (-32, 0, 0), 0.54, 0, 6)

        # Gear above the shoulder blades. The chevrons read from the chase camera.
        form('Chest', leather, (0, 0.023, 0.573), (0.094, 0.128, 0.029), (1, 0, 0), 0.46, 0, 12)
        form('Chest', suit, (0, 0.025, 0.592), (0.082, 0.115, 0.017), (1, 0, 0), 0.45, 0, 12)
        for s in (-1, 1):
            for i in range(2):
                form(
                    'Chest',
                    trim if i else brass,
                    (s * 0.026, 0.021 + i * 0.038, 0.609 + i * 0.0007),
                    (0.031, 0.007, 0.004),
                    (1, 0, s * 30),
                    0.45,
                    0,
                    8,
                )
            form(
                'Chest',
                leather,
                (s * 0.178, 0.044, 0.443),
                (0.006, 0.017, 0.039),
                (0, 0, 0),
                0.42,
                0,
                8,
            )
            form('Chest', brass, (s * 0.184, 0.044, 0.441), (0.005, 0.013, 0.012), (0, 0, 0), 0.5, 0, 8)
            for t in (-1, 1):
                form(
                    'Chest',
                    brass,
                    (s * 0.178, 0.044 + t * 0.051, 0.482),
                    (0.005, 0.006, 0.006),
                    (0, 0, 0),
                    1,
                    0,
                    8,
                )
            if pip:
                for t in (-1, 1):
                    form(
                        'Chest',
                        trim,
                        (s * 0.179, 0.044 + t * 0.029, 0.492),
                        (0.004, 0.035, 0.005),
                        (t * 25, 0, 0),
                        0.5,
                        0,
                        8,
                    )
            if socket:
                # Tools tucked behind the orange roll.
                for i in range(2):
                    form(
                        'Chest',
                        leather,
                        (s * 0.149, 0.012 + i * 0.055, 0.531),
                        (0.012, 0.014, 0.061),
                        (-9 + i * 19, 0, 0),
                        0.55,
                        0,
                        8,
                    )
                    form(
                        'Chest',
                        'aac4ca' if i else brass,
                        (s * 0.149, 0.018 + i * 0.043, 0.578),
                        (0.015, 0.021, 0.029),
                        (-9 + i * 19, 0, 0),
                        0.57,
                        0,
                        10,
                    )
    for points, names, spread in legs:
        fore = points is front
        for s, suffix in [(-1, 'L'), (1, 'R')]:
            # The same centre line locates the bones, coat, pads and claws.
            x = (-stance[0 if fore else 1] if stance else spread) * s
            joints = [name + suffix for name in names]
            positions = [(x, *p) for p in points]
            parent = 'Spine' if fore else 'Seat'
            for joint, pos in zip(joints, positions):
                bone(joint, pos, parent)
                parent = joint
            a, b, c, d = positions
            upper, lower, ankle, paw = joints

            # From the shoulder blade or rump through the wrist to the top
            # of the paw, all sections share their seam and interpolate weights.
            def blend(i, t):
                return [(joints[i], 1 - t), (joints[i + 1], t)]

            def between(p, q, t):
                return Vector(p).lerp(Vector(q), t)

            sock = pale if fore else coat
            if fore:
                sections = [
                    ((x * 0.68, 0.158, 0.534), 0.041, 0.055, coat, upper),
                    ((x * 0.92, 0.18, 0.489), 0.061, 0.074, coat, upper),
                    (a, 0.066, 0.085, coat, upper),
                    (between(a, b, 0.4), 0.061, 0.076, coat, upper),
                    (between(a, b, 0.76), 0.048, 0.06, coat, blend(0, 0.1)),
                    (b, 0.039, 0.049, coat, blend(0, 0.45)),
                    (between(b, c, 0.14), 0.036, 0.046, coat, blend(0, 0.9)),
                ]
            else:
                sections = [
                    ((x * 0.65, -0.23, 0.543), 0.032, 0.047, coat, upper),
                    ((x * 0.86, -0.22, 0.509), 0.064, 0.091, coat, upper),
                    ((x, -0.212, 0.45), 0.073, 0.122, coat, upper),
                    (a, 0.076, 0.123, coat, upper),
                    (between(a, b, 0.32), 0.079, 0.116, coat, upper),
                    (between(a, b, 0.7), 0.068, 0.095, coat, blend(0, 0.1)),
                    (b, 0.052, 0.069, coat, blend(0, 0.45)),
                    (between(b, c, 0.14), 0.048, 0.059, coat, blend(0, 0.9)),
                ]
            sections.extend(
                [
                    (between(b, c, 0.34), 0.034 if fore else 0.041, 0.043, coat, lower),
                    (between(b, c, 0.48), 0.031, 0.039, sock, lower),
                    (between(b, c, 0.71), 0.027, 0.031, sock, lower),
                    (between(b, c, 0.89), 0.029, 0.032, sock, blend(1, 0.1)),
                    (c, 0.032, 0.034, sock, blend(1, 0.5)),
                    (between(c, d, 0.20), 0.03, 0.032, pale, blend(1, 0.9)),
                    (between(c, d, 0.46), 0.028, 0.031, pale, ankle),
                    (between(c, d, 0.71), 0.032, 0.036, pale, blend(2, 0.24)),
                    (d, 0.038, 0.037, pale, blend(2, 0.68)),
                    ((x, d[1] + 0.019, 0.031), 0.042, 0.027, pale, paw),
                    ((x, d[1] + 0.044, 0.028), 0.044, 0.026, pale, paw),
                    ((x, d[1] + 0.062, 0.026), 0.031, 0.016, pale, paw),
                ]
            )
            rings = []
            for p, w, h, color, binding in sections:
                radius = girth * scale * (limb_scale(fore, p[2]) if limb_scale else 1)
                center = Vector(p)
                if fore and elbow_bow:
                    # Curve the fleshy outside of the elbow to a straight wrist.
                    center.x -= s * elbow_bow * max(0, 1 - ((p[2] - 0.255) / 0.172)**2)**2
                rings.append((center * scale, w * radius, h * radius, color, binding))
            shell.sweep(rings, 16 if limb_scale else 14)
            cuffs[paw] = (
                digits(paw, x, d[1], fore) if digits
                else canine_paw(body, paw, scale, girth, x, d[1], paint, pale, fore)
            )

    parent = 'Seat'
    path = tail_path(pip, socket)
    # Blend adjacent tail bones along a continuous coat, narrowing to the flag.
    rows = []
    sizes = (
        [0.019, 0.025, 0.023, 0.02, 0.018, 0.017, 0.016, 0.014, 0.012, 0.005]
        if pip
        else [0.041, 0.039, 0.037, 0.035, 0.033, 0.031, 0.029, 0.026, 0.021, 0.007]
        if socket
        else [0.036, 0.042, 0.049, 0.057, 0.064, 0.07, 0.066, 0.054, 0.034, 0.003]
    )
    if tail is not None:
        path, sizes = tail
    # More rings along the curved outlines of the short coats. Smooth the
    # joints of a tight sickle with longer tangents, keeping all three pivots.
    steps = 9 if tail_curve else 3
    for ring in range(3 * steps + 1):
        k = min(ring // steps, 2)
        mix = ring / steps - k
        i = ring * 3 / steps
        lo = int(i)
        width = sizes[lo] + (sizes[min(lo + 1, 9)] - sizes[lo]) * (i - lo)
        a, b = Vector(path[k]), Vector(path[k + 1])
        joint = 'Tail' + str(k)
        if mix == 0:
            bone(joint, a, parent)
            parent = joint
        binding = joint
        if k and mix < 0.5:
            w = 0.5 + mix
            binding = [(joint, w), ('Tail' + str(k - 1), 1 - w)]
        elif k < 2 and mix > 0.5:
            binding = [(joint, 1.5 - mix), ('Tail' + str(k + 1), mix - 0.5)]
        prev = path[max(k - 1, 0)]
        following = path[min(k + 2, 3)]
        if tail_curve == 'curl':
            # For a curl the central tangent is shorter than either chord.
            # Interpolate with a cubic Hermite arc to round the bend.
            tangent = (b - prev).normalized() * (b - a).length * 1.24
            end = (following - a).normalized() * (b - a).length * 1.24
            center = a.lerp(b, mix * mix * (3 - 2 * mix)) + mix * (1 - mix) * (
                (1 - mix) * tangent - mix * end
            )
        else:
            center = a.lerp(b, mix) + mix * (1 - mix) * 0.5 * (
                (1 - mix) * (2 * a - prev - b) + mix * (2 * b - following - a)
            )
        rows.append(
            (
                center * scale,
                width * scale,
                width * scale * (1 if pip or socket else 1.21),
                pale if i >= 7 else fur,
                binding,
            )
        )
    shell.sweep(rows, 18)

    def body_tint(p):
        x, y, z = p / scale
        if (pip or socket) and z > 0.54 and y < -0.32:
            return pale if z > 0.70 else fur
        if y < -0.355:
            return pale if y < -0.635 + 0.15 * (z - 0.31) else fur
        if z < 0.215:
            return pale if y > 0 or z < 0.138 else coat
        if y < 0.105:
            return coat
        if abs(x) > 0.071 and y < 0.245 and z < 0.497 - 0.33 * (y - 0.128):
            return coat
        return pale

    openings = []
    start = len(body.vertices)

    def finish(mesh):
        if refine:
            refine(mesh)
        openings.extend(start + i for i in open_wrists(mesh, scale))

    body.sculpt(
        shell, scale * (0.0048 if paint else 0.006), 12300 if paint else 5500,
        paint or body_tint, refine=finish,
    )
    stitch_wrists(body, openings, cuffs, scale)


def articulate_muzzle(body, start, first_face, center, scale, lip, hinge, span):
    """Split the fused muzzle along the lip. Each crossed edge owns a single
    row of lining shared by both adjacent triangles, from upper to lower lip."""

    def jaw_weight(p):
        t = min(1, max(0, ((p.y - center.y) / scale - hinge) / span))
        return t * t * (3 - 2 * t)

    def mix(a, b, t):
        return a + (b - a) * t

    def bind(i, weight):
        if weight < 1:
            body.groups.setdefault(('Head', 1 - weight), []).append(i)
        if weight > 0:
            body.groups.setdefault(('Jaw', weight), []).append(i)

    # In the cheek the two lips merge into the fixed skull. Leave the rest
    # of the head, including the painted ruff, exactly as sculpted.
    levels = {}
    for i in range(start, len(body.vertices)):
        x, y, z = (body.vertices[i] - center) / scale
        levels[i] = z - lip(x, y)
    # Retain the animated brow weights above the cut.
    fixed = body.groups['Head', 1]
    mobile = [i for i in fixed if i >= start and levels[i] < 0 and jaw_weight(body.vertices[i])]
    moving = set(mobile)
    body.groups['Head', 1] = [i for i in fixed if i not in moving]
    for i in mobile:
        bind(i, jaw_weight(body.vertices[i]))

    seams = {}

    def split(a, b):
        if levels[a] < 0:
            a, b = b, a
        if (a, b) not in seams:
            t = levels[a] / (levels[a] - levels[b])
            p = body.vertices[a].lerp(body.vertices[b], t)
            n = body.normals[a].lerp(body.normals[b], t).normalized()
            w = jaw_weight(p)
            # Bind the tongue to the lower inner lip. Its edge disappears
            # inside the fold when the mouth shuts, even on a short snout.
            tongue = abs(p.x - center.x) < 0.077 * scale and w > 0.96
            bands = [
                (0, 0, None),
                (0.1, 0.001, '391820'),
                (0.52, 0.045, '26111c'),
                (0.59, 0.036, '461524'),
                (0.72, 0.017, 'df6964' if tongue else '441c28'),
                (0.84, 0.009, 'b54748' if tongue else '441c28'),
                (0.9, 0.001, '451a22'),
                (1, 0, None),
            ]
            if w == 0:
                row = [len(body.vertices)] * len(bands)
                body.normals[row[0]] = n
                body.vertices.append(p)
                body.colors.append(body.colors[a])
                body.uv.append((0, 0))
                bind(row[0], 0)
                seams[a, b] = row
                return row
            pigment = tuple(mix(x, y, t) for x, y in zip(body.colors[a], body.colors[b]))
            row = []
            for v, depth, shade in bands:
                q = p - n * depth * w * scale
                q.z += (0.5 - v) * 0.011 * w * scale
                i = len(body.vertices)
                row.append(i)
                body.vertices.append(q)
                body.normals[i] = n
                tint = pigment
                if shade:
                    rgb = bytes.fromhex(shade)
                    tint = tuple(mix(pigment[k], rgb[k] / 255, w) for k in range(3)) + (1,)
                body.colors.append(tint)
                body.uv.append((0, 0))
                bind(i, v * w)
            seams[a, b] = row
        return seams[a, b]

    faces = body.faces[first_face:]
    del body.faces[first_face:]
    for tri in faces:
        if (
            min(levels[i] for i in tri) >= 0
            or max(levels[i] for i in tri) < 0
            or not any(jaw_weight(body.vertices[i]) for i in tri)
        ):
            body.faces.append(tri)
            continue
        top, bottom = [], []
        for a, b in zip(tri, tri[1:] + tri[:1]):
            above = levels[a] >= 0
            (top if above else bottom).append(a)
            if above != (levels[b] >= 0):
                row = split(a, b)
                top.append(row[0])
                bottom.append(row[-1])
                if above:
                    left = row
                else:
                    right = row
        body.faces.extend((tuple(top), tuple(bottom)))
        for k in range(len(left) - 1):
            strip = tuple(dict.fromkeys((right[k], left[k], left[k + 1], right[k + 1])))
            if len(strip) >= 3:
                body.faces.append(strip)
    # Make room for the narrow lip bands even when a triangle vertex
    # falls almost exactly on the cut. Prevent folds on the closed mouth.
    for i, d in levels.items():
        p = body.vertices[i]
        p.z += (1 if d >= 0 else -1) * 0.0055 * scale * jaw_weight(p) * max(0, 1 - abs(d) / 0.05)


def portrait(
    body,
    scale,
    head,
    pip,
    socket,
    *,
    paint=None,
    pinna=None,
    chin=None,
    groom=None,
    slant=0,
    lip=None,
):
    fur = 'f4aa62' if pip else 'd98a45' if socket else '303948'
    cream = 'ffe0ac' if pip else 'ffdda2' if socket else 'f2eadc'
    origin = Vector((0, 0.318 * scale, 0.64 * scale))
    body.bone('Head', (0, 0.258 * scale, 0.535 * scale), 'Spine')

    def point(v):
        return origin + Vector(v) * head

    def part(joint, color, at, size, *args):
        body.form(joint, color, point(at), Vector(size) * head, *args)

    body.bone('Gaze', point((0, 0.16, 0.025)), 'Head')
    body.bone('Jaw', point((0, 0.09, -0.074)), 'Head')

    def loft(joint, rings, sides=12, ref=(1, 0, 0), *, fused=False):
        target = face if fused else body
        target.sweep(
            [
                (point((x, y, z)), w * head, d * head, color, joint)
                for x, y, z, w, d, color in rings
            ],
            sides,
            ref,
        )

    def lock(joint, start, middle, end, size, color, tip=None):
        loft(
            joint,
            [
                (*start, size * 0.7, size * 0.65, color),
                (*middle, size, size * 0.71, color),
                (*Vector(middle).lerp(Vector(end), 0.57), size * 0.55, size * 0.35, color),
                (*end, 0.002, 0.002, tip or color),
            ],
            9,
            (0, 1, 0),
            fused=joint == 'Head',
        )

    # Continuous skull, eye sockets, nasal bridge and upper lip. Rings run from
    # the occiput to the nose. Widen the lower part of the face at the cheeks.
    muzzle = -0.073 if pip else 0.002 if socket else 0
    nose = 0.314 + muzzle
    width = 1.055 if pip else 0.93 if socket else 1
    cranium = [
        # depth, half width, crown, lower edge
        (-0.177, 0.020, 0.058, 0.002),
        (-0.161, 0.090, 0.109, -0.060),
        (-0.126, 0.146, 0.147, -0.117),
        (-0.070, 0.178, 0.173, -0.149),
        (-0.014, 0.190, 0.181, -0.157),
        (0.034, 0.187, 0.174, -0.147),
        (0.072, 0.176, 0.159, -0.128),
        (0.101, 0.158, 0.140, -0.101),
        (0.124, 0.140, 0.116, -0.089),
        (0.141, 0.123, 0.090, -0.088),
        (0.155, 0.111, 0.060, -0.093),
        (0.169, 0.102, 0.030, -0.101),
        (0.183, 0.095, 0.016, -0.107),
        (0.204, 0.089, 0.010, -0.112),
        (0.240, 0.084, 0.009, -0.117),
        (0.273, 0.079, 0.012, -0.118),
        (0.295, 0.073, 0.012, -0.115),
        (0.310, 0.060, 0.006, -0.106),
        (0.321, 0.040, -0.003, -0.093),
        (0.326, 0.017, -0.024, -0.082),
    ]

    def depth(y):
        return y + muzzle * max(0, min(1, (y - 0.16) / 0.154))

    def skull(y, radius, high, low):
        ring = []
        snout = min(1, max(0, (y - 0.12) / 0.1))
        for i in range(56):
            a = i * pi / 28
            u, v = cos(a), -sin(a)
            x = radius * (width + (1 - width) * snout) * u * (1 - v * (0.075 + snout * 0.17))
            z = low + (high - low) * (v + 1) / 2
            # A soft stop below the forehead, hollows for the eyes, and two
            # whisker pads divided at the philtrum.
            socket_depth = max(0, 1 - ((abs(x) - 0.093) / 0.056) ** 2 - ((z - 0.028) / 0.051) ** 2)
            inset = max(0, min(1, (y - 0.066) / 0.061)) * socket_depth
            x *= 1 - inset * 0.12
            z += max(0, -v) ** 9 * snout * 0.009
            yy = depth(y) - inset * 0.018 - max(0, (y - 0.28)) * max(0, -v) ** 9 * 0.22
            if pip:
                z += max(0, v) ** 2 * (1 - snout) * 0.013
            ring.append((point((x, yy, z)), fur))
        return ring

    face = Skin()
    face.surface('Head', [skull(*row) for row in cranium])

    # Jaw tapers back to the hinge. Lip line and tongue follow the same arc.
    def mandible(dz, size, tint):
        loft(
            'Head' if lip else 'Jaw',
            [
                (0, depth(y), z + dz + (0.008 if groom else 0), w, h * size, tint)
                for y, z, w, h in [
                    (0.063, -0.098, 0.046, 0.024),
                    (0.105, -0.091, 0.093, 0.038),
                    (0.143, -0.104, 0.088, 0.039),
                    (0.191, -0.122, 0.074, 0.031),
                    (0.245, -0.13, 0.063, 0.026),
                    (0.274, -0.13, 0.053, 0.022),
                    (0.293, -0.126, 0.039, 0.015),
                    (0.301, -0.124, 0.014, 0.007),
                ]
            ],
            16,
            fused=bool(lip),
        )

    mandible(-0.005, 1, chin or cream)
    if not lip:
        mandible(0.012, 0.62, '351d25')
        loft(
            'Jaw',
            [
                (0, depth(y), z, w, h, c)
                for y, z, w, h, c in [
                    (0.115, -0.101, 0.038, 0.022, '4a202c'),
                    (0.171, -0.102, 0.068, 0.023, '7e2e41'),
                    (0.213, -0.104, 0.055, 0.019, 'ce475a'),
                    (0.264, -0.107, 0.049, 0.016, 'f57177'),
                    (0.281, -0.113, 0.039, 0.016, 'ff9190'),
                    (0.295, -0.123, 0.009, 0.007, 'ed7781'),
                ]
            ],
            16,
        )
        part('Jaw', 'a13d51', (0, depth(0.248), -0.09), (0.0025, 0.029, 0.004), (-8, 0, 0), 1, 0, 8)

        # The mouth lining stretches between the upper lip and the jaw.
        body.sweep(
            [
                (
                    point((0, depth(y), z)),
                    w * head,
                    h * head,
                    '381c29',
                    [('Head', 1 - mix), ('Jaw', mix)],
                )
                for y, z, w, h, mix in [
                    (0.146, -0.064, 0.079, 0.021, 0),
                    (0.152, -0.078, 0.086, 0.025, 0.2),
                    (0.158, -0.095, 0.086, 0.023, 0.65),
                    (0.167, -0.111, 0.073, 0.016, 1),
                ]
            ],
            12,
        )

    # The lids define the opening. Clip the circular iris against that
    # opening, offset towards the bridge so both eyes focus straight ahead.
    def eye(s, lid):
        size = 1.04 if pip else 0.99 if socket else 1.06 if groom else 0.96
        rows = []

        def cornea(u, v, h):
            x = 0.089 + 0.84 * u + h * 0.54
            y = 0.139 - 0.54 * u + h * 0.84
            return point((s * x, y, 0.031 + v))

        # Sample each ray from the pupil to the almond-shaped boundary.
        # Relax the upper lid towards the outside corner.
        for band in range(12):
            row = []
            for k in range(36):
                u, v = cos(k * pi / 18), -sin(k * pi / 18)
                x = (0.054 if groom or pip or socket else 0.048) * u
                z = (0.03 if v > 0 else 0.024) * v * (1 - 0.31 * u * u) - 0.002 * u
                # Place the corner and upper lid independently of the pupil.
                # This keeps the gaze level even under a steep brow.
                if groom or pip or socket:
                    z += slant * u + (0.008 - slant * 0.4) * max(0, v)
                cx, cz = (-0.018, 0.003) if groom or pip or socket else (-0.014, 0.003)
                dx, dz = x - cx, z - cz
                length = (dx**2 + dz**2) ** 0.5
                iris = min((0.026 if groom or pip or socket else 0.041) / length, 0.984)
                pupil = min(0.019 / length, iris * 0.75)
                distance, tint = [
                    (1.16, '7b4e39' if pip or socket else '2b2525'),
                    (1.04, '49332c' if v < 0 else '241c1c'),
                    (1, '4c342e' if v < 0 else '271c19'),
                    (0.991, '75503d' if v < 0.44 else '5d3f32'),
                    (iris, '93694b' if v < 0.28 else '8b6954'),
                    (iris * 0.982, '452919'),
                    (iris * 0.87, '56382c' if v > 0.1 else '955c33'),
                    (pupil * 1.1, '392821' if v > 0.3 else '784426'),
                    (pupil, '261b1c'),
                    (pupil * 0.80, '463734' if v > 0.1 else '1c1414'),
                    (pupil * 0.43, '2e2527' if v > 0.1 else '1b1515'),
                    (pupil * 0.04, '241c1c'),
                ][band]
                if (groom or pip or socket) and band in (3, 4):
                    tint = 'ffdfad' if v < 0.35 else 'f2c282'
                a, b = (cx + dx * distance) * size, (cz + dz * distance) * size
                h = 0.009 - 4.1 * (a * a + b * b)
                if groom or pip or socket:
                    if band == 1 and v > 0:
                        a *= 1.06
                        b += 0.005 * v
                    if 5 <= band < 8:
                        tint = '432626' if v > 0 else '67391f'
                if band == 0:
                    h -= 0.02
                row.append((cornea(a, b, h), tint))
            rows.append(row if s > 0 else row[::-1])
        body.surface(lid, rows)
        highlight = cornea((-0.014 + s * 0.008) * size, 0.012 * size, 0.008)
        body.form(
            lid,
            'fffcf0',
            highlight,
            Vector((0.0038, 0.002, 0.003) if groom or pip or socket else (0.0058, 0.0026, 0.0044))
            * head,
            (0, 0, -s * 31),
            1,
            0,
            10,
        )

    crown = 0.181
    if socket:
        for i in range(3):
            x = -0.061 + i * 0.045
            lock(
                'Head',
                (x, 0.038, 0.142),
                (x + 0.009, 0.039, 0.173),
                (x + 0.05, 0.003, crown + 0.04 - 0.009 * i),
                0.028,
                cream,
            )

    for s, suffix in [(-1, 'L'), (1, 'R')]:
        ear, lid, brow = 'Ear' + suffix, 'Eye' + suffix, 'Brow' + suffix
        body.bone(ear, point((s * 0.128, 0, 0.096)), 'Head')
        body.bone(lid, point((s * 0.089, 0.139, 0.031)), 'Head')
        body.bone(brow, point((s * 0.081, 0.13, 0.084)), 'Head')
        if pinna:
            pinna(body, ear, s, point)
        elif not socket:
            # Curl the rim forward around a continuous recessed concha.
            stations = (
                [
                    (0.117, -0.032, 0.062, 0.067, 0.048, 0.01),
                    (0.142, -0.038, 0.101, 0.094, 0.06, 0.026),
                    (0.163, -0.034, 0.143, 0.101, 0.059, 0.061),
                    (0.182, -0.030, 0.182, 0.093, 0.055, 0.059),
                    (0.203, -0.026, 0.224, 0.075, 0.047, 0.047),
                    (0.226, -0.021, 0.268, 0.052, 0.037, 0.032),
                    (0.247, -0.012, 0.305, 0.031, 0.024, 0.017),
                    (0.264, -0.003, 0.336, 0.012, 0.012, 0.004),
                    (0.267, 0.002, 0.34, 0.003, 0.004, 0),
                ]
                if pip
                else [
                    (0.105, -0.047, 0.066, 0.063, 0.041, 0.002),
                    (0.132, -0.052, 0.118, 0.076, 0.051, 0.031),
                    (0.159, -0.048, 0.159, 0.073, 0.049, 0.046),
                    (0.177, -0.036, 0.204, 0.062, 0.04, 0.041),
                    (0.186, -0.012, 0.230, 0.052, 0.03, 0.023),
                    (0.193, 0.016, 0.240, 0.043, 0.02, 0.006),
                    (0.198, 0.042, 0.233, 0.036, 0.018, 0),
                    (0.201, 0.066, 0.217, 0.029, 0.015, 0),
                    (0.208, 0.092, 0.185, 0.004, 0.004, 0),
                ]
            )
            rows = []
            for j, (cx, cy, cz, w, d, bowl) in enumerate(stations):
                row = []
                turn = 0 if pip else [0, 0, 0, 0.32, 0.75, 1.58, 2, 2.32, 2.61][j]
                for k in range(24):
                    u, v = cos(k * pi / 12), sin(k * pi / 12)
                    offset = d * v - bowl * max(0, v) ** 5
                    tint = fur
                    if v > 0.62 and bowl > 0.015:
                        tint = (
                            ('b34d40' if pip else '7d4142')
                            if v > 0.9
                            else ('f78c68' if pip else 'ae6253')
                        )
                    elif v > 0.18 and pip:
                        tint = 'ffcb81'
                    row.append(
                        (
                            point(
                                (
                                    s * (cx + w * u),
                                    cy + offset * cos(turn) - w * u * 0.19,
                                    cz - offset * sin(turn),
                                )
                            ),
                            tint,
                        )
                    )
                rows.append(row if s > 0 else row[::-1])
            body.surface(ear, rows)
            for i in range(2):
                lock(
                    ear,
                    (s * 0.12, 0, 0.093),
                    (s * (0.14 + i * 0.027), 0.015, 0.119),
                    (s * (0.177 + i * 0.038), 0.013, 0.164 - i * 0.033),
                    0.022,
                    cream,
                )

        else:
            loft(
                ear,
                [
                    (s * 0.105, -0.044, 0.076, 0.073, 0.053, fur),
                    (s * 0.14, -0.053, 0.145, 0.081, 0.057, fur),
                    (s * 0.163, -0.017, 0.189, 0.067, 0.042, fur),
                    (s * 0.18, 0.015, 0.185, 0.054, 0.032, fur),
                ],
            )
            loft(
                ear,
                [
                    (s * 0.159, -0.008, 0.196, 0.05, 0.023, '984121'),
                    (s * 0.18, 0.034, 0.165, 0.08, 0.041, 'b65329'),
                    (s * 0.198, 0.068, 0.105, 0.064, 0.035, '984121'),
                    (s * 0.217, 0.093, 0.027, 0.009, 0.008, '6d3425'),
                ],
            )
        if pip:
            for i in range(3):
                lock(
                    ear,
                    (s * 0.174, -0.008, 0.101 + i * 0.025),
                    (s * 0.204, -0.015, 0.104 + i * 0.022),
                    (s * (0.244 + i * 0.006), -0.033, 0.114 + i * 0.026),
                    0.019,
                    fur,
                    'ffd585',
                )
            for x, r, color in [
                (0.197, 0.065, ink),
                (0.217, 0.054, '87564b'),
                (0.23, 0.042, brass),
                (0.236, 0.033, leather),
                (0.24, 0.019, '49d7ce'),
            ]:
                part(
                    'Head',
                    color,
                    (s * x, -0.006, -0.032),
                    (0.018, r, r * 1.12),
                    (0, 0, 0),
                    1,
                    0,
                    12,
                )
        elif not groom:
            for i in range(3):
                lock(
                    'Head',
                    (s * 0.107, 0.045, -0.012 - i * 0.033),
                    (s * 0.158, 0.016, -0.018 - i * 0.035),
                    (s * (0.229 - i * 0.014), -0.071, 0.004 - i * 0.072),
                    0.055 - i * 0.005,
                    fur if i == 0 else cream,
                )
        eye(s, lid)
        yaw = -s * 26
        # Coat markings follow the supraorbital ridge. Keep the blink line
        # inside the corners, below the brow and flush against the cheek.
        rim = 'EyeRim' + suffix
        body.bone(rim, point((s * 0.089, 0.139, 0.031)), 'Head')
        loft(
            rim,
            [
                (
                    s * x,
                    y,
                    z + (slant * (x - 0.09) / 0.043 + 0.006 if groom or pip or socket else 0),
                    r,
                    r,
                    '281b1e' if groom else '382622',
                )
                for x, y, z, r in [
                    (0.051, 0.163, 0.033, 0.001),
                    (0.061, 0.159, 0.05, 0.002),
                    (0.074, 0.153, 0.058, 0.003),
                    (0.091, 0.144, 0.06, 0.0035),
                    (0.109, 0.132, 0.055, 0.003),
                    (0.122, 0.122, 0.047, 0.002),
                    (0.128, 0.114, 0.029, 0.001),
                ]
            ],
            8,
            (0, 1, 0),
        )
        if not lip:
            # Lip line traces the underside of the whisker pad up to the cheek.
            loft(
                'Head',
                [
                    (s * x, depth(y), z, w, w, '57372b')
                    for x, y, z, w in [
                        (0.111, 0.141, -0.073, 0.001),
                        (0.108, 0.143, -0.075, 0.002),
                        (0.1, 0.153, -0.083, 0.004),
                        (0.081, 0.178, -0.094, 0.005),
                        (0.061, 0.214, -0.104, 0.004),
                        (0.046, 0.244, -0.107, 0.003),
                        (0.042, 0.25, -0.107, 0.001),
                    ]
                ],
                8,
                (0, 0, 1),
            )
            for x, y, z in [(0.081, 0.272, -0.061), (0.073, 0.292, -0.068), (0.071, 0.281, -0.084)]:
                part(
                    'Head',
                    '875344',
                    (s * x, depth(y), z),
                    (0.004, 0.005, 0.004),
                    (0, 0, yaw),
                    1,
                    0,
                    8,
                )
        if pip:
            loft(
                brow,
                [
                    (s * x, y, z, w, w, '593225')
                    for x, y, z, w in [
                        (0.036, 0.158, 0.059, 0.002),
                        (0.057, 0.156, 0.072, 0.009),
                        (0.094, 0.138, 0.093, 0.01),
                        (0.137, 0.092, 0.097, 0.002),
                    ]
                ],
                10,
                (0, 0, 1),
            )
        if socket:
            for i in range(4):
                lock(
                    brow,
                    (s * 0.054, 0.136, 0.09),
                    (s * (0.08 + i * 0.013), 0.126, 0.101 - i * 0.004),
                    (s * (0.116 + i * 0.013), 0.102, 0.117 - i * 0.015),
                    0.015,
                    cream,
                )
                lock(
                    'Jaw',
                    (s * (0.014 + i * 0.025), 0.196, -0.125),
                    (s * (0.02 + i * 0.029), 0.204, -0.148),
                    (s * (0.037 + i * 0.031), 0.171, -0.246 + i * 0.018),
                    0.028,
                    cream,
                    'f5ba74',
                )
            for i in range(4):
                lock(
                    'Head',
                    (s * (0.028 + i * 0.016), 0.285 - i * 0.025, -0.039),
                    (s * (0.064 + i * 0.016), 0.301 - i * 0.025, -0.064 + i * 0.004),
                    (s * (0.103 + i * 0.029), 0.286 - i * 0.042, -0.144 + i * 0.019),
                    0.035,
                    cream,
                    'f5ba74',
                )

    if pip:
        loft(
            'Head',
            [
                (0.229, 0.028, -0.043, 0.009, 0.009, ink),
                (0.205, 0.143, -0.115, 0.01, 0.01, ink),
                (0.162, 0.158, -0.135, 0.01, 0.01, ink),
                (0.153, 0.174, -0.139, 0.009, 0.009, ink),
            ],
            10,
            (0, 0, 1),
        )
        part('Head', leather, (0.143, 0.177, -0.139), (0.042, 0.025, 0.024))
        part('Head', '78ffee', (0.136, 0.201, -0.135), (0.015, 0.004, 0.004), (0, 0, 0), 0.7, 0, 8)

    def face_tint(p):
        x, y, z = (p - origin) / head
        # Paint the blaze from the final contour. Keep both cheeks symmetric.
        white = z < -0.05 + 0.026 * sin(14 * y) or y > 0.175
        if not pip:
            white |= z > 0 and y > -0.045 and abs(x) < 0.019 + 0.033 * max(0, 1 - z * 10)
        if socket:
            white |= z > 0.145 or (x < -0.07 and y > 0.15)
        if white:
            return cream
        if socket and x < -0.05 and y > 0.008:
            return 'ba6231'
        return fur

    if groom:
        groom(face)
    first_vertex, first_face = len(body.vertices), len(body.faces)
    body.sculpt(
        face,
        head * 0.005,
        6200 if groom else 3200 if socket else 2540,
        paint or face_tint,
        face_scale=head,
    )
    if lip:
        articulate_muzzle(body, first_vertex, first_face, origin, head, lip, 0.151, 0.078)
    # Triangular rhinarium with separate nostrils, bridge and philtrum.
    part(
        'Head',
        '33252d',
        (0, nose + 0.007, -0.015),
        (0.049, 0.034, 0.031) if groom else (0.052, 0.037, 0.037),
        (0, 0, 0),
        0.82,
        -0.36,
        20,
    )
    for s in (-1, 1):
        part(
            'Head',
            '100e18',
            (s * 0.029, nose + 0.037, -0.011),
            (0.014, 0.008, 0.01),
            (0, -s * 18, -s * 22),
            0.84,
            0,
            10,
        )
    part('Head', '93757a', (0, nose + 0.039, 0.009), (0.018, 0.005, 0.003), (0, 0, 0), 1, 0, 8)
    part('Head', '563133', (0, nose + 0.009, -0.068), (0.002, 0.003, 0.022), (-5, 0, 0), 0.95, 0, 8)


def limb_pose(pose, points, names, side, target, tilt, lift, ankle_turn=0, paw_turn=0, glide=0):
    """Solve shoulder/elbow or hip/stifle to the authored wrist or hock target."""

    def angle(v):
        return atan2(v.x, -v.y)

    def rotate(v, theta):
        return Vector((cos(theta) * v.x - sin(theta) * v.y, sin(theta) * v.x + cos(theta) * v.y))

    a, b, c, d = map(Vector, points)
    pivot = Vector(hip)
    start = pivot + rotate(a - pivot, radians(tilt)) + Vector((glide, lift))
    pose[names[0] + side + 'Slide'] = glide
    wrist = Vector(target) - rotate(d - c, radians(ankle_turn))
    delta = wrist - start
    u, v = (b - a).length, (c - b).length
    cosine = (delta.length_squared - u * u - v * v) / (2 * u * v)
    bend = (1 if points is front else -1) * acos(max(-1, min(1, cosine)))
    first = angle(delta) - atan2(v * sin(bend), u + v * cos(bend))
    angles = [
        degrees(first - angle(b - a)),
        degrees(first + bend - angle(c - b)),
        ankle_turn,
        paw_turn,
    ]
    for name, angle in zip(names, angles):
        pose[name + side] = (angle - tilt, 0, 0)
        tilt = angle


def tail_path(pip, socket):
    # A plume on the collie, a fine sickle on Pip, a high flag on Socket.
    path = [(0, -0.314, 0.46), (0, -0.45, 0.407), (0, -0.588, 0.296), (0, -0.762, 0.336)]
    if pip:
        path = [(0, -0.307, 0.49), (0, -0.419, 0.605), (0, -0.355, 0.73), (0, -0.201, 0.686)]
    elif socket:
        path = [
            (0, -0.314, 0.46),
            (0, -0.427, 0.549),
            (0, -0.458, 0.683),
            (0, -0.486, 0.78),
        ]
    return [Vector(p) for p in path]


def seated_pose(progress, controls, pip, socket):
    lift, tilt = -0.27 * progress, (18 if controls else 35) * progress
    pose = {
        'Seat': (tilt, 0, 0),
        'lift': lift,
        'Head': (-tilt, 0, 0),
    }
    # Lay the tail beside the haunch. Compute yaw in the deck frame before
    # undoing the seated pitch, otherwise the tip swings up across the pack.
    path = tail_path(pip, socket)
    parent = Euler((radians(tilt), 0, 0)).to_quaternion()
    for i, yaw in enumerate((79, 128, 168)):
        delta = path[i + 1] - path[i]
        pitch = atan2(delta.z, -delta.y)
        if pip or socket:
            pitch += radians(9 if i == 0 else 0)
        target = Euler((progress * pitch, 0, progress * radians(yaw))).to_quaternion()
        pose['Tail' + str(i)] = tuple(map(degrees, (parent.inverted() @ target).to_euler()))
        parent = target
    for side in ('L', 'R'):
        for points, names, _ in legs:
            fore = points is front
            goal = ((0.448, 0.184) if controls else (0.191, 0.04)) if fore else (-0.051, 0.04)
            target = Vector(points[-1]).lerp(Vector(goal), progress)
            limb_pose(
                pose,
                points,
                names,
                side,
                target,
                tilt,
                lift,
                (42 if fore and controls else 0 if fore else 68) * progress,
            )
    return pose


def gait(phase, stride, rise, running, pip, socket):
    """Plant in deck space during support. The shoulder glides over the ribs
    before the wrist unfolds for contact. The two hips have less excursion."""
    wave = 2 * pi * phase
    compression = cos(2 * wave - 0.31)
    if running:
        lift = -0.032 - 0.027 * cos(2 * wave - 2.05)
    else:
        lift = -0.014 - 0.008 * compression
    wag = 9 if pip else 6 if socket else 13
    nod = sin(2 * wave - 1.15)
    pose = {
        'lift': lift,
        'Chest': ((5 if running else 1.3) * nod, 2.8 * sin(wave - 0.8), 3.2 * cos(wave - 0.34)),
        'Tail0': ((-19 if running and not (pip or socket) else -5) + 3 * compression, 0, wag * sin(wave)),
        'Tail1': (5 * sin(2 * wave - 0.7), 0, wag * 0.68 * sin(wave - 0.76)),
        'Tail2': (6 * sin(2 * wave - 1.42), 0, wag * 0.49 * sin(wave - 1.43)),
        'Head': (2.4 * nod - (10 if running else 1), 2 * sin(wave), 2.5 * cos(wave)),
        'Jaw': (-9 - 2 * nod if running else -3 - 1.8 * nod, 0, 0),
    }
    for side, offset in [('L', 0), ('R', 0.5)]:
        sign = 1 if side == 'L' else -1
        flick = (5 if pip else 14 if socket else 9) * (1 if running else 0.57)
        pose['Ear' + side] = (
            flick * sin(2 * wave - 0.7 + sign * 0.22),
            sign * flick * 0.64 * cos(2 * wave - 0.45),
            0,
        )
        for points, names, _ in legs:
            fore = points is front
            # A double-suspension gallop. The hind pair push off first, then
            # the forepaws catch the weight. Stagger left and right by four keys.
            if running:
                cycle = (phase - (0.5 if fore else 0) - offset / 6) % 1
                hold = 0.25
            else:
                cycle = (phase + offset + (0 if fore else 0.25)) % 1
                hold = 0.5625
            t = max(0, (cycle - hold) / (1 - hold))
            # The toe travels higher on the way out and levels before landing.
            arc = sin(t * pi) ** 2
            pickup = arc * (1 + 0.29 * sin(2 * pi * t))
            y = points[-1][0] + stride * (hold * 0.5 - cycle + t * t * (3 - 2 * t))
            if running and not fore:
                # Fold the hock under the rump before swinging through. Keep
                # the recovering hind pads behind the departing front pads.
                pickup *= 0.74
                y -= 0.06 * arc
            z = points[-1][1] + rise * pickup
            glide = (y - points[-1][0]) * (0.34 if fore and running else 0.29 if fore else 0.125)
            wrist = degrees(atan2(y - points[0][0] - glide, points[0][1] + lift - z))
            if fore:
                ankle = wrist - 16 - 37 * pickup
            else:
                ankle = 9 + 0.57 * wrist + 26 * pickup
            # Curl on pickup, then open the spread before the pads bear weight.
            for digit in range(4):
                lateral = digit - 1.5
                curl = -(11 + 3 * abs(lateral)) * pickup
                pose[names[-1] + side + 'Toe' + str(digit)] = (curl, 0, lateral * 3.5 * arc)
            toe = arc * (-23 - 23 * sin(2 * pi * t))
            limb_pose(pose, points, names, side, (y, z), 0, lift, ankle, toe, glide)
    return pose


def leap(frame, pip, socket):
    """Arc for inspection. In play, the controller supplies the airborne height."""
    t = min(frame / 20, 1)
    flight = sin(pi * t)
    # Land forefeet first and flex through the elbows and stifles.
    settle = sin(pi * max(0, frame - 20) / 6) ** 2
    thrust = sin(2 * pi * t)
    pitch = 11 * thrust - 3 * settle
    lift = -0.068 * settle
    pose = {
        'Seat': (pitch, 0, 0),
        'lift': 2.18 * t * (1 - t) + lift,
        'Head': (-0.65 * pitch - 5 * flight, 0, 0),
        'Tail0': (-(4 if pip or socket else 21) * flight - pitch, 0, 0),
        'Tail1': (10 * thrust, 0, 0),
        'Tail2': (9 * sin(3 * pi * t), 0, 0),
        'Jaw': (-6 * flight, 0, 0),
    }
    for side, sign in [('L', 1), ('R', -1)]:
        pose['Ear' + side] = ((8 if pip else 19) * (flight - settle), sign * 8 * thrust, 0)
        for points, names, _ in legs:
            fore = points is front
            reach = (0.12 * flight - 0.092 * thrust if fore else -0.09 * flight - 0.115 * thrust)
            reach += sign * 0.024 * flight
            height = (0.142 * flight + 0.072 * thrust if fore else 0.13 * flight - 0.042 * thrust)
            target = (points[-1][0] + reach, 0.04 + height)
            wrist = (-22 * flight - 40 * thrust if fore else 38 * flight - 12 * thrust)
            limb_pose(pose, points, names, side, target, pitch, lift,
                      wrist, -30 * flight, reach * (0.31 if fore else 0.13))
    return pose


def animate(rig, scale, pip, socket, *, adapt=None):
    data = rig.animation_data_create()
    bones = rig.pose.bones
    for bone in bones:
        bone.rotation_mode = 'XYZ'

    def clip(name, poses):
        action = bpy.data.actions.new(name)
        data.action = action
        for frame, pose in poses:
            if adapt:
                pose = adapt(name, pose.copy())
            for bone in bones:
                x, y, z = pose.get(bone.name, (0, 0, 0))
                bone.rotation_euler = tuple(map(radians, (x, y, z)))
                bone.keyframe_insert('rotation_euler', frame=frame)
            for joint in ('ShoulderL', 'ShoulderR', 'HipL', 'HipR'):
                bones[joint].location.y = pose.get(joint + 'Slide', 0) * scale
                bones[joint].keyframe_insert('location', frame=frame)
            bones['Seat'].location.z = pose.get('lift', 0) * scale
            bones['Seat'].keyframe_insert('location', frame=frame)
            bones['Chest'].scale.x = pose.get('breath', 1)
            bones['Chest'].keyframe_insert('scale', frame=frame)
            for eye in ('EyeL', 'EyeR'):
                opened = pose.get('open', 1)
                rim = bones['EyeRim' + eye[-1]]
                rim.scale.z = 0.44 + opened * 0.56
                rim.location.z = -0.009 * (1 - opened) * scale
                rim.location.y = 0.013 * (1 - opened) * scale
                rim.keyframe_insert('scale', frame=frame)
                rim.keyframe_insert('location', frame=frame)
                bones[eye].scale.z = opened
                bones[eye].keyframe_insert('scale', frame=frame)
        track = data.nla_tracks.new()
        track.name = name
        # Start at zero. A lead-in frame would hold a paw still in rig space
        # while the actor advances across the ground at the loop seam.
        track.strips.new(name, 0, action)
        data.action = None
        track.mute = True

    # Offset a twitch of one ear from the head turn and the return of the tail.
    poses = []
    for frame in sorted(set(range(0, 121, 5)) | {33, 36, 39, 87, 89, 93}):
        f = frame * pi / 60
        wag = 15 if pip else 7 if socket else 11
        look = sin(f) * (0.55 + 0.45 * cos(f))
        flick = max(0, 1 - abs(frame - 65) / 9)
        poses.append(
            (
                1 + frame,
                {
                    'Chest': (0.9 * sin(2 * f), -0.9 * look, 2.3 * look),
                    'Head': (
                        1.9 * sin(2 * f) + (5 if pip else 7 if socket else 0),
                        2 * cos(f) - 8 * look,
                        (-19 if pip else 16) * look,
                    ),
                    'Jaw': (
                        -(17 if pip else 21 if socket else 8) - 2.4 * (1 - cos(f)) + 1.4 * sin(4 * f),
                        0,
                        0,
                    ),
                    'Tail0': (2 * sin(2 * f), 0, wag * sin(3 * f)),
                    'Tail1': (0, 0, wag * sin(3 * f - 0.6)),
                    'Tail2': (0, 0, 9 * sin(3 * f - 1.2)),
                    'EarL': (15 * flick, 5 * look, 0),
                    'EarR': (-5 * look, -4 * look, -8 * flick),
                    'BrowR': (0, 10 * look - (12 if pip else 0), 0),
                    'BrowL': (0, 12 if pip else 0, 0),
                    'open': 0.055 if frame in (36, 89) else 0.68 if pip else 0.84 if socket else 1,
                    'breath': 1 + 0.015 * sin(2 * f),
                },
            )
        )
    clip('Idle', poses)
    for name, stride, rise in [
        ('Walk', 0.54, 0.066),
        ('Run', 1.44, 0.152),
        ('Climb', 0.39, 0.145),
    ]:
        clip(
            name,
            [(1 + i, gait(i / 48, stride, rise, name == 'Run', pip, socket)) for i in range(49)],
        )
    clip('Jump', [(1 + i, leap(i, pip, socket)) for i in range(27)])
    # Keep the flight controls and seat anchors fixed while scanning the panel.
    poses = []
    for frame in range(0, 97, 4):
        pose = seated_pose(1, True, pip, socket)
        f = frame * pi / 48
        pose.update(
            {
                'Head': (-18 - 3 * (1 - cos(f)), 1.6 * sin(f), 9 * sin(f) ** 3),
                'EarL': (5 * sin(2 * f), 0, 0),
                'EarR': (-6 * sin(f), 0, 0),
                'open': 0.06 if frame == 36 else 1,
                'breath': 1 + 0.013 * sin(2 * f),
            }
        )
        poses.append((1 + frame, pose))
    clip('Controls', poses)
    for name, reverse in [('Sit', False), ('Stand', True)]:
        poses = []
        for i in range(17):
            t = i / 16
            p = seated_pose(
                1 - t * t * (3 - 2 * t) if reverse else t * t * (3 - 2 * t), False, pip, socket
            )
            p['Head'] = (p['Head'][0] - (11 if reverse else 5) * sin(t * pi), 0, 0)
            p['EarR'] = (12 * sin(t * 2 * pi), 0, 0)
            p['EarL'] = (8 * sin(t * 2 * pi), -6 * sin(t * pi), 0)
            p['Chest'] = (-3 * sin(t * pi), 1.6 * sin(t * 2 * pi), 0)
            p['open'] = 1 - 0.86 * max(0, 1 - abs(i - (4 if reverse else 11)) / 1.5)
            poses.append((1 + 2 * i, p))
        clip(name, poses)
    # Pivot in place with diagonal steps. The runtime mirrors the head lead
    # and tail counterweight for right turns, leaving the feet on the deck.
    poses = []
    for i in range(33):
        t = i / 32
        pose = {
            'Head': (2 * cos(4 * pi * t), -7, 31 + 4 * sin(2 * pi * t)),
            'EarL': (-8, 0, 0),
            'Tail0': (3, 0, -21),
            'Tail1': (0, 0, -9 + 6 * sin(2 * pi * t)),
        }
        for side in ('L', 'R'):
            for points, names, _ in legs:
                lead = (points is front) == (side == 'L')
                step = max(0, sin(2 * pi * t) * (1 if lead else -1)) ** 2
                y, z = points[-1]
                limb_pose(
                    pose, points, names, side, (y, z + 0.054 * step), 0, 0, -14 * step, -17 * step
                )
        poses.append((1 + i, pose))
    clip('Turn', poses)
    clip(
        'Stop',
        [
            (1, gait(0, 0.84, 0.101, True, pip, socket)),
            (
                12,
                {'Head': (-11, 0, 0), 'EarL': (15, 0, 0), 'EarR': (15, 0, 0), 'Tail0': (-12, 0, 0)},
            ),
            (23, {'Head': (3, 0, 0), 'Tail1': (8, 0, 0)}),
            (33, {}),
        ],
    )
    clip('Blink', [(1, {}), (5, {'open': 0.055}), (10, {})])
    clip(
        'Listen',
        [
            (1, {}),
            (10, {'Head': (3, 5, -4), 'EarR': (-12, 0, 0)}),
            (19, {'Head': (6, 17, -8), 'EarL': (13, 0, 0), 'BrowL': (0, -14, 0)}),
            (30, {'Head': (4, 13, -7), 'EarL': (-7, 0, 0)}),
            (47, {}),
        ],
    )
    for mood, tilt, brow, rhythm in [
        ('Talk', 0, 0, [0, 0.64, 0.24, 1, 0.1, 0.4, 0.76, 0.19, 0, 0, 0.62, 0.3, 0]),
        ('Happy', 6, 10, [0, 0.8, 0.41, 0.92, 0.6, 0.15, 1, 0.6, 0.87, 0.41, 0.57, 0.17, 0]),
        ('Angry', -9, -28, [0, 1, 0.5, 0.75, 0.03, 0, 0.8, 0.95, 0.27, 0.11, 0.48, 0, 0]),
        ('Serious', -4, -14, [0, 0.42, 0.1, 0.15, 0.61, 0.09, 0.16, 0.53, 0.2, 0.11, 0.04, 0, 0]),
        ('Stressed', 2, 23, [0, 0.8, 0.33, 0.18, 0.84, 0.21, 0.65, 0.16, 0.11, 0.91, 0.35, 0.3, 0]),
        ('Laugh', 13, 14, [0, 1, 0.62, 0.98, 0.44, 0.8, 0.42, 1, 0.56, 0.81, 0.3, 0.1, 0]),
    ]:
        poses = []
        for i, gap in enumerate(rhythm):
            phase = i * pi / 6
            perk = 1 if mood in ('Laugh', 'Happy') else 0.28
            # Anticipate the syllable with the eyes and settle after the last beat.
            accent = sin(phase / 2) ** 0.55
            next_gap = rhythm[min(i + 1, len(rhythm) - 1)]
            glance = (1 if pip else -1) * sin(phase) * accent
            flick = sin(phase * 2) * perk
            nod = 4 * gap + sin(phase * 2) * 3
            poses.append(
                (
                    1 + 4 * i,
                    {
                        'Chest': (accent * tilt * 0.24, 2.4 * glance, 2 * glance),
                        'Head': (tilt * accent + nod, glance * (9 if pip else 5), -6 * glance),
                        'breath': 1 + 0.026 * accent - 0.02 * gap,
                        'Jaw': (-gap * (25 if mood == 'Laugh' else 18), 0, 0),
                        'EarL': (9 * flick, brow * accent * 0.6 + gap * 5, 0),
                        'EarR': (-7 * flick, -brow * accent * 0.6, 0),
                        'BrowL': (0, -brow * accent - next_gap * 9, 0),
                        'BrowR': (0, brow * accent + 6 * glance, 0),
                        'open': 0.07
                        if i == (9 if pip else 5)
                        else 1
                        - (0.66 if mood == 'Laugh' else 0.18) * gap
                        - (0.24 * accent if mood == 'Angry' else 0),
                        'Tail0': (0, 0, 25 * flick),
                        'Tail1': (0, 0, 18 * perk * accent * sin(2 * phase - 0.6)),
                        'Tail2': (0, 0, 12 * perk * accent * sin(2 * phase - 1.2)),
                    },
                )
            )
        clip(mood, poses)


def crew(args):
    reset()
    args.output.mkdir(parents=True, exist_ok=True)
    root = empty(args.id)
    pip, socket = args.id == 'crew-pip', args.id == 'crew-socket'
    scale, head, suit, trim = {
        'crew-pip': (0.62, 0.55, '732e46', 'f6c683'),
        'crew-socket': (0.82, 0.626, 'c85422', '573929'),
        'crew-pilot': (1, 0.69, '127779', 'f7e3bb'),
    }[args.id]
    skin = Skin()
    def toy_limb(fore, z):
        # Taper below the stifle, keeping the toe spread and pad contact.
        taper = min(1, max(0, (z - 0.05) / 0.07), max(0, (0.42 - z) / 0.18))
        return 1 - (0.20 if fore else 0.16) * taper

    dog(
        skin, scale, suit, trim, pip, socket,
        limb_scale=toy_limb if pip else None,
        stance=(0.076, 0.068) if pip else None,
        tail_curve='curl' if pip else None,
    )
    portrait(skin, scale, head, pip, socket, slant=0.019 if pip else -0.003 if socket else 0)
    rig = skin.bind(empty('LOD0', parent=root))
    animate(rig, scale, pip, socket)
    # Inspection envelope only. Locomotion will use its own fitted capsule.
    axes = list(zip(*skin.vertices))
    center = [(min(axis) + max(axis)) / 2 for axis in axes]
    half = [(max(axis) - min(axis)) / 2 for axis in axes]
    bpy.data.texts.new('event-horizon.collision.json').write(
        json.dumps([dict(shape='box', center=center, halfExtents=half)])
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
    crew(parser.parse_args(sys.argv[sys.argv.index('--') + 1 :]))
