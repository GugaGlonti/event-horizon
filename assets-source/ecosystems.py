"""Original vegetation and geological modules. All growth starts on the Z=0 datum."""
import math
import random

import bpy
from mathutils import Vector

from model import mesh


FINISHES = {
    'Bark': ((.19, .105, .051), 0, .94, 0),
    'Heartwood': ((.38, .24, .12), 0, .87, 0),
    'FirNeedles': ((.026, .112, .053), 0, .79, 0),
    'NewNeedles': ((.063, .211, .077), 0, .72, 0),
    'LeafShade': ((.046, .157, .047), 0, .83, 0),
    'LeafTips': ((.125, .291, .063), 0, .74, 0),
    'OchreLeaves': ((.54, .225, .023), 0, .73, 0),
    'CopperLeaves': ((.315, .093, .015), 0, .79, 0),
    'Frond': ((.063, .29, .137), 0, .68, 0),
    'FrondRidge': ((.19, .38, .116), 0, .77, 0),
    'BloomWood': ((.153, .064, .129), 0, .83, 0),
    'BloomMantle': ((.295, .085, .27), 0, .62, 0),
    'BloomGill': ((.53, .163, .397), 0, .69, .16),
    'Grass': ((.125, .263, .031), 0, .85, 0),
    'GrassTips': ((.275, .40, .061), 0, .81, 0),
    'FlowerCream': ((.84, .617, .216), 0, .65, 0),
    'FlowerLilac': ((.46, .234, .59), 0, .72, 0),
    'FlowerDisk': ((.54, .24, .037), 0, .84, 0),
    'Bedrock': ((.17, .185, .19), 0, .84, 0),
    'SedimentaryRock': ((.38, .177, .105), 0, .92, 0),
    'SandstoneBand': ((.58, .341, .173), 0, .86, 0),
    'GlacialIce': ((.081, .334, .46), .03, .32, 0),
    'IceFrost': ((.29, .61, .71), 0, .72, 0),
}


def create_finishes():
    for name, (color, metallic, roughness, emission) in FINISHES.items():
        material = bpy.data.materials.new(name)
        material.diffuse_color = (*color, 1)
        material.use_nodes = True
        bsdf = material.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (*color, 1)
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Emission Color'].default_value = (*color, 1)
        bsdf.inputs['Emission Strength'].default_value = emission


create_finishes()


def tube(root, name, path, sides, material):
    rings = []
    for i, (point, radius) in enumerate(path):
        center = Vector(point)
        axis = (Vector(path[min(i+1, len(path)-1)][0]) -
                Vector(path[max(i-1, 0)][0])).normalized()
        right = axis.cross(Vector((0, 1, 0))).normalized()
        up = axis.cross(right)
        rings.append([center + radius * (right*math.cos(angle) + up*math.sin(angle))
                      for angle in (math.tau*j/sides for j in range(sides))])
    item = hull(root, name, rings, material)
    for face in item.data.polygons:
        face.use_smooth = True
    return item


def hull(root, name, rings, material, smooth=False):
    sides = len(rings[0])
    faces = [tuple(reversed(range(sides)))]
    for i in range(len(rings)-1):
        for j in range(sides):
            k = (j+1) % sides
            faces.append((i*sides+j, i*sides+k, (i+1)*sides+k, (i+1)*sides+j))
    faces.append(tuple((len(rings)-1)*sides+j for j in range(sides)))
    item = mesh(name, [point for ring in rings for point in ring], faces, material, root)
    if smooth:
        for face in item.data.polygons:
            face.use_smooth = True
    return item


def canopy(root, at, size, profile, sides, seed, material, material_tip=None, smooth=True):
    """Closed lobed crown with an asymmetric edge and a stable profile at each tier."""
    x, y, z = at
    width, length, height = size
    phase = (seed % 47)*.19
    rings = []
    for i, (level, radius, lean) in enumerate(profile):
        ring = []
        for j in range(sides):
            a = math.tau*j/sides
            r = radius*(1 + .115*math.sin(3*a+phase) + .061*math.cos(5*a-phase+i*.91))
            ring.append((x + width*(r*math.cos(a)+lean),
                         y + length*(r*math.sin(a)+lean*.33),
                         z + height*(level + .044*radius*math.cos(4*a+phase+i*.69))))
        rings.append(ring)
    item = hull(root, 'Crown', rings, material, smooth)
    if material_tip:
        item.data.materials.append(bpy.data.materials[material_tip])
        for face in item.data.polygons:
            if face.index >= sides*(len(rings)-2)+1:
                face.material_index = 1
    return item


DOME = ((0, .13, 0), (.24, 1, 0), (.54, .94, .06), (.81, .61, .11), (1, .045, .15))
NEEDLES = ((0, .43, 0), (.13, 1, 0), (.35, .76, .03), (1, .025, .09))


