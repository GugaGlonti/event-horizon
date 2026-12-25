"""Single headless entry point for catalogue generators."""
import argparse
import importlib.util
import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(HERE))

from materials import finishes
from model import batch, empty, preview, reset


def load_source(path):
    spec = importlib.util.spec_from_file_location('authoring', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def retain_tracks():
    # Identically named NLA tracks on independent pivots export to a single glTF clip.
    for obj in bpy.context.scene.objects:
        if not obj.animation_data or not obj.animation_data.action:
            continue
        data = obj.animation_data
        action = data.action
        track = data.nla_tracks.new()
        track.name = action.name.split('.')[0]
        track.strips.new(track.name, 1, action)
        data.action = None


def export(output):
    recipe = bpy.data.texts.get('event-horizon.collision.json')
    if recipe is None:
        raise ValueError('Missing event-horizon.collision.json Text datablock in the .blend file.')
    output.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_end = 33
    scene.frame_set(1)
    bpy.ops.export_scene.gltf(
        filepath=str(output / 'raw.glb'), export_format='GLB', export_yup=True,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_extras=True,
        export_tangents=True, export_materials='EXPORT',
    )
    (output / 'collision.json').write_text(recipe.as_string())


def build(entry, output, seed, source_copy, render_preview):
    reset()
    output.mkdir(parents=True, exist_ok=True)
    finishes(output, seed)
    source = load_source(REPO / entry['source'])
    root = empty(entry['id'])
    lods = [empty(f'LOD{i}', parent=root) for i in range(entry['lods'])]
    collision = []
    for i, lod in enumerate(lods):
        proxy = getattr(source, entry['generator'])(lod, i)
        if i == 0:
            collision = proxy
    mechanism = empty('Mechanism', parent=root)
    if entry['category'] == 'spacecraft':
        interior = bpy.data.objects.get('Interior')
        if not interior or interior.parent != lods[0]:
            raise ValueError(f"{entry['id']} needs one author-provided cockpit interior")
        transform = interior.matrix_world.copy()
        interior.parent = root
        interior.matrix_world = transform
        collision = source.spacecraft_rig(entry['id'], root, mechanism)
    else:
        source.module_rig(entry['id'], root, mechanism)
    batch(root)
    retain_tracks()
    recipe = bpy.data.texts.new('event-horizon.collision.json')
    recipe.write(json.dumps(collision))
    export(output)
    if source_copy:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(output / f"{entry['id']}.blend"), compress=True)
    if render_preview:
        for lod in lods[1:]:
            for obj in lod.children_recursive:
                obj.hide_render = True
        preview(output / 'preview.png')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--id', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--seed', type=int, default=943)
    parser.add_argument('--source-copy', action='store_true')
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--authored', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    catalogue = json.loads((REPO / 'assets-source/catalog.json').read_text())
    entry = next(asset for asset in catalogue if asset['id'] == args.id)
    if args.authored:
        export(args.output)
    else:
        build(entry, args.output, args.seed, args.source_copy, args.preview)


if __name__ == '__main__':
    main()
