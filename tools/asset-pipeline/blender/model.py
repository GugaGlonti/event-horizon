"""Small modelling operations shared by authored asset generators.

Blender Z is up and +Y is forward. glTF exports these as +Y and -Z.
"""
import math
from collections import defaultdict

import bpy
from mathutils import Matrix, Vector


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'


def empty(name, position=(0, 0, 0), parent=None):
    item = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(item)
    item.parent = parent
    item.location = position
    return item


def activate(item):
    bpy.ops.object.select_all(action='DESELECT')
    item.select_set(True)
    bpy.context.view_layer.objects.active = item


def apply_modifier(item, modifier):
    activate(item)
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def bevel(item, width, segments=2):
    if width:
        modifier = item.modifiers.new('Machined edges', 'BEVEL')
        modifier.width = width
        modifier.segments = segments
        modifier.affect = 'EDGES'
        apply_modifier(item, modifier)
        weighted = item.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
        weighted.keep_sharp = True
        apply_modifier(item, weighted)
    return item


def cut(item, cutter):
    modifier = item.modifiers.new('Machined opening', 'BOOLEAN')
    modifier.operation = 'DIFFERENCE'
    modifier.object = cutter
    apply_modifier(item, modifier)
    bpy.data.objects.remove(cutter, do_unlink=True)


def simplify(item, ratio):
    modifier = item.modifiers.new('Simplify', 'DECIMATE')
    modifier.ratio = ratio
    apply_modifier(item, modifier)


def finish(item, name, material, parent):
    item.name = name
    item.parent = parent
    item.data.materials.append(bpy.data.materials[material])
    return item