def crown_profile(profile, lod):
    if lod == 0:
        return profile
    if profile is DOME:
        return (profile[0], profile[1], profile[-2], profile[-1])
    return (profile[0], profile[1], profile[-1])


def ridge_fir(root, lod):
    leader = (((-.16, .08, -.18), .52), ((0, 0, 1.2), .33),
              ((.22, -.08, 6.1), .19), ((.49, -.02, 16.7), .04))
    tube(root, 'Buttressed trunk', leader if lod == 0 else (leader[0], leader[-1]),
         (8, 5, 4)[lod], 'Bark')
    tiers = ((2.5, 2.45, 3.2), (4.72, 2.31, 3.55), (6.6, 2.05, 3.68),
             (8.58, 1.71, 3.67), (10.51, 1.37, 3.49), (12.36, 1.03, 3.3),
             (14.02, .76, 3.1))
    keep = (range(7), (0, 2, 4, 6), (0, 3, 6))[lod]
    for i in keep:
        z, width, height = tiers[i]
        at = (z*.021 + .13*math.cos(i*1.72), .17*math.sin(i*1.72), z)
        canopy(root, at, (width, width*.91, height), crown_profile(NEEDLES, lod),
               (12, 8, 4)[lod], 71+i, 'FirNeedles', 'NewNeedles')
        if lod == 0 and i in (0, 1, 3):
            for j in range(3):
                angle = math.tau*j/3 + 1.17*i
                branch = (math.cos(angle)*width*.72, math.sin(angle)*width*.72, z+.28)
                tube(root, 'Drooping live bough', ((at, width*.052), (branch, .023)), 5, 'Bark')
                canopy(root, branch, (width*.38, width*.26, height*.32),
                       crown_profile(DOME, 1), 6, 17+j+i, 'FirNeedles')
    return []


def deciduous(root, lod, autumn):
    leader = (((.06, -.06, -.16), .64), ((-.17, -.10, 1.5), .43),
              ((.08, .03, 4.65), .30), ((.84, .3, 8.35), .11))
    tube(root, 'Swept trunk', leader if lod < 2 else (leader[0], leader[-1]),
         (9, 6, 4)[lod], 'Bark')
    crown, tip = ('CopperLeaves', 'OchreLeaves') if autumn else ('LeafShade', 'LeafTips')
    # Broad branching in the valley. The autumn form carries its smaller lobes higher.
    forks = (((-2.85, .52, 5.85), (2.1, 2.05, 3.62)),
             ((2.78, -.6, 6.4), (2.32, 2.01, 3.64)),
             ((.41, 2.56, 6.8), (2.33, 2.22, 3.18)),
             ((.32, -2.35, 7.0), (1.84, 2.27, 3.44)),
             ((.83, .23, 8.77), (2.41, 2.24, 3.36)))
    for i, (at, size) in enumerate(forks):
        x, y, z = at
        if autumn:
            at = (.91*x, .89*y, z+.52*math.sin(i*.94)+.41)
        tube(root, 'Crown fork', ((leader[2][0], .22), ((x*.59, y*.55, z-.78), .12),
                                 (at, .055)) if lod == 0 else ((leader[2][0], .19), (at, .055)),
             (7, 5, 3)[lod], 'Bark')
        canopy(root, at, size, crown_profile(DOME, lod), (12, 8, 6)[lod],
               94+7*i, crown, tip)
        if lod == 0:
            for j in range(3):
                a = j*math.tau/3 + i*1.37
                center = (at[0]+math.cos(a)*size[0]*.63, at[1]+math.sin(a)*size[1]*.61, at[2]+.63)
                canopy(root, center, (size[0]*.47, size[1]*.49, size[2]*.73),
                       crown_profile(DOME, 1), 7, 22+j+i, crown, tip)
    if lod == 0:
        for i in range(4):
            a = i*math.tau/4+.48
            tube(root, 'Root flare', ((leader[1][0], .20),
                                     ((1.38*math.cos(a), 1.38*math.sin(a), .09), .13),
                                     ((1.86*math.cos(a), 1.86*math.sin(a), -.04), .032)), 5, 'Bark')
    return []


def river_alder(root, lod):
    return deciduous(root, lod, False)


def copper_hornbeam(root, lod):
    return deciduous(root, lod, True)


