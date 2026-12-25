"""glTF-safe PBR finishes and deterministic micro-surface baking."""
import math

import bpy
import numpy as np


FINISHES = {
    # Linear base color, metallic, roughness, emission.
    'Porcelain': ((.66, .72, .69), .47, .31, 0),
    'SafetyAmber': ((.86, .32, .038), .42, .39, 0),
    'OxideRed': ((.49, .067, .038), .38, .44, 0),
    'MarinePaint': ((.038, .23, .26), .52, .38, 0),
    'Steel': ((.17, .22, .25), .84, .29, 0),
    'Aluminum': ((.52, .55, .55), .78, .33, 0),
    'Composite': ((.028, .037, .042), .24, .45, 0),
    'Canopy': ((.016, .061, .082), .65, .19, 0),
    'Glass': ((.21, .41, .47), .18, .16, 0),
    'Ion': ((.09, .66, 1), .16, .28, 2.8),
    'Indicator': ((1, .26, .024), .15, .31, 2.1),
    'Rubber': ((.019, .025, .024), 0, .8, 0),
    'Concrete': ((.39, .38, .32), 0, .8, 0),
    'Rock': ((.115, .138, .147), 0, .83, 0),
    'Soil': ((.24, .14, .079), 0, .87, 0),
    'Sand': ((.58, .36, .18), 0, .88, 0),
    'Snow': ((.79, .87, .92), 0, .79, 0),
    'Ice': ((.14, .38, .49), .06, .29, 0),
    'Pine': ((.045, .18, .09), 0, .79, 0),
    'Foliage': ((.15, .28, .072), 0, .71, 0),
}


def image(name, rgb, directory):
    height, width, _ = rgb.shape
    data = bpy.data.images.new(name, width, height, alpha=False)
    data.colorspace_settings.name = 'Non-Color'
    rgba = np.concatenate((rgb, np.ones((height, width, 1))), axis=2)
    data.pixels.foreach_set(np.float32(rgba).ravel())
    data.filepath_raw = str(directory / f'{name}.png')
    data.file_format = 'PNG'
    data.save()
    data.pack()
    return data


def micro_maps(directory, resolution, seed):
    """Bake tangent normals and packed occlusion/roughness/metallic from a periodic finish."""
    rng = np.random.default_rng(seed)
    t = np.arange(resolution) * (math.tau / resolution)
    x, y = np.meshgrid(t, t)
    height = .18 * np.sin(x * 12 + np.sin(y * 6)) + .065 * np.cos(x * 35 + y * 18)
    height += rng.normal(0, .024, height.shape)
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * .45
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * .45
    normals = np.stack((-dx, -dy, np.ones_like(dx)), axis=2)
    normals /= np.linalg.norm(normals, axis=2, keepdims=True)
    grain = np.clip(.75 + .15 * height, 0, 1)
    orm = np.stack((.93 + .07 * (height + .4), grain, np.full_like(grain, .92)), axis=2)
    return image('finish-normal', normals * .5 + .5, directory), image('finish-orm', orm, directory)


def finishes(directory, seed):
    normal, orm = micro_maps(directory, 256, seed)
    gltf = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    gltf.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    for name, (color, metallic, roughness, emission) in FINISHES.items():
        material = bpy.data.materials.new(name)
        material.diffuse_color = (*color, 1)
        material.use_nodes = True
        tree = material.node_tree
        bsdf = tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (*color, 1)
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Emission Color'].default_value = (*color, 1)
        bsdf.inputs['Emission Strength'].default_value = emission
        if name in {'Porcelain', 'SafetyAmber', 'MarinePaint', 'Rock'}:
            tex = tree.nodes.new('ShaderNodeTexImage')
            tex.image = normal
            tangent = tree.nodes.new('ShaderNodeNormalMap')
            tangent.inputs['Strength'].default_value = .38
            tree.links.new(tex.outputs['Color'], tangent.inputs['Color'])
            tree.links.new(tangent.outputs['Normal'], bsdf.inputs['Normal'])
            packed = tree.nodes.new('ShaderNodeTexImage')
            packed.image = orm
            separate = tree.nodes.new('ShaderNodeSeparateColor')
            tree.links.new(packed.outputs['Color'], separate.inputs[0])
            tree.links.new(separate.outputs['Green'], bsdf.inputs['Roughness'])
            tree.links.new(separate.outputs['Blue'], bsdf.inputs['Metallic'])
            output = tree.nodes.new('ShaderNodeGroup')
            output.node_tree = gltf
            tree.links.new(separate.outputs['Red'], output.inputs['Occlusion'])


def bake_geometry(target, sources, channel, output, resolution=512):
    """Bake an authored high-poly selection to an active, UV mapped target via Cycles."""
    from model import activate
    if channel not in {'NORMAL', 'AO', 'DIFFUSE', 'ROUGHNESS', 'EMIT'}:
        raise ValueError(f'Unsupported bake channel {channel}')
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    activate(target)
    result = bpy.data.images.new(output.stem, resolution, resolution, alpha=False)
    if channel not in {'DIFFUSE', 'EMIT'}:
        result.colorspace_settings.name = 'Non-Color'
    old_nodes = []
    for material in target.data.materials:
        tree = material.node_tree
        active = tree.nodes.active
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = result
        tree.nodes.active = node
        old_nodes.append((tree, node, active))
    for source in sources:
        source.select_set(True)
    try:
        bpy.ops.object.bake(type=channel, use_selected_to_active=bool(sources),
                            cage_extrusion=.06, margin=8)
        result.filepath_raw = str(output)
        result.file_format = 'PNG'
        result.save()
    finally:
        for tree, node, active in old_nodes:
            tree.nodes.remove(node)
            tree.nodes.active = active
    return result