def mesh(name, verts, faces, material, parent, edge=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    item = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(item)
    finish(item, name, material, parent)
    return bevel(item, edge)


def box(name, at, size, material, parent, edge=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    item = bpy.context.object
    item.data.transform(Matrix.Diagonal((*size, 1)))
    finish(item, name, material, parent)
    return bevel(item, edge)


def tube(name, start, end, outer, inner, material, parent, sides=16, flare=1):
    """Hollow tube with a continuous rim and taper, oriented between two local points."""
    a, b = Vector(start), Vector(end)
    axis = (b - a).normalized()
    right = axis.cross(Vector((0, 0, 1)))
    if right.length < 0.01:
        right = axis.cross(Vector((1, 0, 0)))
    right.normalize()
    up = axis.cross(right)
    verts = []
    for center, radius in ((a, outer), (b, outer * flare), (b, inner * flare), (a, inner)):
        for i in range(sides):
            angle = math.tau * i / sides
            verts.append(center + (right * math.cos(angle) + up * math.sin(angle)) * radius)
    faces = []
    for ring in range(4):
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((ring * sides + i, ring * sides + j,
                          (ring + 1) % 4 * sides + j, (ring + 1) % 4 * sides + i))
    return mesh(name, verts, faces, material, parent)


def strut(name, start, end, width, material, parent):
    a, b = Vector(start), Vector(end)
    item = box(name, (a + b) / 2, (width, width, (b - a).length), material, parent, width * .12)
    item.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    return item


def loft(name, sections, material, parent, edge=0):
    """Loft chamfered fuselage sections given as forward, center X, lower Z, upper Z and half width."""
    vertices = []
    for y, center, bottom, top, half in sections:
        height = top - bottom
        vertices.extend((center + half * x, y, bottom + height * z) for x, z in
                        [(-.72, 0), (.72, 0), (1, .27), (1, .67),
                         (.69, 1), (-.69, 1), (-1, .67), (-1, .27)])
    faces = [tuple(reversed(range(8)))]
    for i in range(0, len(vertices) - 8, 8):
        for j in range(8):
            k = (j + 1) % 8
            faces.append((i+j, i+k, i+k+8, i+j+8))
    faces.append(tuple(range(len(vertices) - 8, len(vertices))))
    return mesh(name, vertices, faces, material, parent, edge)


def slab(name, outline, thickness, material, parent, edge=.025):
    n = len(outline)
    verts = [(x, y, z - thickness / 2) for x, y, z in outline]
    verts += [(x, y, z + thickness / 2) for x, y, z in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces += [(i, (i+1) % n, (i+1) % n+n, i+n) for i in range(n)]
    return mesh(name, verts, faces, material, parent, edge)


def uv_project(item, angle=66):
    activate(item)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=.016)
    bpy.ops.mesh.quads_convert_to_tris(quad_method='BEAUTY', ngon_method='BEAUTY')
    bpy.ops.object.mode_set(mode='OBJECT')


def batch(parent):
    """Preserve articulation parents and consolidate static surfaces by finish."""
    groups = defaultdict(list)
    for item in list(parent.children):
        if item.type == 'MESH':
            groups[item.data.materials[0].name].append(item)
        elif item.type == 'EMPTY':
            batch(item)
    for material, items in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for item in items:
            item.select_set(True)
        item = items[0]
        bpy.context.view_layer.objects.active = item
        if len(items) > 1:
            bpy.ops.object.join()
        # Bake local transforms while keeping the parent pivot fixed.
        item.data.transform(item.matrix_basis)
        item.matrix_basis = Matrix.Identity(4)
        item.name = f'{parent.name}.{material}'
        uv_project(item)


def animated_pivot(name, at, parent, axis, degrees, clip):
    pivot = empty(name, at, parent)
    for frame, angle in ((1, 0), (33, math.radians(degrees))):
        pivot.rotation_euler[axis] = angle
        pivot.keyframe_insert(data_path='rotation_euler', frame=frame)
    pivot.animation_data.action.name = clip
    pivot.rotation_euler[axis] = 0
    return pivot


def socket(root, kind, name, at, rotation=(0, 0, 0), size=None):
    item = empty(f'AP_{kind}_{name}', at, root)
    item.rotation_euler = rotation
    item.empty_display_type = 'ARROWS'
    item.empty_display_size = .25
    if size is not None:
        item['radius'] = size
    return item


def bounds(dimensions, center=(0, 0, 0)):
    # Defined in Blender coordinates and converted by the build tool.
    return {'shape': 'box', 'center': center, 'halfExtents': [part / 2 for part in dimensions]}


def convex_hull(item):
    """Create an independent convex proxy with Blender's hull operator."""
    import bmesh
    vertices = [vertex.co.copy() for vertex in item.data.vertices]
    proxy = bpy.data.meshes.new(f'COL_{item.name}')
    geometry = bmesh.new()
    for vertex in vertices:
        geometry.verts.new(vertex)
    result = bmesh.ops.convex_hull(geometry, input=list(geometry.verts))
    unused = [part for part in result['geom_unused'] if isinstance(part, bmesh.types.BMVert)]
    bmesh.ops.delete(geometry, geom=unused, context='VERTS')
    geometry.to_mesh(proxy)
    geometry.free()
    return proxy


def preview(target):
    scene = bpy.context.scene
    radius = max(5, max((v.co.length for obj in bpy.data.objects if obj.type == 'MESH'
                        for v in obj.data.vertices), default=5))
    bpy.ops.object.camera_add(location=(radius * 1.65, radius * 2.45, radius * 1.35))
    camera = bpy.context.object
    camera.rotation_euler = (-camera.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = camera
    for at, colour, power in (((3, 5, 6), (1, .9, .8), 1700),
                              ((-3, -4, 3), (.38, .62, 1), 2000)):
        bpy.ops.object.light_add(type='AREA', location=Vector(at) * radius / 5)
        light = bpy.context.object
        light.rotation_euler = (-light.location).to_track_quat('-Z', 'Y').to_euler()
        light.data.energy = power * (radius / 5) ** 2
        light.data.color = colour
        light.data.shape = 'DISK'
        light.data.size = radius
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 840
    scene.render.filepath = str(target)
    bpy.ops.render.render(write_still=True)
