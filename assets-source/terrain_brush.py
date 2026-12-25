"""Bake a tileable terrain detail brush using Blender's linear image pipeline."""
import argparse
import sys
from pathlib import Path

import bpy
import numpy as np


def periodic_field(rng, size, scale, elongation=1):
    domain = np.fft.fftfreq(size) * size
    x, y = np.meshgrid(domain, domain)
    falloff = np.exp(-(x*x + y*y*elongation**2) / (scale*scale))
    values = np.fft.ifft2(np.fft.fft2(rng.normal(0, 1, (size, size))) * falloff).real
    return np.clip(.5 + .18*(values - values.mean()) / max(1e-8, values.std()), 0, 1)


def terrain_brush(directory, seed, editable):
    size = 256
    rng = np.random.default_rng(seed)
    grains = periodic_field(rng, size, 47)
    weathering = periodic_field(rng, size, 9.5, 1.32)
    pigment = .58 * periodic_field(rng, size, 4.1) + .42 * weathering
    relief = .59 * periodic_field(rng, size, 11) + .27 * weathering + .14 * grains
    rough = np.clip(.19 + .56*weathering + .25*np.abs(grains-.45)*2, 0, 1)
    height = .51 * grains + .31 * periodic_field(rng, size, 26, 1.7) + .18 * relief
    image = bpy.data.images.new('Terrain Surface Brush', size, size, alpha=True)
    image.colorspace_settings.name = 'Non-Color'
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pixels.foreach_set(np.float32(np.stack((relief, pigment, rough, height), -1)).ravel())
    image.filepath_raw = str(directory / 'terrain-brush.png')
    image.file_format = 'PNG'
    image.save()
    if editable:
        image.pack()
        recipe = bpy.data.texts.new('terrain-brush.txt')
        recipe.write('Linear RGBA: broad relief, pigment, roughness, fine displacement.\n'
                     f'Generated with assets-source/terrain_brush.py, seed {seed}.\n')
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(directory / 'terrain-brush.blend'), compress=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--seed', type=int, required=True)
    parser.add_argument('--editable', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    terrain_brush(args.output, args.seed, args.editable)
