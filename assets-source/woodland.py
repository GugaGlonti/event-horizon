"""Short sprays follow the surface and lighting of the authored valley tree crowns."""
import random
import sys
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ecosystems
from model import mesh


def sprays(root, lod, pine):
    if lod > 1:
        return
    rng = random.Random(705 if pine else 121)
    up = Vector((0, 0, 1))
    vertices, faces = [], []
    points = [vertex.co for child in root.children for vertex in child.data.vertices]
    low = [min(v[i] for v in points) for i in range(3)]
    high = [max(v[i] for v in points) for i in range(3)]
    for crown in root.children:
        if not crown.name.startswith('Crown'):
            continue
        crown.data.update()
        for polygon in crown.data.polygons:
            normal = polygon.normal
            if len(polygon.vertices) != 4 or normal.z < -.48 or abs(normal.z) > .98:
                continue
            if lod and rng.random() > .36:
                continue
            side = up.cross(normal).normalized()
            a, b, c, d = [crown.data.vertices[index].co for index in polygon.vertices]
            t = rng.uniform(.08, .83)
            origin = a.lerp(b, t).lerp(d.lerp(c, t), rng.uniform(.04, .52))
            reach = rng.uniform(.26, .60) if pine else rng.uniform(.19, .45)
            outward = normal*reach + up*reach*(-.44 if pine else .21)
            for j in range(3 if not lod else 2):
                start = origin - normal*.09
                tip = origin + outward*rng.uniform(.78, 1.16) + side*reach*(j-1)*.52
                ridge = (start + tip)*.5 + up*reach*.17
                edge = side*reach*(.32 if pine else .44)
                # Preserve the authored bounds that all three representations share.
                if any(tip[i] < low[i] or tip[i] > high[i] for i in range(3)):
                    continue
                n = len(vertices)
                vertices.extend((start, ridge-edge, tip, ridge+edge, ridge+normal*.095))
                faces.extend(((n, n+1, n+4), (n+1, n+2, n+4),
                              (n+2, n+3, n+4), (n+3, n, n+4)))
    if faces:
        mesh('New growth', vertices, faces, 'NewNeedles' if pine else 'LeafTips', root)


def river_alder(root, lod):
    collision = ecosystems.river_alder(root, lod)
    sprays(root, lod, False)
    return collision


def ridge_fir(root, lod):
    collision = ecosystems.ridge_fir(root, lod)
    sprays(root, lod, True)
    return collision


module_rig = ecosystems.module_rig
