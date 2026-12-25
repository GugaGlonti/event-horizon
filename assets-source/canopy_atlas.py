"""Bake two relightable views of each Blender tree for the regional canopy."""
import argparse
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / 'tools' / 'asset-pipeline' / 'blender')]
from model import reset, empty

reset()
import woodland
from terrain_brush import periodic_field


def projection(root, angle, rng):
    # Project actual high-detail geometry. One channel keeps bark separate for palette changes.
    vertices, faces, wood = [], [], []
    for item in root.children:
        mesh = item.data
        start = len(vertices)
        vertices.extend(vertex.co.copy() for vertex in mesh.vertices)
        bark = mesh.materials[0].name == 'Bark'
        for face in mesh.polygons:
            faces.append([start + i for i in face.vertices])
            wood.append(bark)
    tree = BVHTree.FromPolygons(vertices, faces)
    size = 128
    right = Vector((math.cos(angle), math.sin(angle), 0))
    forward = Vector((-right.y, right.x, 0))
    height = max(v.z for v in vertices)
    width = max(abs(v.dot(right)) for v in vertices) * 2
    result = np.zeros((size, size, 4))
    leaves = periodic_field(rng, size, 23)
    clusters = periodic_field(rng, size, 7)
    for y in range(size):
        for x in range(size):
            jitter = (leaves[y, x] - .5) * 7
            point = right * ((x + jitter - 64) / 116 * width) - 25 * forward
            point.z = (y + jitter * .48 - 4) / 119 * height
            hit, normal, face, _ = tree.ray_cast(point, forward)
            if hit is None:
                continue
            if normal.dot(forward) > 0:
                normal.negate()
            light = .36 + .23 * normal.z + .16 * y/size
            value = light + .39 * (leaves[y, x] - .5) + .36 * (clusters[y, x] - .5)
            result[y, x] = (max(.15, value), .5 + .45 * normal.dot(right), float(wood[face]), 1)
    return np.clip(result, 0, 1)


def bake(directory, seed, editable):
    rng = np.random.default_rng(seed)
    atlas = np.zeros((256, 256, 4), dtype=np.float32)
    for row, recipe in enumerate((woodland.river_alder, woodland.ridge_fir)):
        root = empty(recipe.__name__)
        recipe(root, 0)
        for column, angle in enumerate((.21, 1.97)):
            atlas[row*128:(row+1)*128, column*128:(column+1)*128] = projection(root, angle, rng)
        root.location.x = row * 18
    image = bpy.data.images.new('Canopy views', 256, 256, alpha=True)
    image.colorspace_settings.name = 'Non-Color'
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pixels.foreach_set(atlas.ravel())
    image.filepath_raw = str(directory / 'canopy-atlas.png')
    image.file_format = 'PNG'
    image.save()
    if editable:
        image.pack()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(directory / 'canopy-atlas.blend'), compress=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--seed', type=int, required=True)
    parser.add_argument('--editable', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    bake(args.output, args.seed, args.editable)