def folded_leaf(root, name, origin, angle, reach, rise, width, lod, material):
    f = Vector((math.cos(angle), math.sin(angle), 0))
    r = Vector((-f.y, f.x, 0))
    sections = (0, .14, .29, .45, .6, .76, .91, 1) if lod == 0 else (0, .26, .52, .78, 1)
    if lod == 2:
        sections = (0, .46, 1)
    vertices = []
    for i, t in enumerate(sections):
        p = Vector(origin) + reach*t*f
        p.z += rise*math.sin(math.pi*t*.85) - .41*reach*t**2
        w = width * (.10 + .90*math.sin(math.pi*t)**.75) * (.76 if lod == 0 and i%2 else 1)
        vertices.extend((p-w*r-Vector((0, 0, w*.31)), p, p+w*r-Vector((0, 0, w*.27))))
    faces = []
    for i in range(len(sections)-1):
        j = i*3
        faces.extend(((j, j+3, j+4, j+1), (j+1, j+4, j+5, j+2)))
    return mesh(name, vertices, faces, material, root)


def reef_palm(root, lod):
    path = (((-1.11, -.09, -.12), .49), ((-.67, .21, 2.56), .36),
            ((.10, .45, 5.98), .30), ((1.12, .57, 8.8), .24), ((1.49, .49, 10.02), .34))
    tube(root, 'Ringed leaning stem', path if lod < 2 else path[::2], (9, 6, 4)[lod], 'Bark')
    at = path[-1][0]
    for i in range(10 if lod == 0 else 8):
        angle = math.tau*i/(10 if lod == 0 else 8)
        folded_leaf(root, 'Folded pinnate frond', at, angle, 4.05+.6*math.cos(angle*3),
                    1.4+.68*math.cos(angle*2-.45), .79, lod, 'Frond' if i%2 else 'FrondRidge')
    return []


def lantern_bloom(root, lod):
    path = (((0, .06, -.18), .59), ((-.65, .34, 2.7), .44),
            ((.10, .26, 6.2), .29), ((.56, .47, 8.6), .38))
    tube(root, 'Twisted support', path if lod < 2 else (path[0], path[-1]),
         (9, 6, 4)[lod], 'BloomWood')
    mantle = ((0, .16, 0), (.17, .94, 0), (.27, 1, .02), (.61, .85, .04), (1, .06, .16))
    for i, (at, size) in enumerate((((.6, .55, 7.95), (4.84, 4.32, 3.63)),
                                    ((-2.9, .8, 4.9), (2.91, 2.62, 2.44)),
                                    ((1.4, -2.75, 5.5), (2.36, 2.07, 2.15)))):
        if i:
            tube(root, 'Secondary stalk', ((path[1][0], .31), (at, .16)), (7, 5, 3)[lod], 'BloomWood')
        canopy(root, at, size, mantle if lod == 0 else (mantle[0], mantle[2], mantle[-1]),
               (16, 8, 4)[lod], i*11+14, 'BloomGill', 'BloomMantle')
        if lod == 0:
            for j in range(7):
                a = j*math.tau/7+.24*i
                tip = (at[0]+math.cos(a)*size[0]*.59, at[1]+math.sin(a)*size[1]*.61, at[2]-.66)
                tube(root, 'Suspended filament', ((tip, .022), ((tip[0]*.95, tip[1], tip[2]-.87), .014)),
                     4, 'BloomGill')
    return []


def willow_scrub(root, lod):
    for i, (x, y, z) in enumerate(((0, 0, .85), (-.93, .38, .56), (.73, .55, .52), (.43, -.62, .68))):
        tube(root, 'Coppice shoot', (((0, 0, -.09), .086), ((x, y, z+.38), .027)),
             (6, 4, 3)[lod], 'Bark')
        canopy(root, (x, y, z), (.83, .73, .88), crown_profile(DOME, lod),
               (10, 7, 4)[lod], 22+i, 'LeafShade', 'LeafTips')
    return []


def fescue(root, lod):
    # Nested seed order keeps dominant tufts and their tips fixed as blades drop out.
    rng = random.Random(49031)
    groups = ([], [])
    for i in range(108):
        angle = i * 2.399963
        spread = .66 * math.sqrt(rng.random())
        x, y = spread * math.cos(angle), spread * math.sin(angle)
        heading = angle + rng.uniform(-.75, .75)
        height = rng.uniform(.44, .75) * (1. - .43 * spread)
        sweep = rng.uniform(.05, .18)
        width = rng.uniform(.026, .054)
        groups[i % 3 == 0].append((x, y, heading, height, sweep, width))
    for group, material in zip(groups, ('Grass', 'GrassTips')):
        vertices, faces = [], []
        count = round(len(group) * (1., .69, .44)[lod])
        for x, y, a, height, sweep, width in group[:count]:
            side = (-math.sin(a), math.cos(a))
            steps = (4, 2, 1)[lod]
            start = len(vertices)
            for k in range(steps+1):
                t = k / steps
                cx = x + math.cos(a) * sweep * t*t + .046*t
                cy = y + math.sin(a) * sweep * t*t
                z = -.044 + height*t
                if k == steps:
                    vertices.append((cx, cy, z))
                    faces.append((len(vertices)-3, len(vertices)-2, len(vertices)-1))
                    continue
                half = width * (1. - .66*t) * (1., 1.36, 1.96)[lod]
                for sign in (-1, 1):
                    vertices.append((cx + sign*side[0]*half, cy + sign*side[1]*half, z))
                if k:
                    j = start + 2*k
                    faces.append((j-2, j-1, j+1, j))
        mesh('Fescue stand', vertices, faces, material, root)
    return []


def ridge_flowers(root, lod):
    disk = ((-.015, .30, 0), (.026, 1, 0), (.10, .52, 0))
    petal = ((0, .97, 0), (.25, 1, 0), (1, .55, 0))
    for i, (x, y, z) in enumerate(((-.42, -.14, .57), (.44, -.09, .66), (.16, .27, .73))):
        tube(root, 'Flower stalk', (((x*.84, y*.86, -.02), .022), ((x, y, z), .017)),
             (6, 4, 3)[lod], 'Grass')
        if lod == 2:
            outline = [(x, y, z+.02)]
            for j in range(10):
                angle = math.tau*j/10
                r = .203 if j%2 else .153
                outline.append((x+r*math.cos(angle), y+r*math.sin(angle), z+.035))
            mesh('Simplified corolla', outline,
                 [(0, 1+j, 1+(j+1)%10) for j in range(10)],
                 'FlowerCream' if i%2 else 'FlowerLilac', root)
            continue
        canopy(root, (x, y, z), (.093, .091, .27), disk, (10, 6, 4)[lod], 9+i, 'FlowerDisk')
        count = (8, 5, 4)[lod]
        for j in range(count):
            a = math.tau*j/count
            canopy(root, (x+.13*math.cos(a), y+.13*math.sin(a), z-.007),
                   (.075, .07, .04), petal, (6, 4, 3)[lod], 7+j, 'FlowerCream' if i%2 else 'FlowerLilac')
    return []


def fallen_alder(root, lod):
    path = (((-2.9, -.06, .12), .33), ((-1.2, -.37, .30), .36),
            ((.33, -.03, .25), .31), ((2.06, .27, .27), .27), ((2.39, .34, .23), .22))
    tube(root, 'Downed hollow stem', path if lod < 2 else path[::2], (12, 8, 5)[lod], 'Bark')
    tube(root, 'Exposed end grain', ((path[-1][0], .17), ((2.42, .35, .23), .14)),
         (10, 7, 4)[lod], 'Heartwood')
    for i, (a, b) in enumerate(((path[1][0], (-1.35, .97, .68)),
                                (path[3][0], (1.28, .9, .8)),
                                (path[0][0], (-3.18, -.56, .69)))):
        tube(root, 'Broken branch' if i < 2 else 'Exposed roots', ((a, .17), (b, .076)),
             (7, 5, 4)[lod], 'Bark')
    return []


def layered_rock(root, lod, ice=False, desert=False):
    rng = random.Random(474 if ice else 4668)
    for i, (x, y, width, length, height) in enumerate(((.27, -.30, 1.85, 1.24, 2.2),
                                                      (-1.08, .72, 1.27, .94, 1.44),
                                                      (1.62, .58, .82, .76, .83))):
        stone = 'GlacialIce' if ice else 'SedimentaryRock' if desert else 'Bedrock'
        band = 'IceFrost' if ice else 'SandstoneBand' if desert else 'Bedrock'
        tilt = (.37 if ice else .17)*(-1 if i%2 else 1)
        profile = ((-.07, .68, 0), (.15, 1, 0), (.41, .98, tilt*.51),
                   (.54, .88, tilt*.67), (.73, .78, tilt), (1, .35 if ice else .55, tilt*1.4))
        if lod:
            profile = (profile[0], profile[1], profile[3], profile[-1]) if lod == 1 else (
                profile[0], profile[1], profile[-1])
        canopy(root, (x, y, -.04), (width, length, height), profile, (12, 8, 4)[lod], i*9+29,
               stone, band, smooth=False)
    if lod == 0:
        for i in range(5):
            canopy(root, (rng.uniform(-1.5, 1.5), rng.uniform(-1.2, 1.0), -.06),
                   (.39, .34, .32), ((0, .62, 0), (.19, 1, 0), (1, .4, .11)), 5, i+12, band,
                   smooth=False)
    return []


def moraine_boulders(root, lod):
    return layered_rock(root, lod)


def red_scree(root, lod):
    return layered_rock(root, lod, desert=True)


def blue_seracs(root, lod):
    return layered_rock(root, lod, ice=True)


def module_rig(_asset_id, _root, _mechanism):
    """Cosmetic modules take their placement from the shared terrain surface."""
